import { Agent } from "@mastra/core/agent"
import {
  TokenLimiterProcessor,
  PromptInjectionDetector,
  LanguageDetector,
  PIIDetector,
} from "@mastra/core/processors"
import { coordinatorMemory } from "../../memory"
import { gpt53ChatModelId } from "../../models/azure-openai"
import { stripEphemeralContextProcessor } from "../../processors/strip-ephemeral-context"
import {
  buildCoordinatorRoutingGuidance,
  getAgentCapabilityRegistry,
} from "../registry"
import {
  buildEarlyStopFeedback,
  buildPendingIntentFeedback,
  buildSequentialInputHint,
  extractWorkspacePathsFromDelegationResult,
  getRecentFinalOutputPaths,
  registerDelegationIntentProgress,
  registerDelegationOutputs,
  registerIntentSignalsFromMessages,
  registerIntentSignalsFromPrompt,
  summarizeDelegationErrorMessage,
  touchRun,
  validateDelegationOrder,
} from "./orchestration"
import { buildCoordinatorInstructions } from "./instructions"

const coordinatorGuardrailModel =
  process.env.COORDINATOR_GUARDRAIL_MODEL?.trim() || "openai/gpt-4o-mini"

const coordinatorRoutingGuidance = buildCoordinatorRoutingGuidance()
const coordinatorInstructions =
  buildCoordinatorInstructions(coordinatorRoutingGuidance)

export const coordinatorAgent = new Agent({
  id: "coordinator-agent",
  name: "Coordinator Agent",
  instructions: coordinatorInstructions,
  model: gpt53ChatModelId,
  agents: Object.fromEntries(
    getAgentCapabilityRegistry().map((entry) => [entry.id, entry.agent])
  ),
  inputProcessors: [
    stripEphemeralContextProcessor,
    new PromptInjectionDetector({
      model: coordinatorGuardrailModel,
      threshold: 0.8,
      strategy: "rewrite",
    }),
    new LanguageDetector({
      model: coordinatorGuardrailModel,
      targetLanguages: ["English", "Spanish", "en", "es"],
      strategy: "translate",
      threshold: 0.8,
    }),
    new PIIDetector({
      model: coordinatorGuardrailModel,
      threshold: 0.6,
      strategy: "redact",
      redactionMethod: "mask",
    }),
    new TokenLimiterProcessor(120_000),
  ],
  defaultOptions: {
    maxSteps: 8,
    onIterationComplete: ({ messages, runId }) => {
      registerIntentSignalsFromMessages(runId, messages)

      const earlyStopFeedback = buildEarlyStopFeedback(runId)
      if (!earlyStopFeedback) {
        return
      }

      return {
        continue: false,
        feedback: earlyStopFeedback,
      }
    },
    delegation: {
      onDelegationStart: ({ primitiveId, prompt, iteration, runId }) => {
        if (typeof runId === "string" && runId) {
          touchRun(runId)
          registerIntentSignalsFromPrompt(runId, prompt)

          const order = validateDelegationOrder({
            runId,
            primitiveId,
            prompt,
          })

          if (!order.proceed) {
            return {
              proceed: false,
              rejectionReason:
                order.rejectionReason ??
                "Delegation rejected by orchestration policy.",
            }
          }
        }

        console.log(`[coordinator] delegation:start`, {
          agent: primitiveId,
          iteration,
          runId,
          prompt: prompt.length > 150 ? `${prompt.slice(0, 150)}...` : prompt,
        })

        if (typeof runId === "string" && runId) {
          const hint = buildSequentialInputHint(runId, prompt)
          if (hint) {
            return {
              proceed: true,
              modifiedPrompt: `${prompt}\n\n[Orchestration hint]\n${hint}`,
            }
          }
        }
      },
      onDelegationComplete: ({
        primitiveId,
        prompt,
        result,
        success,
        duration,
        error,
        iteration,
        runId,
      }) => {
        console.log(`[coordinator] delegation:complete`, {
          agent: primitiveId,
          success,
          duration: `${(duration / 1000).toFixed(1)}s`,
          iteration,
          runId,
          ...(error && { error: error.message }),
        })

        if (!success) {
          const errorSummary =
            error && typeof error.message === "string"
              ? summarizeDelegationErrorMessage(error.message)
              : ""

          return {
            feedback: `Delegation to ${primitiveId} failed${errorSummary ? `: ${errorSummary}` : ""}. RECOVERY: Delegate again to ${primitiveId} with instruction "list the workspace to find the correct file path", then retry with the resolved path. Only ask the user if no files are found.`,
          }
        }

        const producedPaths = extractWorkspacePathsFromDelegationResult(result)
        if (typeof runId === "string" && runId) {
          const hasNewOutputs =
            producedPaths.length > 0
              ? registerDelegationOutputs(runId, producedPaths)
              : false

          registerDelegationIntentProgress({
            runId,
            primitiveId,
            prompt,
            outputPaths: producedPaths,
            resultText: result?.text,
            hasNewOutputs,
          })
        }

        if (producedPaths.length > 0) {
          const finalCandidates =
            typeof runId === "string" && runId
              ? getRecentFinalOutputPaths(runId)
              : []

          const finalHint = finalCandidates.length
            ? ` Current final-candidate outputs for this run: ${finalCandidates.join(
                ", "
              )}.`
            : ""

          const pendingFeedback =
            typeof runId === "string" && runId
              ? buildPendingIntentFeedback(runId)
              : null

          return {
            feedback: `Delegation to ${primitiveId} produced output paths: ${producedPaths.join(", ")}. For sequential multi-step requests, use these generated paths as inputs to the next step instead of returning to original files unless the user explicitly asked for variants.${finalHint}${pendingFeedback ? ` ${pendingFeedback}` : ""}`,
          }
        }

        if (typeof runId === "string" && runId) {
          const pendingFeedback = buildPendingIntentFeedback(runId)
          if (pendingFeedback) {
            return {
              feedback: pendingFeedback,
            }
          }
        }
      },
      messageFilter: ({ messages, primitiveId }) => {
        const cleaned = messages.filter((m) => {
          const content =
            m && typeof m === "object"
              ? ((m as { content?: unknown }).content ?? null)
              : null
          const parts =
            content && typeof content === "object" && !Array.isArray(content)
              ? ((content as { parts?: unknown }).parts ?? null)
              : null

          if (!Array.isArray(parts)) return true

          return !parts.every(
            (p) =>
              p &&
              typeof p === "object" &&
              (((p as { type?: unknown }).type ?? null) === "tool-invocation" ||
                ((p as { type?: unknown }).type ?? null) === "tool-result")
          )
        })

        const limit = primitiveId === "creative-agent" ? 12 : 8
        return cleaned.slice(-limit)
      },
    },
  },
  memory: coordinatorMemory,
})
