import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import type { ToolExecutionContext } from "@mastra/core/tools"
import pLimit from "p-limit"
import { sanitizePath } from "../../../workspace"
import { getFilesystem } from "../../../workspace/context"

const CONCURRENCY = 5
const BATCH_TIMEOUT_MS = 240_000
const MODES = ["default", "graphic"] as const

export const imageVectorizerTool = createTool({
  id: "image-vectorizer",
  description: `Convert a raster image (JPG/PNG) to SVG vector format.

Output:
- Vectorized images are saved to the "vector/" folder
- Example: "copilot.jpg" becomes "vector/copilot.svg"

Modes:
- default: Best for photos and complex images
- graphic: Best for logos, icons, and clipart

Examples:
- Convert to SVG: { files: ["photo.jpg"] }
- For logo/clipart: { files: ["logo.png"], mode: "graphic" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths to the input images within the workspace"
      ),
    mode: z
      .enum(MODES)
      .optional()
      .default("default")
      .describe("Mode: default (photos), graphic (logos/clipart)"),
  }),
  execute: async (
    { files, mode = "default" },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)

    const results: Array<{
      original: string
      outputPath: string
      mode: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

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

          const inputExt = path.extname(relInput).toLowerCase()
          if (![".jpg", ".jpeg", ".png", ".bmp", ".gif"].includes(inputExt)) {
            errors.push({
              file: relInput,
              error: `Unsupported input format: ${inputExt}`,
            })
            return
          }

          const baseName = path.basename(relInput, inputExt)
          // Guardar en carpeta vector/
          const outputPath = `vector/${baseName}.svg`

          const inputBuffer = (await fs.readFile(relInput)) as Buffer
          const { vectorize } = await import("@neplex/vectorizer")
          const svgContent = await vectorize(inputBuffer)

          await fs.writeFile(outputPath, Buffer.from(svgContent, "utf-8"))

          results.push({
            original: relInput,
            outputPath,
            mode,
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
