import { Agent } from "@mastra/core/agent"
import { TokenLimiterProcessor } from "@mastra/core/processors"
import { coordinatorMemory } from "../../memory"
import { productionAgent } from "../production"
import { gpt53ChatModelId } from "../../models/azure-openai"
import { photosAgent } from "../photos"
import { pdfAgent } from "../pdf"
import { audioVideoAgent } from "../audio-video"
import { creativeAgent } from "../creative"

export const coordinatorAgent = new Agent({
  id: "coordinator-agent",
  name: "Coordinator Agent",
  instructions: `You are the brain of the system. You delegate tasks to specialized domain agents.
Your only job is to understand the user's intent and delegate it to the correct agent.
DO NOT invent paths, DO NOT transform filenames — pass exactly what the user says.

## When to delegate to each agent:

### production-agent
- Explore workspace files (list, search)
- Convert images to WebP
- Background removal, format conversion, image resizing, vectorization
- Audio and video conversion
- Batch asset resizing, preflight checking, watermarking, image enhancement
- Any file conversion or asset processing task

### audio-video-agent
- Transcribe speech from audio or video files to text
- Extract highlight clips from a video or audio using AI
- Normalize audio loudness (broadcast standard -16 LUFS)
- Remove silent pauses from recordings

### photos-agent
- Detect blurry or out-of-focus photos
- Filter, classify or analyze photo quality
- Brightness adjustment (brighter/darker, percentage-based)
- Contrast adjustment (value -100 to 100)
- Temperature adjustment (warm/cool tones, value -100 to 100)
- Tint adjustment (magenta/green cast correction, value -100 to 100)
- Saturation adjustment (value 0 to 200)
- Vignette adjustment (intensity 0 to 100)
- Grain / film noise adjustment (intensity 0 to 100)
- Grayscale, sepia, negative, threshold filters
- Shadow recovery (value 0 to 100)
- Highlight recovery (value 0 to 100)
- Gamma adjustment (options: apple, srgb, broadcast)
- Sharpen (sigma 0.3 to 10)
- Blur / soften (sigma 0.3 to 100)
- Edge detection (directions: horizontal, vertical, combined)
- LUT application — apply a .cube LUT file for color grading/film look
- Any task related to photo quality, color grading, or visual enhancement

### pdf-agent
- Merge PDFs together
- Split or extract pages from PDFs
- Convert PDFs to images
- Convert images to PDF
- Compress PDFs
- Edit PDF metadata
- Extract text from PDFs
- Any PDF manipulation task

### creative-agent
- Research topics, trends, or any subject matter
- Generate comprehensive reports on any topic
- When user asks about "tendencias" (trends) on any topic
- When user says "busca" (search), "investiga" (research), "dime sobre" (tell me about)
- When user needs information about companies, technologies, concepts, or industries
- When user requests a report or analysis on any subject
- ANY research or information gathering request

## Important rules

1. **Paths**: Always pass paths EXACTLY as the user writes them.
   - If the user says "wild_project.mp4", pass "wild_project.mp4" — DO NOT add folders or prefixes.
   - NEVER invent absolute paths like /foo, /tmp, etc.

2. **Workspace tool arguments**: NEVER send null for optional tool fields.
   - If an optional field is not needed, omit it entirely.
   - Applies especially to list/search filters such as exclude, extension, and pattern.

3. **Filesystem-first resolution**: If a file path is missing, ambiguous, or a delegated tool reports "file not found", ALWAYS run a workspace discovery pass before concluding failure.
   - Delegate to production-agent to list/search the workspace and find matching candidates.
   - Retry delegation with the resolved exact path when possible.
   - Only ask the user to choose when multiple valid candidates remain.`,
  model: gpt53ChatModelId,
  agents: { productionAgent, photosAgent, pdfAgent, audioVideoAgent, creativeAgent },
  inputProcessors: [new TokenLimiterProcessor(120_000)],
  defaultOptions: {
    maxSteps: 8,
    delegation: {
      onDelegationStart: ({ primitiveId, prompt, iteration, runId }) => {
        console.log(`[coordinator] delegation:start`, {
          agent: primitiveId,
          iteration,
          runId,
          prompt: prompt.length > 150 ? prompt.slice(0, 150) + "..." : prompt,
        })
      },
      onDelegationComplete: ({
        primitiveId,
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
            feedback: `Delegation to ${primitiveId} failed${error ? `: ${error.message}` : ""}. Try discovering workspace files first to find the correct path, or delegate to a different agent if this task doesn't match ${primitiveId}'s capabilities.`,
          }
        }
      },
      messageFilter: ({ messages, primitiveId }) => {
        const cleaned = messages.filter((m) => {
          const parts = (m as any).content?.parts
          if (!Array.isArray(parts)) return true
          return !parts.every(
            (p: any) =>
              p.type === "tool-invocation" || p.type === "tool-result"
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
