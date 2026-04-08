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
  buildPendingIntentFeedback,
  buildSequentialInputHint,
  coordinatorOrchestrationInstructions,
  extractWorkspacePathsFromDelegationResult,
  getRecentFinalOutputPaths,
  registerDelegationIntentProgress,
  registerDelegationOutputs,
  registerIntentSignalsFromPrompt,
  summarizeDelegationErrorMessage,
  touchRun,
  validateDelegationOrder,
} from "./orchestration"

const coordinatorGuardrailModel =
  process.env.COORDINATOR_GUARDRAIL_MODEL?.trim() || "openai/gpt-4o-mini"

const coordinatorRoutingGuidance = buildCoordinatorRoutingGuidance()

const coordinatorInstructions = `You are the brain of the system. You delegate tasks to specialized domain agents.
Your only job is to understand the user's intent and delegate it to the correct agent.
DO NOT invent paths, DO NOT transform filenames — pass exactly what the user says.

## When to delegate to each agent:
${coordinatorRoutingGuidance}

## Important rules

0. **Routing priority**:
   - Use capability-accurate delegation by operation, not by broad domain wording.
   - Background removal ALWAYS belongs to production-agent.
   - Photo enhancement (color/contrast/sharpen/LUT/etc.) belongs to photos-agent.
   - For mixed requests on the same image (e.g., remove background + enhance), split into sequential delegations in the SAME run and let dependency order drive execution.
   - Do this even when the user also asks to "find/list files" first.

1. **Paths**: Always pass paths EXACTLY as the user writes them.
   - If the user says "wild_project.mp4", pass "wild_project.mp4" — DO NOT add folders or prefixes.
   - NEVER invent absolute paths like /foo, /tmp, etc.

2. **Workspace tool arguments**: NEVER send null for optional tool fields.
   - If an optional field is not needed, omit it entirely.
   - Applies especially to list/search filters such as exclude, extension, and pattern.

3. **Filesystem-first resolution**: If a file path is missing, ambiguous, or a delegated tool reports "file not found", ALWAYS run a workspace discovery pass before concluding failure.
   - Delegate to the SAME specialist agent to list/search the workspace and find matching candidates.
   - Retry delegation with the resolved exact path when possible.
   - Only ask the user to choose when multiple valid candidates remain.

4. **Relative resize phrasing**: When the user asks to resize an image using relative language, preserve that intent in the delegation.
   - Examples: "al doble", "a la mitad", "al 150%", "2x", "0.5x"
   - Delegate to production-agent in a way that clearly implies scale or percent, not guessed pixel dimensions.

5. **Sequential transforms default**: For chained edit requests on the same file, produce one final deliverable unless user explicitly asks for variants/options.
   - Photos: prefer photos-agent photo-pipeline for multi-adjustment sequences.
   - Audio/video: prefer audio-video-agent audio-pipeline for multi-step audio/video sequences.
   - Pass outputFolder only if user specifies destination. Otherwise keep root-level naming defaults.

## Error Recovery Protocol

When a delegation fails with "file not found" or similar path errors:
1. NEVER ask the user for the correct path immediately.
2. ALWAYS delegate to the SAME specialist agent with: "list the workspace to find [filename]".
3. If found: retry the original task with the resolved path.
4. If multiple matches: present ONLY the candidates to the user.
5. If not found: THEN ask the user.

## Example recovery flow:
- User: "convierte foto.jpg a webp"
- Delegate to production-agent: convert-to-webp with "foto.jpg"
- Tool returns: "File not found"
- Delegate to production-agent: "list workspace to find foto.jpg"
- Found: "photos/foto.jpg"
- Retry: convert-to-webp with "photos/foto.jpg"
- Success: report result to user
${coordinatorOrchestrationInstructions}`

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
    maxSteps: 12,
    delegation: {
      onDelegationStart: ({
        primitiveId,
        prompt,
        iteration,
        runId,
      }) => {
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
          prompt: prompt.length > 150 ? prompt.slice(0, 150) + "..." : prompt,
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
          if (producedPaths.length > 0) {
            registerDelegationOutputs(runId, producedPaths)
          }

          registerDelegationIntentProgress({
            runId,
            primitiveId,
            prompt,
            outputPaths: producedPaths,
            resultText: result?.text,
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
        // Creative agent benefits from more context for research tasks
        const limit = primitiveId === "creative-agent" ? 20 : 10
        return cleaned.slice(-limit)
      },
    },
  },
  memory: coordinatorMemory,
})
