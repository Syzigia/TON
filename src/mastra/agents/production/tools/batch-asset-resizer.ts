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

const SOCIAL_PRESETS: Record<
  string,
  Array<{ name: string; width: number; height: number }>
> = {
  instagram_post: [
    { name: "instagram_post_square", width: 1080, height: 1080 },
    { name: "instagram_post_portrait", width: 1080, height: 1350 },
  ],
  instagram_story: [{ name: "instagram_story", width: 1080, height: 1920 }],
  instagram_all: [
    { name: "instagram_post_square", width: 1080, height: 1080 },
    { name: "instagram_post_portrait", width: 1080, height: 1350 },
    { name: "instagram_story", width: 1080, height: 1920 },
  ],
  twitter_post: [
    { name: "twitter_post", width: 1200, height: 675 },
    { name: "twitter_header", width: 1500, height: 500 },
  ],
  linkedin_post: [
    { name: "linkedin_post", width: 1200, height: 627 },
    { name: "linkedin_banner", width: 1584, height: 396 },
  ],
  facebook_post: [
    { name: "facebook_post", width: 1200, height: 630 },
    { name: "facebook_cover", width: 820, height: 312 },
  ],
  youtube_thumbnail: [{ name: "youtube_thumbnail", width: 1280, height: 720 }],
  youtube_all: [
    { name: "youtube_thumbnail", width: 1280, height: 720 },
    { name: "youtube_banner", width: 2560, height: 1440 },
  ],
}

const LOGO_PRESETS = [
  { name: "favicon", width: 32, height: 32 },
  { name: "favicon_16", width: 16, height: 16 },
  { name: "favicon_32", width: 32, height: 32 },
  { name: "favicon_apple", width: 180, height: 180 },
  { name: "logo_small", width: 150, height: 150 },
  { name: "logo_medium", width: 300, height: 300 },
  { name: "logo_large", width: 600, height: 600 },
  { name: "logo_xlarge", width: 1200, height: 1200 },
]

const WEB_PRESETS = [
  { name: "hero_small", width: 800, height: 400 },
  { name: "hero_medium", width: 1200, height: 600 },
  { name: "hero_large", width: 1920, height: 960 },
  { name: "banner_468x60", width: 468, height: 60 },
  { name: "banner_728x90", width: 728, height: 90 },
  { name: "banner_970x250", width: 970, height: 250 },
]

function resolvePresets(
  presetNames: string[]
): Array<{ name: string; width: number; height: number }> {
  const sizes: Array<{ name: string; width: number; height: number }> = []

  for (const preset of presetNames) {
    if (preset === "logo") {
      sizes.push(...LOGO_PRESETS)
    } else if (preset === "web") {
      sizes.push(...WEB_PRESETS)
    } else if (SOCIAL_PRESETS[preset]) {
      sizes.push(...SOCIAL_PRESETS[preset])
    }
  }

  return sizes
}

export const batchAssetResizerTool = createTool({
  id: "batch-asset-resizer",
  description: `Resize images to multiple preset sizes or custom dimensions.

Output:
- Resized images are saved to the "variants/" folder
- Each variant is named: {original}_{preset_name}.{ext}
- Example: "logo.png" with "logo_small" preset becomes "variants/logo_logo_small.png"

Presets:
- social: Common social media sizes (instagram, twitter, linkedin, facebook, youtube)
- logo: Logo sizes (favicon, small, medium, large, xlarge)
- web: Common web banner sizes
- Or provide custom dimensions

Examples:
- Resize to social media: { files: ["logo.png"], presets: ["social"] }
- Multiple presets: { files: ["photo.jpg"], presets: ["social", "web"] }
- Custom sizes: { files: ["image.jpg"], customSizes: [{ name: "custom", width: 500, height: 500 }] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of input file paths to resize"),
    presets: z
      .array(z.string())
      .optional()
      .describe("Preset groups to apply: social, logo, web"),
    customSizes: z
      .array(
        z.object({
          name: z.string(),
          width: z.number().positive(),
          height: z.number().positive(),
        })
      )
      .optional()
      .describe("Custom size configurations"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        variants: z.array(
          z.object({
            name: z.string(),
            outputPath: z.string(),
            width: z.number(),
            height: z.number(),
          })
        ),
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
    { files, presets = [], customSizes = [] },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const folder = resolveOutputFolder(context, undefined, "variants")
    const sizes = [...resolvePresets(presets), ...customSizes]

    if (sizes.length === 0) {
      return {
        success: false,
        processed: 0,
        failed: 0,
        results: [],
        errors: [{ file: "", error: "No presets or custom sizes provided" }],
        skipped: 0,
        remaining: [],
      }
    }

    const results: Array<{
      original: string
      variants: Array<{
        name: string
        outputPath: string
        width: number
        height: number
      }>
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
          const baseName = path.basename(relFile, ext)
          const inputBuffer = (await fs.readFile(relFile)) as Buffer

          const fileResults: Array<{
            name: string
            outputPath: string
            width: number
            height: number
          }> = []

          for (const size of sizes) {
            try {
              // Guardar en carpeta variants/
              const outputName = `${baseName}_${size.name}${ext}`
              const outputPath = folder
                ? `${folder}/${outputName}`
                : outputName

              const outputBuffer = await sharp(inputBuffer)
                .resize(size.width, size.height, {
                  fit: "inside",
                  withoutEnlargement: false,
                })
                .toBuffer()

              await fs.writeFile(outputPath, outputBuffer)

              fileResults.push({
                name: size.name,
                outputPath,
                width: size.width,
                height: size.height,
              })
            } catch (err) {
              errors.push({
                file: relFile,
                error: `Failed to create ${size.name}: ${getErrorMessage(err)}`,
              })
            }
          }

          if (fileResults.length > 0) {
            results.push({ original: relFile, variants: fileResults })
          }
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
