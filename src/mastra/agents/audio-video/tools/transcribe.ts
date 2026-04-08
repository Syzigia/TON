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

type TranscribeApiResultItem = {
  input: string
  output?: string
  mediaType?: string
  duration?: string
  detectedLocale?: string
  error?: string
}

type TranscribeApiResponse = {
  error?: string
  results?: TranscribeApiResultItem[]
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

export const transcribeTool = createTool({
  id: "transcribe",
  requireApproval: false,
  description: `Transcribe audio or video files to text using Azure Speech AI.

Output:
- Transcription saved to "transcription/" folder as .txt
- Example: "interview.mp4" becomes "transcription/interview.txt"

Supports audio and video files. For video, audio is automatically extracted.

Examples:
- Transcribe audio: { files: ["podcast.mp3"] }
- With specific language: { files: ["video.mp4"], locale: "es-ES" }
- Multiple files: { files: ["ep1.mp3", "ep2.mp3"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to audio/video files in the workspace"
      ),
    locale: z
      .string()
      .optional()
      .describe(
        'Optional BCP-47 locale code for transcription language (e.g. "en-US", "es-ES"). Auto-detected if omitted.'
      ),
    outputFolder: z
      .string()
      .optional()
      .describe(
        "Optional destination folder for transcripts. Defaults to service standard folder if omitted."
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
        duration: z.string(),
        detectedLocale: z.string(),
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
    { files, locale, outputFolder, emitWorkspaceEvent = true },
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
      "transcription"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/transcribe`, {
        method: "POST",
        body: JSON.stringify({
          files,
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

    const data = (await res.json()) as TranscribeApiResponse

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
        (r): r is TranscribeApiResultItem & { output: string } =>
          !r.error && typeof r.output === "string"
      )
      .map((r) => ({
        input: r.input,
        output: r.output,
        mediaType: r.mediaType ?? "unknown",
        duration: r.duration ?? "",
        detectedLocale: r.detectedLocale ?? "",
      }))
    const errors = apiResults
      .filter((r): r is TranscribeApiResultItem & { error: string } =>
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
          source: "transcribe",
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
