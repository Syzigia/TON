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

Output:
- Images are saved to the "nobg/" folder with _nobg suffix
- Example: "copilot.jpg" becomes "nobg/copilot_nobg.png"

Models:
- small: Fastest, ~40MB (good for previews)
- medium: Best balance (default, ~80MB)
- large: Highest quality, slower

Examples:
- Remove background: { files: ["photo.jpg"] }
- Remove from multiple: { files: ["photo1.jpg", "photo2.png"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    model: z
      .enum(MODELS)
      .optional()
      .default("medium")
      .describe("Model size: small (fast), medium (default), large (quality)"),
  }),
  execute: async (
    { files, model = "medium" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    const results: Array<{
      original: string
      outputPath: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []

    for (const file of files) {
      const relInput = sanitizePath(file)

      const exists = await filesystem.exists(relInput)
      if (!exists) {
        errors.push({ file: relInput, error: "File not found" })
        continue
      }

      const baseName = path.basename(relInput, path.extname(relInput))
      // Guardar en carpeta nobg/ con sufijo _nobg
      const destPath = `nobg/${baseName}_nobg.png`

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

        results.push({
          original: relInput,
          outputPath: destPath,
        })
      } catch (err: any) {
        errors.push({ file: relInput, error: err.message })
      } finally {
        cleanupTempWorkspace(tempDir)
      }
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
