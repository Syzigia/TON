import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { getProjectContext } from "../../../workspace/context"
import {
  emitWorkspaceEventByPrefix,
  deriveFolders,
} from "../../../workspace/events"
import { audioServiceFetch } from "@/lib/audio-service"

const OUTPUT_FORMATS = ["png", "webp", "jpeg"] as const

type ImageEnhancerApiResult = {
  input: string
  output: string
  originalWidth: number
  originalHeight: number
  newWidth: number
  newHeight: number
  error?: string
}

export const imageEnhancerTool = createTool({
  id: "image-enhancer",
  requireApproval: false,
  description: `Upscale and enhance images using high-quality interpolation.

This tool uses Lanczos3 interpolation to upscale images with minimal quality loss.

Output:
- Enhanced images are saved to the "enhanced/" folder
- Filename includes scale factor: {name}_{scale}x.{ext}
- Example: "copilot.jpg" upscaled 2x becomes "enhanced/copilot_2x.png"

Supported scales: 2x, 3x, 4x

Examples:
- Upscale 2x: { files: ["small-photo.jpg"], scale: 2 }
- Upscale 4x: { files: ["photo.jpg"], scale: 4 }
- Upscale and convert to WebP: { files: ["photo.jpg"], scale: 2, outputFormat: "webp" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of image file paths to upscale"),
    scale: z
      .number()
      .positive()
      .max(4)
      .default(2)
      .describe("Upscale factor (2, 3, or 4)"),
    outputFormat: z
      .enum(OUTPUT_FORMATS)
      .optional()
      .describe("Output format (default: preserve original)"),
    quality: z
      .number()
      .min(1)
      .max(100)
      .optional()
      .default(90)
      .describe("Output quality for lossy formats (1-100)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        outputPath: z.string(),
        originalWidth: z.number(),
        originalHeight: z.number(),
        newWidth: z.number(),
        newHeight: z.number(),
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
    { files, scale = 2, outputFormat, quality = 90 },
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

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/upscale`, {
        method: "POST",
        body: JSON.stringify({
          files,
          scale,
          outputFormat,
          quality,
        }),
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error"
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

    const apiResults: ImageEnhancerApiResult[] = data.results ?? []
    const results = apiResults
      .filter((r) => !r.error)
      .map((r) => ({
        original: r.input,
        outputPath: r.output,
        originalWidth: r.originalWidth,
        originalHeight: r.originalHeight,
        newWidth: r.newWidth,
        newHeight: r.newHeight,
      }))
    const errors = apiResults
      .filter((r) => r.error)
      .map((r) => ({
        file: r.input,
        error: r.error ?? "Unknown error",
      }))

    if (results.length > 0) {
      const outputPaths = results.map((r) => r.outputPath)
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: outputPaths,
          folders: deriveFolders(outputPaths),
          source: "image-enhancer",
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
