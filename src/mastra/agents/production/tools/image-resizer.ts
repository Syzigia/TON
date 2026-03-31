import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import sharp from "sharp"
import type { ToolExecutionContext } from "@mastra/core/tools"
import pLimit from "p-limit"
import { sanitizePath } from "../../../workspace"
import { getFilesystem } from "../../../workspace/context"

const CONCURRENCY = 5
const BATCH_TIMEOUT_MS = 240_000

export const imageResizerTool = createTool({
  id: "image-resizer",
  description: `Resize an image to specified dimensions.

You can specify:
- Width and height (exact dimensions)
- Max dimension (fit within while preserving aspect ratio)
- Stretch (force exact dimensions, ignoring aspect ratio)

Output:
- Resized images are saved to the "resized/" folder
- Filename includes dimensions: {name}_{width}x{height}.{ext}

Examples:
- Resize to exact: { files: ["photo.jpg"], width: 2000, height: 4000 }
- Resize by width: { files: ["photo.jpg"], width: 800 }
- Max dimension: { files: ["photo.jpg"], maxDimension: 1920 }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    width: z.number().positive().optional().describe("Target width in pixels"),
    height: z
      .number()
      .positive()
      .optional()
      .describe("Target height in pixels"),
    maxDimension: z
      .number()
      .positive()
      .optional()
      .describe(
        "Maximum dimension (width or height) while preserving aspect ratio"
      ),
    stretch: z
      .boolean()
      .optional()
      .default(false)
      .describe(
        "If true, stretch to exact dimensions. If false, preserve aspect ratio"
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
        width: z.number(),
        height: z.number(),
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
    { files, width, height, maxDimension, stretch = false },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const results: Array<{
      original: string
      outputPath: string
      width: number
      height: number
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    if (!width && !height && !maxDimension) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: "Please specify width, height, or maxDimension",
        })),
        skipped: 0,
        remaining: [],
      }
    }

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()

    const promises = files.map((inputPath) =>
      limit(async () => {
        if (Date.now() - start > BATCH_TIMEOUT_MS) {
          skipped.push(inputPath)
          return
        }

        try {
          const relInput = sanitizePath(inputPath)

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

          const inputBuffer = (await fs.readFile(relInput)) as Buffer
          let pipeline = sharp(inputBuffer)

          let finalWidth = width
          let finalHeight = height

          if (maxDimension) {
            const metadata = await sharp(inputBuffer).metadata()
            const currentMax = Math.max(
              metadata.width || 0,
              metadata.height || 0
            )

            if (currentMax > maxDimension) {
              const scale = maxDimension / currentMax
              finalWidth = Math.round((metadata.width || 0) * scale)
              finalHeight = Math.round((metadata.height || 0) * scale)
            } else {
              finalWidth = metadata.width || 0
              finalHeight = metadata.height || 0
            }
          }

          if (finalWidth || finalHeight) {
            pipeline = pipeline.resize({
              width: finalWidth,
              height: finalHeight,
              fit: stretch ? "fill" : "inside",
              withoutEnlargement: true,
            })
          }

          let outputBuffer: Buffer

          switch (ext) {
            case ".jpg":
            case ".jpeg":
              outputBuffer = await pipeline.jpeg({ quality: 90 }).toBuffer()
              break
            case ".png":
              outputBuffer = await pipeline.png().toBuffer()
              break
            case ".webp":
              outputBuffer = await pipeline.webp({ quality: 90 }).toBuffer()
              break
            case ".tiff":
              outputBuffer = await pipeline.tiff({ quality: 90 }).toBuffer()
              break
            default:
              outputBuffer = await pipeline.toBuffer()
          }

          // Nombre incluye dimensiones: {name}_{width}x{height}.{ext}
          const outputPath = `resized/${baseName}_${finalWidth}x${finalHeight}${ext}`
          await fs.writeFile(outputPath, outputBuffer)

          results.push({
            original: relInput,
            outputPath,
            width: finalWidth || 0,
            height: finalHeight || 0,
          })
        } catch (err: any) {
          errors.push({ file: inputPath, error: err.message })
        }
      })
    )

    await Promise.all(promises)

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      results,
      errors,
      skipped: skipped.length,
      remaining: skipped,
    }
  },
})
