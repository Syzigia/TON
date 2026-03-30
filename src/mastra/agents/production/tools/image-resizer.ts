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

export const imageResizerTool = createTool({
  id: "image-resizer",
  description: `Resize an image to specified dimensions.

You can specify:
- Width and height (exact dimensions)
- Max dimension (fit within while preserving aspect ratio)
- Stretch (force exact dimensions, ignoring aspect ratio)

Examples:
- Resize by width: { inputPath: "photo.jpg", width: 800 }
- Resize by height: { inputPath: "photo.jpg", height: 600 }
- Max dimension: { inputPath: "photo.jpg", maxDimension: 1920 }
- Exact dimensions: { inputPath: "photo.jpg", width: 800, height: 600, stretch: true }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input image within the workspace"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path. If not provided, saves to output/ folder with _resized suffix"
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
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputPath, width, height, maxDimension, stretch = false },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[image-resizer] Starting resize:", {
      inputPath,
      width,
      height,
      maxDimension,
      stretch,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[image-resizer] File not found:", relInput)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    if (!width && !height && !maxDimension) {
      console.log("[image-resizer] No dimensions specified")
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: "Please specify width, height, or maxDimension",
      }
    }

    let destPath: string

    if (outputPath) {
      const relOutput = sanitizePath(outputPath)
      destPath = relOutput
    } else {
      const baseName = path.basename(relInput, path.extname(relInput))
      const ext = path.extname(relInput)
      destPath = `output/${baseName}_resized${ext}`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const localDestPath = path.join(tempDir, path.basename(destPath))

      let pipeline = sharp(srcPath)

      let finalWidth = width
      let finalHeight = height

      if (maxDimension) {
        const metadata = await sharp(srcPath).metadata()
        const currentMax = Math.max(metadata.width || 0, metadata.height || 0)

        if (currentMax > maxDimension) {
          const scale = maxDimension / currentMax
          finalWidth = Math.round((metadata.width || 0) * scale)
          finalHeight = Math.round((metadata.height || 0) * scale)
        } else {
          finalWidth = metadata.width
          finalHeight = metadata.height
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

      const ext = path.extname(destPath).toLowerCase()
      switch (ext) {
        case ".jpg":
        case ".jpeg":
          await pipeline.jpeg({ quality: 90 }).toFile(localDestPath)
          break
        case ".png":
          await pipeline.png().toFile(localDestPath)
          break
        case ".webp":
          await pipeline.webp({ quality: 90 }).toFile(localDestPath)
          break
        case ".tiff":
          await pipeline.tiff({ quality: 90 }).toFile(localDestPath)
          break
        default:
          await pipeline.toFile(localDestPath)
      }

      await uploadToS3(filesystem, localDestPath, destPath)

      console.log("[image-resizer] Resize successful:", destPath)
      return {
        success: true,
        inputPath: relInput,
        outputPath: destPath,
        message: `Resized: ${path.basename(relInput)} -> ${path.basename(destPath)} (${finalWidth}x${finalHeight})`,
      }
    } catch (err: any) {
      console.log("[image-resizer] Error:", err.message)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Error resizing: ${err.message}`,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
