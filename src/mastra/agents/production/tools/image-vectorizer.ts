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

const MODES = ["default", "graphic"] as const

type ImageVectorizerApiResult = {
  input: string
  output?: string
  mode?: string
  error?: string
}

type ImageVectorizerApiResponse = {
  error?: string
  results?: ImageVectorizerApiResult[]
}

export const imageVectorizerTool = createTool({
  id: "image-vectorizer",
  requireApproval: false,
  description: `Convert a raster image (JPG/PNG) to SVG vector format.

Output:
- Vectorized images are saved to the "vectorized/" folder
- Example: "copilot.jpg" becomes "vectorized/copilot.svg"

Modes:
- default: Best for photos and complex images
- graphic: Best for logos, icons, and clipart

Examples:
- Convert to SVG: { files: ["photo.jpg"] }
- For logo/clipart: { files: ["logo.png"], mode: "graphic" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    mode: z
      .enum(MODES)
      .optional()
      .default("default")
      .describe("Mode: default (photos), graphic (logos/clipart)"),
    outputFolder: z
      .string()
      .optional()
      .describe("Optional output folder name (default: vectorized)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        outputPath: z.string(),
        mode: z.string(),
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
    { files, mode = "default", outputFolder },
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
      "vectorized"
    )

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/vectorize`, {
        method: "POST",
        body: JSON.stringify({
          files,
          mode,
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

    const data = (await res.json()) as ImageVectorizerApiResponse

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
        (r): r is ImageVectorizerApiResult & { output: string } =>
          !r.error && typeof r.output === "string"
      )
      .map((r) => ({
        original: r.input,
        outputPath: r.output,
        mode: r.mode ?? mode,
      }))
    const errors = apiResults
      .filter((r): r is ImageVectorizerApiResult & { error: string } =>
        typeof r.error === "string"
      )
      .map((r) => ({ file: r.input, error: r.error }))

    if (results.length > 0) {
      const outputPaths = results.map((r) => r.outputPath)
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: outputPaths,
          folders: deriveFolders(outputPaths),
          source: "image-vectorizer",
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
