import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import sharp from "sharp"
import type { ToolExecutionContext } from "@mastra/core/tools"
import pLimit from "p-limit"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"

const CONCURRENCY = 5
const BATCH_TIMEOUT_MS = 240_000
const OUTPUT_FORMATS = ["jpg", "jpeg", "png", "webp", "tiff"] as const

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function getOutputExtension(format: string): string {
  return format.toLowerCase() === "jpg" ? ".jpeg" : `.${format.toLowerCase()}`
}

export const formatConverterTool = createTool({
  id: "format-converter",
  description: `Convert an image to a different format.

Supported input formats: jpg, jpeg, png, webp, tiff, psd, raw, arw, cr2, nef, dng, svg
Supported output formats: jpg, png, webp, tiff

Output:
- Converted images are saved to a folder named after the format
- Example: converting to webp saves to "webp/copilot.webp"
- Example: converting to png saves to "png/copilot.png"

For SVG output, use the image-vectorizer tool instead.

Examples:
- Convert to WebP: { files: ["photo.jpg"], outputFormat: "webp" }
- Convert to PNG: { files: ["photo.jpg"], outputFormat: "png", quality: 90 }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    outputFormat: z.enum(OUTPUT_FORMATS).describe("Desired output format"),
    quality: z
      .number()
      .min(1)
      .max(100)
      .optional()
      .default(80)
      .describe("Quality for lossy formats (1-100, default: 80)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    converted: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        outputPath: z.string(),
        format: z.string(),
      })
    ),
    errors: z.array(
      z.object({
        file: z.string(),
        error: z.string(),
      })
    ),
    skipped: z.number(),
    remaining: z.array(z.string()),
  }),
  execute: async (
    { files, outputFormat, quality = 80 },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const folder = resolveOutputFolder(
      context,
      undefined,
      outputFormat.toLowerCase()
    )
    const results: Array<{
      original: string
      outputPath: string
      format: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()

    const promises = files.map((inputPath) =>
      limit(async () => {
        if (Date.now() - start > BATCH_TIMEOUT_MS) {
          skipped.push(inputPath)
          return
        }

        try {
          const relInput = inputPath

          const exists = await fs.exists(relInput)
          if (!exists) {
            errors.push({
              file: relInput,
              error: "File not found in workspace",
            })
            return
          }

          const ext = path.extname(relInput).toLowerCase()
          const baseName = path.basename(relInput, ext)
          const outputExt = getOutputExtension(outputFormat)

          // Guardar en carpeta según formato: webp/, png/, jpg/, tiff/
          const outputPath = folder
            ? `${folder}/${baseName}${outputExt}`
            : `${baseName}${outputExt}`

          const inputBuffer = (await fs.readFile(relInput)) as Buffer
          let outputBuffer: Buffer

          const pipeline = sharp(inputBuffer)

          switch (outputFormat.toLowerCase()) {
            case "jpg":
            case "jpeg":
              outputBuffer = await pipeline.jpeg({ quality }).toBuffer()
              break
            case "png":
              outputBuffer = await pipeline
                .png({ quality: Math.round(quality / 10) })
                .toBuffer()
              break
            case "webp":
              outputBuffer = await pipeline.webp({ quality }).toBuffer()
              break
            case "tiff":
              outputBuffer = await pipeline.tiff({ quality }).toBuffer()
              break
            default:
              errors.push({
                file: relInput,
                error: `Unsupported output format: ${outputFormat}`,
              })
              return
          }

          await fs.writeFile(outputPath, outputBuffer)

          results.push({
            original: relInput,
            outputPath,
            format: outputFormat,
          })
        } catch (err) {
          errors.push({ file: inputPath, error: getErrorMessage(err) })
        }
      })
    )

    await Promise.all(promises)

    return {
      success: results.length > 0,
      converted: results.length,
      failed: errors.length,
      results,
      errors,
      skipped: skipped.length,
      remaining: skipped,
    }
  },
})
