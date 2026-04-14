import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  getProjectContext,
  resolveOutputFolder,
} from "../../../workspace/context"
import {
  emitWorkspaceEventByPrefix,
} from "../../../workspace/events"
import * as path from "path"
import sharp from "sharp"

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
  requireApproval: false,
  description: `Apply watermarks to images for proofing purposes.

This tool applies watermarks to images and saves them as PNG files.

Output:
- Watermarked images are saved to the "proofs/" folder
- Example: "photo.jpg" becomes "proofs/photo.png"

Watermark Types:
- text: Render text as watermark (type: "text", content: "PROOF", position: "center")
- image: Use an image as watermark (type: "image", content: "logo.png", position: "bottom-right")

Position Options:
- center: Place watermark in the center
- bottom-right: Place watermark in bottom-right corner
- tile: Repeat watermark across the entire image

Examples:
- Text watermark: { files: ["photo.jpg"], watermarkConfig: { defaultConfig: { type: "text", content: "PROOF", position: "center", opacity: 30 } } }
- Image watermark: { files: ["photo.jpg"], watermarkConfig: { defaultConfig: { type: "image", content: "logo.png", position: "bottom-right", opacity: 50 } } }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of relative paths to input images in workspace"),
    watermarkConfig: z.object({
      byExtension: z
        .record(z.string(), WatermarkConfigSchema)
        .optional()
        .default({})
        .describe(
          "Watermark config keyed by file extension (e.g., '.jpg', '.png')"
        ),
      defaultConfig: WatermarkConfigSchema.optional().describe(
        "Default watermark config for extensions not specified"
      ),
    }),
    outputFolder: z
      .string()
      .optional()
      .describe("Optional output folder name (default: proofs)"),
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
    { files, watermarkConfig, outputFolder, emitWorkspaceEvent = true },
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
    const fs = getFilesystem(context)
    const folder = resolveOutputFolder(context, outputFolder, "proofs")

    const results: Array<{ original: string; outputPath: string }> = []
    const errors: Array<{ file: string; error: string }> = []

    console.log("[WatermarkTool] Processing", files.length, "files")
    console.log("[WatermarkTool] WatermarkConfig:", JSON.stringify(watermarkConfig))
    console.log("[WatermarkTool] Using filesystem")

    try {
      for (const filePath of files) {
        try {
          console.log("[WatermarkTool] Processing file:", filePath)
          const ext = path.extname(filePath).toLowerCase()
          const config =
            watermarkConfig.byExtension?.[ext] || watermarkConfig.defaultConfig
          console.log("[WatermarkTool] Config for", ext, ":", config)

          if (!config) {
            errors.push({
              file: filePath,
              error: `No watermark configuration for ${ext}`,
            })
            continue
          }

          const exists = await fs.exists(filePath)
          if (!exists) {
            errors.push({ file: filePath, error: "File not found in workspace" })
            continue
          }

          const inputBuffer = (await fs.readFile(filePath)) as Buffer
          const baseName = path.basename(filePath, path.extname(filePath))
          const outputPath = folder
            ? `${folder}/${baseName}_proof.png`
            : `${baseName}_proof.png`

          await applyWatermark(inputBuffer, outputPath, config, fs)
          results.push({ original: filePath, outputPath })
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          errors.push({ file: filePath, error: message })
        }
      }
    } catch (err) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: [{ file: "batch", error: err instanceof Error ? err.message : String(err) }],
      }
    }

    if (emitWorkspaceEvent && results.length > 0) {
      const outputPaths = results.map((r) => r.outputPath)
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: outputPaths,
          folders: outputPaths.map(p => path.dirname(p)).filter(Boolean),
          source: "watermark-proofer",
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

async function applyWatermark(
  inputBuffer: Buffer,
  outputPath: string,
  config: {
    type: "text" | "image"
    content: string
    position: "center" | "bottom-right" | "tile"
    opacity?: number
    fontSize?: number
    color?: string
  },
  fs: {
    readFile: (path: string) => Promise<Buffer | string>
    exists: (path: string) => Promise<boolean>
    writeFile: (path: string, data: Buffer) => Promise<void>
  }
): Promise<void> {
  console.log("[Watermark] Starting applyWatermark")
  console.log("[Watermark] Input buffer length:", inputBuffer?.length)
  console.log("[Watermark] Output path:", outputPath)
  console.log("[Watermark] Config:", JSON.stringify(config))

  const metadata = await sharp(inputBuffer).metadata()
  const width = metadata.width || 800
  const height = metadata.height || 600
  const opacity = (config.opacity ?? 30) / 100

  console.log("[Watermark] Image metadata:", { width, height })

  if (config.type === "text") {
    const fontSize = config.fontSize || Math.max(20, Math.min(width, height) / 10)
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
    let watermarkOverlay: { input: Buffer; top?: number; left?: number; blend: "over" }

    if (config.position === "tile") {
      watermarkOverlay = { input: textBuffer, top: 0, left: 0, blend: "over" }
    } else if (config.position === "bottom-right") {
      const textWidth = config.content.length * fontSize * 0.6
      const textHeight = fontSize * 1.2
      watermarkOverlay = {
        input: textBuffer,
        top: Math.max(0, height - textHeight - 20),
        left: Math.max(0, width - textWidth - 20),
        blend: "over",
      }
    } else {
      watermarkOverlay = { input: textBuffer, top: 0, left: 0, blend: "over" }
    }

    const outputBuffer = await sharp(inputBuffer)
      .composite([watermarkOverlay])
      .png()
      .toBuffer()

    await fs.writeFile(outputPath, outputBuffer)
  } else {
    console.log("[Watermark] Processing IMAGE watermark")
    const wmExists = await fs.exists(config.content)
    console.log("[Watermark] Watermark exists:", wmExists)
    if (!wmExists) {
      throw new Error(`Watermark image not found: ${config.content}`)
    }
    const watermarkBuffer = (await fs.readFile(config.content)) as Buffer
    console.log("[Watermark] Watermark buffer length:", watermarkBuffer?.length)

    const wmMeta = await sharp(watermarkBuffer).metadata()
    const wmWidth = wmMeta.width || 200
    const wmHeight = wmMeta.height || 200
    console.log("[Watermark] Watermark metadata:", { wmWidth, wmHeight })

    const scale = Math.min(width / wmWidth, height / wmHeight) * 0.3
    const scaledWidth = Math.round(wmWidth * scale)
    const scaledHeight = Math.round(wmHeight * scale)
    console.log("[Watermark] Scaled watermark:", { scaledWidth, scaledHeight })

    let finalWatermarkBuffer: Buffer
    if (config.position === "tile") {
      const tiles: Buffer[] = []
      for (let i = 0; i < 4; i++) {
        const resized = await sharp(watermarkBuffer as Buffer)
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
      finalWatermarkBuffer = await sharp(watermarkBuffer as Buffer)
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

    console.log("[Watermark] Composite position:", { top, left })

    const outputBuffer = await sharp(inputBuffer)
      .composite([{ input: finalWatermarkBuffer, top, left, blend: "over" }])
      .png()
      .toBuffer()

    console.log("[Watermark] Output buffer length:", outputBuffer?.length)

    console.log("[Watermark] Writing to filesystem:", outputPath)
    await fs.writeFile(outputPath, outputBuffer)
    console.log("[Watermark] Write complete")
  }
}