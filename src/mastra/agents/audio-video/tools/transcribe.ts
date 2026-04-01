import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { audioServiceFetch } from "@/lib/audio-service"
import { getProjectContext } from "../../../workspace/context"
import { getDefaultPrefix } from "../../../workspace/s3"

function resolveApiBase(context?: ToolExecutionContext): string | null {
  const projectCtx = getProjectContext(context)
  if (projectCtx) {
    return projectCtx.s3Prefix.replace(/^users\//, "")
  }
  try {
    const defaultPrefix = getDefaultPrefix()
    return defaultPrefix.replace(/^users\//, "")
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
  execute: async ({ files, locale }, context: ToolExecutionContext) => {
    const apiBase = resolveApiBase(context)
    if (!apiBase) {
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

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/transcribe`, {
        method: "POST",
        body: JSON.stringify({
          files,
          ...(locale ? { locale } : {}),
        }),
      })
    } catch (err: any) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: `Network error: ${err.message}`,
        })),
      }
    }

    const data = await res.json()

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

    const apiResults: any[] = data.results ?? []
    const results = apiResults
      .filter((r) => !r.error)
      .map((r) => ({
        input: r.input,
        output: r.output,
        mediaType: r.mediaType,
        duration: r.duration,
        detectedLocale: r.detectedLocale,
      }))
    const errors = apiResults
      .filter((r) => r.error)
      .map((r) => ({ file: r.input, error: r.error }))

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      results,
      errors,
    }
  },
})
