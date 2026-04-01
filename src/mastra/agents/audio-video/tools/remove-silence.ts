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
    return getDefaultPrefix().replace(/^users\//, "")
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
    { files, silenceDuration = 2, threshold = -50 },
    context: ToolExecutionContext
  ) => {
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
      res = await audioServiceFetch(`/${apiBase}/remove-silence`, {
        method: "POST",
        body: JSON.stringify({ files, silenceDuration, threshold }),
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
