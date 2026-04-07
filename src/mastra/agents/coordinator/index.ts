import { Agent } from "@mastra/core/agent"
import {
  TokenLimiterProcessor,
  PromptInjectionDetector,
  LanguageDetector,
  PIIDetector,
} from "@mastra/core/processors"
import { coordinatorMemory } from "../../memory"
import { productionAgent } from "../production"
import { gpt53ChatModelId } from "../../models/azure-openai"
import { photosAgent } from "../photos"
import { pdfAgent } from "../pdf"
import { audioVideoAgent } from "../audio-video"
import { creativeAgent } from "../creative"
import {
  coordinatorOrchestrationInstructions,
  extractWorkspacePathsFromDelegationResult,
} from "./orchestration"
import {
  buildSequentialInputHint,
  buildPendingIntentFeedback,
  getRecentFinalOutputPaths,
  registerDelegationIntentProgress,
  registerIntentSignalsFromMessages,
  registerIntentSignalsFromPrompt,
  registerDelegationOutputs,
  touchRun,
  validateDelegationOrder,
} from "./run-orchestration-registry"

const coordinatorGuardrailModel =
  process.env.COORDINATOR_GUARDRAIL_MODEL?.trim() || "openai/gpt-4o-mini"

const coordinatorInstructions = `You are the brain of the system. You delegate tasks to specialized domain agents.
Your only job is to understand the user's intent and delegate it to the correct agent.
DO NOT invent paths, DO NOT transform filenames — pass exactly what the user says.

## When to delegate to each agent:

### production-agent
- Convert images to WebP
- Background removal, format conversion, image resizing, vectorization
- Audio and video conversion
- Batch asset resizing, preflight checking, watermarking, image enhancement
- Any file conversion or asset processing task
- NOT for LUT/color grading/photo look adjustments
- Relative resize requests such as "al doble", "a la mitad", "al 150%", or "2x" also go to production-agent

### audio-video-agent
- Transcribe speech from audio or video files to text
- Extract highlight clips from a video or audio using AI
- Normalize audio loudness (broadcast standard -16 LUFS)
- Remove silent pauses from recordings

### photos-agent
- Any task related to photo quality, color grading, or visual enhancement
- Blur detection, brightness, contrast, temperature, tint, saturation
- Vignette, grain, grayscale, sepia, negative, threshold filters
- Shadow/highlight recovery, gamma, sharpen, blur, edge detection, LUT
- Includes workspace discovery for image/LUT files needed to complete the task

### pdf-agent
- Merge, split, compress PDFs
- Convert PDFs to images or images to PDF
- Edit PDF metadata, extract text
- Any PDF manipulation task

### creative-agent
- Research topics, trends, or any subject matter
- Generate comprehensive reports on any topic
- When user asks about "tendencias" (trends), "busca" (search), "investiga" (research), "dime sobre" (tell me about)
- ANY research or information gathering request

## Important rules

0. **Routing priority**:
   - Use capability-accurate delegation by operation, not by broad domain wording.
   - Background removal ALWAYS belongs to production-agent.
   - Photo enhancement (color/contrast/sharpen/LUT/etc.) belongs to photos-agent.
   - For mixed requests on the same image (e.g., remove background + enhance), split into sequential delegations in the SAME run: production-agent first, then photos-agent using the generated path.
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
  agents: {
    productionAgent,
    photosAgent,
    pdfAgent,
    audioVideoAgent,
    creativeAgent,
  },
  inputProcessors: [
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
        messages,
      }) => {
        if (typeof runId === "string" && runId) {
          touchRun(runId)
          registerIntentSignalsFromMessages(runId, messages)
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
          const hint = buildSequentialInputHint(runId)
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
          return {
            feedback: `Delegation to ${primitiveId} failed${error ? `: ${error.message}` : ""}. RECOVERY: Delegate again to ${primitiveId} with instruction "list the workspace to find the correct file path", then retry with the resolved path. Only ask the user if no files are found.`,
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
          const parts = (m as any).content?.parts
          if (!Array.isArray(parts)) return true
          return !parts.every(
            (p: any) => p.type === "tool-invocation" || p.type === "tool-result"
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
