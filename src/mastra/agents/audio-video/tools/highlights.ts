import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { audioServiceFetch } from "@/lib/audio-service"
import {
  getProjectContext,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getDefaultPrefix } from "../../../workspace/s3"
import {
  emitWorkspaceEventByPrefix,
  deriveFolders,
} from "../../../workspace/events"

type HighlightClip = {
  output: string
  start: number
  end: number
  duration: string
  reason: string
}

type HighlightApiResultItem = {
  input: string
  mediaType?: string
  clips?: HighlightClip[]
  error?: string
}

type HighlightApiResponse = {
  error?: string
  results?: HighlightApiResultItem[]
}

function resolveApiBase(context?: ToolExecutionContext): {
  apiBase: string
  s3Prefix: string
} | null {
  const projectCtx = getProjectContext(context)
  if (projectCtx) {
    return {
      apiBase: projectCtx.s3Prefix.replace(/^users\//, ""),
      s3Prefix: projectCtx.s3Prefix,
    }
  }
  try {
    const defaultPrefix = getDefaultPrefix()
    return {
      apiBase: defaultPrefix.replace(/^users\//, ""),
      s3Prefix: defaultPrefix,
    }
  } catch {
    return null
  }
}

export const highlightsTool = createTool({
  id: "extract-highlights",
  requireApproval: true,
  description: `Extract the best highlight clips from a video or audio file using AI.

The tool transcribes the file, then uses an LLM to identify the most engaging moments
and cuts them as separate clips.

Output:
- Clips saved to "highlights/" folder
- Example: "interview.mp4" with 3 clips → "highlights/interview_001.mp4", "highlights/interview_002.mp4", etc.

Examples:
- Get 3 clips (default): { files: ["talk.mp4"] }
- Get 5 clips of 30s each: { files: ["talk.mp4"], clipCount: 5, clipDuration: 30 }
- With specific language: { files: ["podcast.mp3"], locale: "es-ES" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to audio/video files in the workspace"
      ),
    clipCount: z
      .number()
      .int()
      .min(1)
      .max(20)
      .optional()
      .default(3)
      .describe("Number of highlight clips to extract (default: 3)"),
    clipDuration: z
      .number()
      .int()
      .min(5)
      .optional()
      .default(60)
      .describe("Target duration of each clip in seconds (default: 60)"),
    locale: z
      .string()
      .optional()
      .describe(
        'Optional BCP-47 locale for transcription (e.g. "en-US", "es-ES"). Auto-detected if omitted.'
      ),
    outputFolder: z
      .string()
      .optional()
      .describe(
        "Optional destination folder. Defaults to service standard folder if omitted."
      ),
    emitWorkspaceEvent: z
      .boolean()
      .optional()
      .default(true)
      .describe(
        "Whether to emit workspace events for generated files (default: true)"
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        input: z.string(),
        mediaType: z.string(),
        clips: z.array(
          z.object({
            output: z.string(),
            start: z.number(),
            end: z.number(),
            duration: z.string(),
            reason: z.string(),
          })
        ),
      })
    ),
    errors: z.array(
      z.object({
        file: z.string(),
        error: z.string(),
      })
    ),
  }),
  execute: async (
    {
      files,
      clipCount = 3,
      clipDuration = 60,
      locale,
      outputFolder,
      emitWorkspaceEvent = true,
    },
    context: ToolExecutionContext
  ) => {
    const resolved = resolveApiBase(context)
    if (!resolved) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: "No workspace context available",
        })),
      }
    }

    const { apiBase, s3Prefix } = resolved
    const resolvedOutputFolder = resolveOutputFolder(
      context,
      outputFolder,
      "highlights"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/highlights`, {
        method: "POST",
        body: JSON.stringify({
          files,
          clipCount,
          clipDuration,
          ...(locale ? { locale } : {}),
          ...(resolvedOutputFolder
            ? { outputPath: resolvedOutputFolder }
            : {}),
        }),
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown network error"
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: `Network error: ${message}`,
        })),
      }
    }

    const data = (await res.json()) as HighlightApiResponse

    if (!res.ok) {
      const msg = data.error ?? `API error ${res.status}`
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({ file: f, error: msg })),
      }
    }

    const apiResults = Array.isArray(data.results) ? data.results : []
    const results = apiResults
      .filter(
        (r): r is HighlightApiResultItem & { clips: HighlightClip[] } => !r.error
      )
      .map((r) => ({
        input: r.input,
        mediaType: r.mediaType ?? "unknown",
        clips: r.clips ?? [],
      }))
    const errors = apiResults
      .filter((r): r is HighlightApiResultItem & { error: string } =>
        typeof r.error === "string"
      )
      .map((r) => ({ file: r.input, error: r.error }))

    if (emitWorkspaceEvent && results.length > 0) {
      const outputPaths = results.flatMap((r) =>
        (r.clips as { output: string }[]).map((c) => c.output)
      )
      if (outputPaths.length > 0) {
        void emitWorkspaceEventByPrefix({
          s3Prefix,
          eventType: "files_added",
          payload: {
            paths: outputPaths,
            folders: deriveFolders(outputPaths),
            source: "extract-highlights",
          },
        })
      }
    }

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      results,
      errors,
    }
  },
})
