import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import sharp from "sharp"
import type { ToolExecutionContext } from "@mastra/core/tools"
import pLimit from "p-limit"
import { sanitizePath } from "../../../workspace"
import { getFilesystem, getProjectContext } from "../../../workspace/context"
import { emitWorkspaceEventByPrefix } from "../../../workspace/events"

const CONCURRENCY = 5
const BATCH_TIMEOUT_MS = 240_000

export const convertToWebpTool = createTool({
  id: "convert-to-webp",
  description: `Converts a list of images to WebP, generating COPIES. Originals are NEVER modified or deleted.

Output:
- Converted images are saved to the "webp/" folder
- Example: "copilot.jpg" becomes "webp/copilot.webp"

First use list_files to get exact paths, then pass all the files you want to convert in a single call.
Examples:
- One image:    { files: ["photo.jpg"] }
- Multiple:     { files: ["img/banner.png", "img/hero.jpg", "logo.png"] }
- With quality: { files: ["photo.jpg"], quality: 90 }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Array of relative paths within the workspace for files to convert"
      ),
    quality: z
      .number()
      .min(1)
      .max(100)
      .optional()
      .default(85)
      .describe("WebP quality from 1 to 100 (default: 85)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    converted: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        webp: z.string(),
        sizeOriginal: z.number(),
        sizeWebp: z.number(),
        reduction: z.string(),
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
  execute: async ({ files, quality }, context: ToolExecutionContext) => {
    const fs = getFilesystem(context)
    const projectContext = getProjectContext(context)
    const results: Array<{
      original: string
      webp: string
      sizeOriginal: number
      sizeWebp: number
      reduction: string
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()

    const promises = files.map((rawFile) =>
      limit(async () => {
        if (Date.now() - start > BATCH_TIMEOUT_MS) {
          skipped.push(rawFile)
          return
        }

        try {
          const relFile = sanitizePath(rawFile)

          const exists = await fs.exists(relFile)
          if (!exists) {
            errors.push({ file: relFile, error: "File not found in workspace" })
            return
          }

          const ext = path.extname(relFile).toLowerCase()
          if (ext === ".webp") {
            errors.push({
              file: relFile,
              error: "File is already .webp, skipped to avoid overwriting",
            })
            return
          }

          const baseName = path.basename(relFile, ext)
          // Guardar en carpeta webp/
          const webpRel = `webp/${baseName}.webp`

          const originalContent = (await fs.readFile(relFile)) as Buffer
          const webpBuffer = await sharp(originalContent)
            .webp({ quality })
            .toBuffer()

          await fs.writeFile(webpRel, webpBuffer)

          const sizeOriginal = originalContent.length
          const sizeWebp = webpBuffer.length
          const reduction = (
            ((sizeOriginal - sizeWebp) / sizeOriginal) *
            100
          ).toFixed(1)

          results.push({
            original: relFile,
            webp: webpRel,
            sizeOriginal,
            sizeWebp,
            reduction: `${reduction}%`,
          })
        } catch (err: unknown) {
          errors.push({
            file: rawFile,
            error: err instanceof Error ? err.message : String(err),
          })
        }
      })
    )

    await Promise.all(promises)

    if (results.length > 0 && projectContext?.s3Prefix) {
      const outputPaths = results.map((item) => item.webp)
      await emitWorkspaceEventByPrefix({
        s3Prefix: projectContext.s3Prefix,
        eventType: "files_added",
        payload: {
          source: "convert-to-webp",
          paths: outputPaths,
          folders: ["webp"],
        },
      }).catch(() => undefined)
    }

    return {
      success: results.length > 0,
      converted: results.length,
      failed: errors.length,
      results,
      errors,
      skipped: skipped.length,
      remaining: skipped,
    }
  },
})
