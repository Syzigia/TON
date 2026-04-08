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

type RemoveSilenceApiResultItem = {
  input: string
  output?: string
  mediaType?: string
  error?: string
}

type RemoveSilenceApiResponse = {
  error?: string
  results?: RemoveSilenceApiResultItem[]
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

export const removeSilenceTool = createTool({
  id: "remove-silence",
  requireApproval: false,
  description: `Remove silent sections from audio or video files.

Useful for cleaning up recordings, interviews, and podcasts to reduce dead air.
For video files, the video stream is preserved while only the audio silence is removed.

Output:
- Files saved to "silence-removed/" folder with _no_silence suffix
- Example: "interview.mp3" becomes "silence-removed/interview_no_silence.mp3"

Examples:
- Remove silence (defaults): { files: ["recording.mp3"] }
- Aggressive removal (shorter gaps): { files: ["podcast.mp3"], silenceDuration: 0.5 }
- Custom threshold: { files: ["audio.wav"], silenceDuration: 1, threshold: -40 }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to audio/video files in the workspace"
      ),
    silenceDuration: z
      .number()
      .positive()
      .optional()
      .default(2)
      .describe(
        "Minimum duration in seconds to consider a pause as silence (default: 2)"
      ),
    threshold: z
      .number()
      .max(0)
      .optional()
      .default(-50)
      .describe(
        "dB level below which audio is considered silence (default: -50). Higher values (e.g. -40) remove more audio."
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
        output: z.string(),
        mediaType: z.string(),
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
      silenceDuration = 2,
      threshold = -50,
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
      "silence-removed"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/remove-silence`, {
        method: "POST",
        body: JSON.stringify({
          files,
          silenceDuration,
          threshold,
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

    const data = (await res.json()) as RemoveSilenceApiResponse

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
        (r): r is RemoveSilenceApiResultItem & { output: string } =>
          !r.error && typeof r.output === "string"
      )
      .map((r) => ({
        input: r.input,
        output: r.output,
        mediaType: r.mediaType ?? "unknown",
      }))
    const errors = apiResults
      .filter((r): r is RemoveSilenceApiResultItem & { error: string } =>
        typeof r.error === "string"
      )
      .map((r) => ({ file: r.input, error: r.error }))

    if (emitWorkspaceEvent && results.length > 0) {
      const outputPaths = results.map((r) => r.output)
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: outputPaths,
          folders: deriveFolders(outputPaths),
          source: "remove-silence",
        },
      })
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
