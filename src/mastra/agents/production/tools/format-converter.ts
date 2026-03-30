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

const OUTPUT_FORMATS = ["jpg", "jpeg", "png", "webp", "tiff"] as const

function getOutputExtension(format: string): string {
  return format.toLowerCase() === "jpg" ? ".jpeg" : `.${format.toLowerCase()}`
}

export const formatConverterTool = createTool({
  id: "format-converter",
  description: `Convert an image to a different format.

Supported input formats: jpg, jpeg, png, webp, tiff, psd, raw, arw, cr2, nef, dng, svg
Supported output formats: jpg, png, webp, tiff

For SVG output, use the image-vectorizer tool instead.

Examples:
- Convert to WebP: { inputPath: "photo.jpg", outputFormat: "webp" }
- Convert to PNG: { inputPath: "photo.jpg", outputFormat: "png", quality: 90 }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input image within the workspace"),
    outputFormat: z.enum(OUTPUT_FORMATS).describe("Desired output format"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path (relative to workspace). If not provided, saves to output/ folder"
      ),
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
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputFormat, outputPath, quality = 80 },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[format-converter] Starting conversion:", {
      inputPath,
      outputFormat,
      quality,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[format-converter] File not found:", relInput)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    let destPath: string

    if (outputPath) {
      const relOutput = sanitizePath(outputPath)
      destPath = relOutput.includes(".")
        ? relOutput
        : `${relOutput}${getOutputExtension(outputFormat)}`
    } else {
      const baseName = path.basename(relInput, path.extname(relInput))
      destPath = `output/${baseName}${getOutputExtension(outputFormat)}`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const localDestPath = path.join(tempDir, path.basename(destPath))

      const pipeline = sharp(srcPath)

      const outputExt = path.extname(destPath).toLowerCase()

      switch (outputExt) {
        case ".jpg":
        case ".jpeg":
          await pipeline.jpeg({ quality }).toFile(localDestPath)
          break
        case ".png":
          await pipeline
            .png({ quality: Math.round(quality / 10) })
            .toFile(localDestPath)
          break
        case ".webp":
          await pipeline.webp({ quality }).toFile(localDestPath)
          break
        case ".tiff":
          await pipeline.tiff({ quality }).toFile(localDestPath)
          break
        default:
          return {
            success: false,
            inputPath: relInput,
            outputPath: "",
            message: `Unsupported output format: ${outputFormat}`,
          }
      }

      await uploadToS3(filesystem, localDestPath, destPath)

      console.log("[format-converter] Conversion successful:", destPath)
      return {
        success: true,
        inputPath: relInput,
        outputPath: destPath,
        message: `Converted: ${path.basename(relInput)} -> ${path.basename(destPath)}`,
      }
    } catch (err: any) {
      console.log("[format-converter] Error:", err.message)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Error converting: ${err.message}`,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
