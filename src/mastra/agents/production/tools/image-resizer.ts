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

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const imageResizerTool = createTool({
  id: "image-resizer",
  description: `Resize an image to specified dimensions.

You can specify:
- Width and height (exact dimensions)
- Max dimension (fit within while preserving aspect ratio)
- Scale factor from the original size (for example 2 = double size)
- Percentage from the original size (for example 150 = 150%)
- Stretch (force exact dimensions, ignoring aspect ratio)

Output:
- Resized images are saved to the "resized/" folder
- Filename includes dimensions: {name}_{width}x{height}.{ext}

Examples:
- Resize to exact: { files: ["photo.jpg"], width: 2000, height: 4000 }
- Resize by width: { files: ["photo.jpg"], width: 800 }
- Max dimension: { files: ["photo.jpg"], maxDimension: 1920 }
- Double size: { files: ["photo.jpg"], scale: 2 }
- Resize to 150%: { files: ["photo.jpg"], percent: 150 }`,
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
    scale: z
      .number()
      .positive()
      .optional()
      .describe(
        "Scale factor relative to the original image size. Example: 2 doubles the image, 0.5 reduces it by half"
      ),
    percent: z
      .number()
      .positive()
      .optional()
      .describe(
        "Percentage relative to the original image size. Example: 150 makes the image 150% of the original"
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
    { files, width, height, maxDimension, scale, percent, stretch = false },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const folder = resolveOutputFolder(context, undefined, "resized")
    const results: Array<{
      original: string
      outputPath: string
      width: number
      height: number
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    if (!width && !height && !maxDimension && !scale && !percent) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error:
            "Please specify width, height, maxDimension, scale, or percent",
        })),
        skipped: 0,
        remaining: [],
      }
    }

    if (scale && percent) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: "Please specify either scale or percent, not both",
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

          const inputBuffer = (await fs.readFile(relInput)) as Buffer
          const metadata = await sharp(inputBuffer).metadata()
          const originalWidth = metadata.width || 0
          const originalHeight = metadata.height || 0
          let pipeline = sharp(inputBuffer)

          let finalWidth = width
          let finalHeight = height
          const relativeScale = scale ?? (percent ? percent / 100 : undefined)

          if (relativeScale) {
            finalWidth = Math.max(1, Math.round(originalWidth * relativeScale))
            finalHeight = Math.max(
              1,
              Math.round(originalHeight * relativeScale)
            )
          } else if (maxDimension) {
            const currentMax = Math.max(originalWidth, originalHeight)

            if (currentMax > maxDimension) {
              const resizeScale = maxDimension / currentMax
              finalWidth = Math.round(originalWidth * resizeScale)
              finalHeight = Math.round(originalHeight * resizeScale)
            } else {
              finalWidth = originalWidth
              finalHeight = originalHeight
            }
          }

          if (finalWidth || finalHeight) {
            pipeline = pipeline.resize({
              width: finalWidth,
              height: finalHeight,
              fit: stretch ? "fill" : "inside",
              withoutEnlargement: !relativeScale,
            })
          }

          let outputBuffer: Buffer
          let outputInfo: sharp.OutputInfo

          switch (ext) {
            case ".jpg":
            case ".jpeg":
              ;({ data: outputBuffer, info: outputInfo } = await pipeline
                .jpeg({ quality: 90 })
                .toBuffer({ resolveWithObject: true }))
              break
            case ".png":
              ;({ data: outputBuffer, info: outputInfo } = await pipeline
                .png()
                .toBuffer({ resolveWithObject: true }))
              break
            case ".webp":
              ;({ data: outputBuffer, info: outputInfo } = await pipeline
                .webp({ quality: 90 })
                .toBuffer({ resolveWithObject: true }))
              break
            case ".tiff":
              ;({ data: outputBuffer, info: outputInfo } = await pipeline
                .tiff({ quality: 90 })
                .toBuffer({ resolveWithObject: true }))
              break
            default:
              ;({ data: outputBuffer, info: outputInfo } =
                await pipeline.toBuffer({
                  resolveWithObject: true,
                }))
          }

          const outputWidth = outputInfo.width
          const outputHeight = outputInfo.height

          // Nombre incluye dimensiones: {name}_{width}x{height}.{ext}
          const outputPath = folder
            ? `${folder}/${baseName}_${outputWidth}x${outputHeight}${ext}`
            : `${baseName}_${outputWidth}x${outputHeight}${ext}`
          await fs.writeFile(outputPath, outputBuffer)

          results.push({
            original: relInput,
            outputPath,
            width: outputWidth,
            height: outputHeight,
          })
        } catch (err) {
          errors.push({ file: inputPath, error: getErrorMessage(err) })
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
