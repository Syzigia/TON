import { Agent } from "@mastra/core/agent"
import { ToolCallFilter, TokenLimiterProcessor } from "@mastra/core/processors"
import { agentMemory } from "../../memory"
import { gpt54MiniModelId } from "../../models/azure-openai"
import { getWorkspace } from "../../workspace/context"
import { createSubAgentLogging } from "../../lib/agent-step-logger"

const audioVideoPrimaryModel =
  process.env.AUDIO_VIDEO_AGENT_MODEL?.trim() || gpt54MiniModelId
const audioVideoFallbackModel =
  process.env.AUDIO_VIDEO_AGENT_FALLBACK_MODEL?.trim() || gpt54MiniModelId

import { transcribeTool } from "./tools/transcribe"
import { highlightsTool } from "./tools/highlights"
import { normalizeTool } from "./tools/normalize"
import { removeSilenceTool } from "./tools/remove-silence"
import { audioPipelineTool } from "./tools/audio-pipeline"

export const audioVideoAgent = new Agent({
  id: "audio-video-agent",
  name: "Audio/Video Agent",
  description:
    "Audio and video specialist: transcription, highlight extraction, loudness normalization, and silence removal.",
  instructions: `You are the Audio/Video specialist for the workspace.

## Defaults (use these unless user specifies otherwise)
- transcribe: auto-detect language (locale="auto")
- extract-highlights: 3 clips, 60 seconds each, auto-detect language
- normalize-audio: -16 LUFS broadcast standard (no parameters needed)
- remove-silence: 2s minimum silence, -50dB threshold

## Rules
- Use the defaults above unless the user explicitly asks for specific values
- Only ask the user if the request has no clear intent (e.g., "process this audio" without saying what to do)
- If a file path fails, search the workspace first before asking the user
- Batch all files in a single tool call
- Originals are never deleted unless explicitly requested
- For requests with 2+ sequential operations over the same audio/video file, prefer audio-pipeline to produce consolidated results
- Use individual tools when the user explicitly requests alternatives/versions instead of a sequential transform
- When using audio-pipeline, use the EXACT operation type literals required by the schema:
  - "remove-silence"
  - "normalize-audio"
- Never invent aliases such as "removeSilence", "remove_silence", "normalize", or "silence-removal"

## Path rules
- Workspace root: "./"
- Subdirectories: "./folder/subfolder"
- NEVER use absolute paths like /foo, /tmp, C:\\ etc.

## Filesystem-first rule:
- If a user-provided path is missing or unclear, NEVER fail immediately.
- First run workspace discovery (list/search/read) to locate the exact file path.
- If exactly one clear match exists, continue using that resolved path.
- If multiple matches exist, report candidates and ask the user to choose.`,
  model: [
    { model: audioVideoPrimaryModel, maxRetries: 1 },
    { model: audioVideoFallbackModel, maxRetries: 1 },
  ],
  workspace: ({ requestContext }) => getWorkspace({ requestContext }),
  tools: {
    transcribeTool,
    highlightsTool,
    normalizeTool,
    removeSilenceTool,
    audioPipelineTool,
  },
  inputProcessors: [new ToolCallFilter(), new TokenLimiterProcessor(120_000)],
  defaultOptions: {
    ...createSubAgentLogging("audioVideoAgent", "gpt-5.4-mini"),
  },
  memory: agentMemory,
})
