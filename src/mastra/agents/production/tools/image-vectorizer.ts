import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { sanitizePath } from "../../../workspace"
import {
  getFilesystem,
  createTempWorkspace,
  ensureLocalFile,
  uploadToS3,
  cleanupTempWorkspace,
} from "../../../workspace/context"

const MODES = ["default", "graphic"] as const

export const imageVectorizerTool = createTool({
  id: "image-vectorizer",
  description: `Convert a raster image (JPG/PNG) to SVG vector format.

Modes:
- default: Best for photos and complex images
- graphic: Best for logos, icons, and clipart

Examples:
- Convert to SVG: { inputPath: "photo.jpg" }
- For logo/clipart: { inputPath: "logo.png", mode: "graphic" }
- Custom output: { inputPath: "photo.jpg", outputPath: "vector/logo.svg" }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input image within the workspace"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path. If not provided, saves to output/ folder with _vectorized suffix"
      ),
    mode: z
      .enum(MODES)
      .optional()
      .default("default")
      .describe("Mode: default (photos), graphic (logos/clipart)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputPath, mode = "default" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[image-vectorizer] Starting vectorization:", {
      inputPath,
      mode,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[image-vectorizer] File not found:", relInput)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    const inputExt = path.extname(relInput).toLowerCase()
    if (![".jpg", ".jpeg", ".png", ".bmp", ".gif"].includes(inputExt)) {
      console.log("[image-vectorizer] Unsupported format:", inputExt)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Unsupported input format: ${inputExt}`,
      }
    }

    let destPath: string

    if (outputPath) {
      const relOutput = sanitizePath(outputPath)
      if (!path.extname(relOutput).toLowerCase()) {
        destPath = `${relOutput}.svg`
      } else if (path.extname(relOutput).toLowerCase() !== ".svg") {
        destPath = relOutput.replace(/\.[^.]+$/, ".svg")
      } else {
        destPath = relOutput
      }
    } else {
      const baseName = path.basename(relInput, path.extname(relInput))
      destPath = `output/${baseName}_vectorized.svg`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const { vectorize } = await import("@neplex/vectorizer")

      const imageBuffer = require("fs").readFileSync(srcPath)

      const svgContent = await vectorize(imageBuffer)

      const localDestPath = path.join(tempDir, path.basename(destPath))
      require("fs").writeFileSync(localDestPath, svgContent, "utf-8")

      await uploadToS3(filesystem, localDestPath, destPath)

      console.log("[image-vectorizer] Vectorization successful:", destPath)
      return {
        success: true,
        inputPath: relInput,
        outputPath: destPath,
        message: `Vectorized: ${path.basename(relInput)} -> ${path.basename(destPath)}`,
      }
    } catch (err: any) {
      console.log("[image-vectorizer] Error:", err.message)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Error vectorizing: ${err.message}`,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
