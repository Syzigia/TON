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

type NormalizeApiResultItem = {
  input: string
  output?: string
  mediaType?: string
  error?: string
}

type NormalizeApiResponse = {
  error?: string
  results?: NormalizeApiResultItem[]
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

export const normalizeTool = createTool({
  id: "normalize-audio",
  requireApproval: false,
  description: `Normalize the audio loudness of audio or video files to broadcast standard (-16 LUFS).

Useful for making audio levels consistent across files, removing clipping, and preparing
content for publishing.

Output:
- Normalized files saved to "normalized/" folder with _normalized suffix
- Example: "podcast.mp3" becomes "normalized/podcast_normalized.mp3"
- For video: audio is normalized, video stream is preserved

Examples:
- Normalize audio: { files: ["podcast.mp3"] }
- Normalize multiple: { files: ["ep1.mp3", "ep2.mp3", "ep3.mp3"] }
- Normalize video: { files: ["interview.mp4"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to audio/video files in the workspace"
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
    { files, outputFolder, emitWorkspaceEvent = true },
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
      "normalized"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/normalize`, {
        method: "POST",
        body: JSON.stringify({
          files,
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

    const data = (await res.json()) as NormalizeApiResponse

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
        (r): r is NormalizeApiResultItem & { output: string } =>
          !r.error && typeof r.output === "string"
      )
      .map((r) => ({
        input: r.input,
        output: r.output,
        mediaType: r.mediaType ?? "unknown",
      }))
    const errors = apiResults
      .filter((r): r is NormalizeApiResultItem & { error: string } =>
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
          source: "normalize-audio",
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
