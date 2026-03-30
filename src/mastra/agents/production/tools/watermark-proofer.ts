import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import sharp from "sharp"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { sanitizePath } from "../../../workspace"
import {
  getFilesystem,
  createTempWorkspace,
  ensureLocalFile,
  uploadToS3,
  cleanupTempWorkspace,
} from "../../../workspace/context"

const WatermarkPosition = {
  CENTER: "center",
  BOTTOM_RIGHT: "bottom-right",
  TILE: "tile",
} as const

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

Configure different watermarks for different file types. Supports text and image watermarks with configurable position, opacity, and other options.

Examples:
- Text watermark on PDFs: { files: ["doc.pdf"], watermarkConfig: { byExtension: { ".pdf": { type: "text", content: "PROOF", position: "center", opacity: 30 } } } }
- Image watermark on images: { files: ["photo.jpg"], watermarkConfig: { byExtension: { ".jpg": { type: "image", content: "logo.png", position: "tile", opacity: 20 } } } }
- Mixed: { files: ["doc.pdf", "photo.jpg"], watermarkConfig: { byExtension: { ".pdf": { type: "text", content: "DRAFT", position: "center" }, ".jpg": { type: "text", content: "SAMPLE", position: "bottom-right", opacity: 50 } } } }`,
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
    outputFolder: z
      .string()
      .optional()
      .default("output/proofs")
      .describe("Output folder for watermarked files"),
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
  }),
  execute: async (
    {
      files,
      watermarkConfig,
      reduceResolution = true,
      outputFolder = "output/proofs",
    },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[watermark-proofer] Starting:", { files, outputFolder })

    const results: Array<{
      original: string
      outputPath: string
      watermark: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []

    for (const file of files) {
      const relFile = sanitizePath(file)
      const exists = await filesystem.exists(relFile)

      if (!exists) {
        errors.push({ file: relFile, error: "File not found" })
        continue
      }

      const ext = path.extname(relFile).toLowerCase()
      const config =
        watermarkConfig.byExtension[ext] || watermarkConfig.defaultConfig

      if (!config) {
        errors.push({
          file: relFile,
          error: `No watermark configuration for ${ext}`,
        })
        continue
      }

      const tempDir = createTempWorkspace()

      try {
        const { localPath: srcPath } = await ensureLocalFile(
          filesystem,
          relFile,
          tempDir
        )
        const baseName = path.basename(relFile, ext)
        const outputExt = ext === ".pdf" ? ".png" : ext
        const outputPath = `${outputFolder}/${baseName}_proof${outputExt}`
        const localDestPath = path.join(tempDir, path.basename(outputPath))

        const metadata = await sharp(srcPath).metadata()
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
          const watermarkRelPath = sanitizePath(config.content)
          const watermarkExists = await filesystem.exists(watermarkRelPath)

          if (!watermarkExists) {
            errors.push({
              file: relFile,
              error: `Watermark image not found: ${config.content}`,
            })
            continue
          }

          const watermarkTempDir = createTempWorkspace()
          try {
            const { localPath: watermarkSrcPath } = await ensureLocalFile(
              filesystem,
              watermarkRelPath,
              watermarkTempDir
            )

            const wmMeta = await sharp(watermarkSrcPath).metadata()
            const wmWidth = wmMeta.width || 200
            const wmHeight = wmMeta.height || 200

            const scale = Math.min(width / wmWidth, height / wmHeight) * 0.3
            const scaledWidth = Math.round(wmWidth * scale)
            const scaledHeight = Math.round(wmHeight * scale)

            let watermarkBuffer: Buffer
            if (config.position === "tile") {
              const tileCount = 4
              const tiles: Buffer[] = []
              for (let i = 0; i < tileCount; i++) {
                const resized = await sharp(watermarkSrcPath)
                  .resize(scaledWidth, scaledHeight, { fit: "inside" })
                  .ensureAlpha(opacity)
                  .toBuffer()
                tiles.push(resized)
              }

              const canvasWidth = scaledWidth * 2
              const canvasHeight = scaledHeight * 2
              watermarkBuffer = await sharp({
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
              watermarkBuffer = await sharp(watermarkSrcPath)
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
              { input: watermarkBuffer, top, left, blend: "dest-over" },
            ]
          } finally {
            cleanupTempWorkspace(watermarkTempDir)
          }
        }

        let pipeline = sharp(srcPath).composite(watermarkOverlay)

        if (reduceResolution) {
          pipeline = pipeline.png({ compressionLevel: 0 })
        }

        await pipeline.toFile(localDestPath)

        await uploadToS3(filesystem, localDestPath, outputPath)

        results.push({
          original: relFile,
          outputPath,
          watermark: config.content,
        })
      } catch (err: any) {
        errors.push({ file: relFile, error: err.message })
      } finally {
        cleanupTempWorkspace(tempDir)
      }
    }

    console.log("[watermark-proofer] Complete:", {
      processed: results.length,
      failed: errors.length,
    })

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      results,
      errors,
    }
  },
})
