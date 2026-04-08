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

const WatermarkConfigSchema = z.object({
  type: z.enum(["text", "image"]),
  content: z
    .string()
    .describe("Text content OR path to watermark image in workspace"),
  position: z.enum(["center", "bottom-right", "tile"]),
  opacity: z.number().min(0).max(100).default(30),
  fontSize: z.number().positive().optional(),
  color: z.string().optional(),
})

export const watermarkProoferTool = createTool({
  id: "watermark-proofer",
  description: `Apply watermarks to files for proofing purposes.

Output:
- Watermarked images are saved to the "proofs/" folder with _proof suffix
- Example: "copilot.jpg" becomes "proofs/copilot_proof.png"

Configure different watermarks for different file types. Supports text and image watermarks with configurable position, opacity, and other options.

Examples:
- Text watermark: { files: ["photo.jpg"], watermarkConfig: { byExtension: { ".jpg": { type: "text", content: "SAMPLE", position: "center", opacity: 30 } } } }
- Image watermark: { files: ["photo.jpg"], watermarkConfig: { byExtension: { ".jpg": { type: "image", content: "logo.png", position: "tile", opacity: 20 } } } }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of file paths to watermark"),
    watermarkConfig: z.object({
      byExtension: z
        .record(z.string(), WatermarkConfigSchema)
        .describe(
          "Watermark configuration keyed by file extension (e.g., '.pdf', '.jpg', '.png')"
        ),
      defaultConfig: WatermarkConfigSchema.optional().describe(
        "Default watermark config for extensions not specified"
      ),
    }),
    reduceResolution: z
      .boolean()
      .optional()
      .default(true)
      .describe("Reduce resolution to 72 DPI for web-safe proofs"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        outputPath: z.string(),
        watermark: z.string(),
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
    { files, watermarkConfig, reduceResolution = true },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const folder = resolveOutputFolder(context, undefined, "proofs")

    const results: Array<{
      original: string
      outputPath: string
      watermark: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()

    const promises = files.map((file) =>
      limit(async () => {
        if (Date.now() - start > BATCH_TIMEOUT_MS) {
          skipped.push(file)
          return
        }

        try {
          const relFile = file
          const exists = await fs.exists(relFile)

          if (!exists) {
            errors.push({ file: relFile, error: "File not found" })
            return
          }

          const ext = path.extname(relFile).toLowerCase()
          const config =
            watermarkConfig.byExtension[ext] || watermarkConfig.defaultConfig

          if (!config) {
            errors.push({
              file: relFile,
              error: `No watermark configuration for ${ext}`,
            })
            return
          }

          const baseName = path.basename(relFile, ext)
          const outputExt = ext === ".pdf" ? ".png" : ext
          // Guardar en carpeta proofs/ con sufijo _proof
          const outputPath = folder
            ? `${folder}/${baseName}_proof${outputExt}`
            : `${baseName}_proof${outputExt}`

          const inputBuffer = (await fs.readFile(relFile)) as Buffer

          const metadata = await sharp(inputBuffer).metadata()
          const width = metadata.width || 800
          const height = metadata.height || 600

          let watermarkOverlay: sharp.OverlayOptions[]
          const opacity = (config.opacity ?? 30) / 100

          if (config.type === "text") {
            const fontSize =
              config.fontSize || Math.max(20, Math.min(width, height) / 10)
            const color = config.color || "#FF0000"

            const svgText = `
              <svg width="${width}" height="${height}">
                <style>
                  .watermark {
                    fill: ${color};
                    font-size: ${fontSize}px;
                    font-family: Arial, sans-serif;
                    font-weight: bold;
                    text-anchor: middle;
                    dominant-baseline: middle;
                  }
                </style>
                ${
                  config.position === "tile"
                    ? `
                  <text x="25%" y="25%" class="watermark" transform="rotate(-45 25% 25%)">${config.content}</text>
                  <text x="75%" y="25%" class="watermark" transform="rotate(-45 75% 25%)">${config.content}</text>
                  <text x="25%" y="75%" class="watermark" transform="rotate(-45 25% 75%)">${config.content}</text>
                  <text x="75%" y="75%" class="watermark" transform="rotate(-45 75% 75%)">${config.content}</text>
                `
                    : `
                  <text x="50%" y="50%" class="watermark">${config.content}</text>
                `
                }
              </svg>
            `

            const textBuffer = Buffer.from(svgText)

            if (config.position === "tile") {
              watermarkOverlay = [
                { input: textBuffer, top: 0, left: 0, blend: "dest-over" },
              ]
            } else if (config.position === "bottom-right") {
              const textWidth = config.content.length * fontSize * 0.6
              const textHeight = fontSize * 1.2
              watermarkOverlay = [
                {
                  input: textBuffer,
                  top: Math.max(0, height - textHeight - 20),
                  left: Math.max(0, width - textWidth - 20),
                  blend: "dest-over",
                },
              ]
            } else {
              watermarkOverlay = [
                { input: textBuffer, top: 0, left: 0, blend: "dest-over" },
              ]
            }
          } else {
            const watermarkRelPath = config.content
            const watermarkExists = await fs.exists(watermarkRelPath)

            if (!watermarkExists) {
              errors.push({
                file: relFile,
                error: `Watermark image not found: ${config.content}`,
              })
              return
            }

            const watermarkBuffer = (await fs.readFile(
              watermarkRelPath
            )) as Buffer
            const wmMeta = await sharp(watermarkBuffer).metadata()
            const wmWidth = wmMeta.width || 200
            const wmHeight = wmMeta.height || 200

            const scale = Math.min(width / wmWidth, height / wmHeight) * 0.3
            const scaledWidth = Math.round(wmWidth * scale)
            const scaledHeight = Math.round(wmHeight * scale)

            let finalWatermarkBuffer: Buffer
            if (config.position === "tile") {
              const tileCount = 4
              const tiles: Buffer[] = []
              for (let i = 0; i < tileCount; i++) {
                const resized = await sharp(watermarkBuffer)
                  .resize(scaledWidth, scaledHeight, { fit: "inside" })
                  .ensureAlpha(opacity)
                  .toBuffer()
                tiles.push(resized)
              }

              const canvasWidth = scaledWidth * 2
              const canvasHeight = scaledHeight * 2
              finalWatermarkBuffer = await sharp({
                create: {
                  width: canvasWidth,
                  height: canvasHeight,
                  channels: 4,
                  background: { r: 0, g: 0, b: 0, alpha: 0 },
                },
              })
                .composite([
                  { input: tiles[0]!, left: 0, top: 0 },
                  { input: tiles[1]!, left: scaledWidth, top: 0 },
                  { input: tiles[2]!, left: 0, top: scaledHeight },
                  { input: tiles[3]!, left: scaledWidth, top: scaledHeight },
                ])
                .toBuffer()
            } else {
              finalWatermarkBuffer = await sharp(watermarkBuffer)
                .resize(scaledWidth, scaledHeight, { fit: "inside" })
                .ensureAlpha(opacity)
                .toBuffer()
            }

            let top = 0
            let left = 0

            if (config.position === "bottom-right") {
              left = Math.max(0, width - scaledWidth - 20)
              top = Math.max(0, height - scaledHeight - 20)
            } else if (config.position === "center") {
              left = Math.round((width - scaledWidth) / 2)
              top = Math.round((height - scaledHeight) / 2)
            }

            watermarkOverlay = [
              { input: finalWatermarkBuffer, top, left, blend: "dest-over" },
            ]
          }

          let pipeline = sharp(inputBuffer).composite(watermarkOverlay)

          if (reduceResolution) {
            pipeline = pipeline.png({ compressionLevel: 0 })
          }

          const outputBuffer = await pipeline.toBuffer()
          await fs.writeFile(outputPath, outputBuffer)

          results.push({
            original: relFile,
            outputPath,
            watermark: config.content,
          })
        } catch (err) {
          errors.push({ file, error: getErrorMessage(err) })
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
