import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { audioServiceFetch } from "@/lib/audio-service"
import {
  getProjectContext,
  resolveOutputFolder,
} from "../../../workspace/context"
import {
  emitWorkspaceEventByPrefix,
  deriveFolders,
} from "../../../workspace/events"

const MODELS = ["small", "medium", "large"] as const

type BackgroundRemovalApiResult = {
  input: string
  output?: string
  error?: string
}

type BackgroundRemovalApiResponse = {
  error?: string
  results?: BackgroundRemovalApiResult[]
}

export const backgroundRemoverTool = createTool({
  id: "background-remover",
  requireApproval: false,
  description: `Remove the background from an image using AI.

This tool automatically converts the image to PNG to preserve transparency.

Output:
- Images are saved to the "backgroundRemoved/" folder
- Example: "copilot.jpg" becomes "backgroundRemoved/copilot.png"

Models:
- small: Fastest, ~40MB (good for previews)
- medium: Best balance (default, ~80MB)
- large: Highest quality, slower

Examples:
- Remove background: { files: ["photo.jpg"] }
- Remove from multiple: { files: ["photo1.jpg", "photo2.png"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    model: z
      .enum(MODELS)
      .optional()
      .default("medium")
      .describe("Model size: small (fast), medium (default), large (quality)"),
    outputFolder: z
      .string()
      .optional()
      .describe("Optional output folder name (default: backgroundRemoved)"),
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
        original: z.string(),
        outputPath: z.string(),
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
    { files, model = "medium", outputFolder, emitWorkspaceEvent = true },
    context: ToolExecutionContext
  ) => {
    const projectCtx = getProjectContext(context)
    if (!projectCtx) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({ file: f, error: "No project context" })),
      }
    }

    const { s3Prefix } = projectCtx
    const apiBase = s3Prefix.replace(/^users\//, "")
    const resolvedOutputFolder = resolveOutputFolder(
      context,
      outputFolder,
      "backgroundRemoved"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/remove-background`, {
        method: "POST",
        body: JSON.stringify({
          files,
          model,
          ...(resolvedOutputFolder
            ? { outputPath: resolvedOutputFolder }
            : {}),
        }),
      })
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unknown network error"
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

    const data = (await res.json()) as BackgroundRemovalApiResponse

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
        (r): r is BackgroundRemovalApiResult & { output: string } =>
          !r.error && typeof r.output === "string"
      )
      .map((r) => ({ original: r.input, outputPath: r.output }))
    const errors = apiResults
      .filter((r): r is BackgroundRemovalApiResult & { error: string } =>
        typeof r.error === "string"
      )
      .map((r) => ({ file: r.input, error: r.error }))

    if (emitWorkspaceEvent && results.length > 0) {
      const outputPaths = results.map((r) => r.outputPath)
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: outputPaths,
          folders: deriveFolders(outputPaths),
          source: "background-remover",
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
