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

const MODELS = ["small", "medium", "large"] as const

export const backgroundRemoverTool = createTool({
  id: "background-remover",
  description: `Remove the background from an image using AI.

This tool automatically converts the image to PNG to preserve transparency.

Models:
- small: Fastest, ~40MB (good for previews)
- medium: Best balance (default, ~80MB)
- large: Highest quality, slower

Examples:
- Remove background: { inputPath: "photo.jpg" }
- With custom output: { inputPath: "photo.jpg", outputPath: "no-bg/result.png" }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input image within the workspace"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path. If not provided, saves to output/ folder with _nobg suffix"
      ),
    model: z
      .enum(MODELS)
      .optional()
      .default("medium")
      .describe("Model size: small (fast), medium (default), large (quality)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputPath, model = "medium" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[background-remover] Starting:", {
      inputPath,
      outputPath,
      model,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[background-remover] File not found:", relInput)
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
      destPath = relOutput.endsWith(".png") ? relOutput : `${relOutput}.png`
    } else {
      const baseName = path.basename(relInput, path.extname(relInput))
      destPath = `output/${baseName}_nobg.png`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const { removeBackground } =
        await import("@imgly/background-removal-node")

      const blob = await removeBackground(srcPath, {
        model: model as "small" | "medium" | "large",
      })

      const arrayBuffer = await blob.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)

      const processedBuffer = await sharp(buffer).png().toBuffer()

      const localDestPath = path.join(tempDir, path.basename(destPath))
      await sharp(processedBuffer).toFile(localDestPath)

      await uploadToS3(filesystem, localDestPath, destPath)

      console.log(
        "[background-remover] Background removed successfully:",
        destPath
      )
      return {
        success: true,
        inputPath: relInput,
        outputPath: destPath,
        message: `Background removed: ${path.basename(relInput)} -> ${path.basename(destPath)}`,
      }
    } catch (err: any) {
      console.log("[background-remover] Error:", err.message)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Error removing background: ${err.message}`,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
