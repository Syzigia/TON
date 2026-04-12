import path from "node:path"

import { createTool } from "@mastra/core/tools"
import type { ToolExecutionContext } from "@mastra/core/tools"
import sharp from "sharp"
import { z } from "zod"

import { getFilesystem } from "../../../workspace/context"
import {
  colorDistance,
  findNearestPantone,
  formatCmyk,
  formatRgb,
  hexToRgb,
  normalizeHexColor,
  parseColor,
  rgbToCmyk,
  rgbToHex,
  type RgbColor,
} from "./color-utils"

const supportedRasterExtensions = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".tif",
  ".tiff",
  ".avif",
  ".gif",
])

const paletteColorSchema = z.object({
  hex: z.string(),
  rgb: z.object({
    r: z.number(),
    g: z.number(),
    b: z.number(),
    value: z.string(),
  }),
  cmyk: z
    .object({
      c: z.number(),
      m: z.number(),
      y: z.number(),
      k: z.number(),
      value: z.string(),
    })
    .optional(),
  pantone: z
    .object({
      code: z.string(),
      name: z.string(),
      hex: z.string(),
      distance: z.number(),
      approximation: z.boolean(),
    })
    .optional(),
  population: z.number().optional(),
  source: z.string(),
})

type Bucket = {
  count: number
  r: number
  g: number
  b: number
}

function normalizeWorkspacePath(file: string) {
  const normalized = file.trim().replace(/\\/g, "/").replace(/^\/+/, "")
  const withoutDotPrefix = normalized.replace(/^\.\/+/, "")
  const segments = withoutDotPrefix.split("/")

  if (
    !withoutDotPrefix ||
    withoutDotPrefix.includes("\0") ||
    segments.some(
      (segment) => segment.length === 0 || segment === "." || segment === ".."
    )
  ) {
    throw new Error(`Invalid file path: ${file}`)
  }

  return segments.join("/")
}

function buildPaletteColor(
  rgb: RgbColor,
  source: string,
  population?: number,
  includeConversions = true
) {
  return {
    hex: rgbToHex(rgb),
    rgb: {
      ...rgb,
      value: formatRgb(rgb),
    },
    ...(includeConversions
      ? (() => {
          const cmyk = rgbToCmyk(rgb)
          const nearestPantone = findNearestPantone(rgb)

          return {
            cmyk: {
              ...cmyk,
              value: formatCmyk(cmyk),
            },
            pantone: {
              code: nearestPantone.code,
              name: nearestPantone.name,
              hex: nearestPantone.hex,
              distance: nearestPantone.distance,
              approximation: true,
            },
          }
        })()
      : {}),
    ...(typeof population === "number" ? { population } : {}),
    source,
  }
}

function extractSvgPalette(svg: string, maxColors: number) {
  const counts = new Map<string, number>()
  const add = (hex: string) => {
    const normalized = normalizeHexColor(hex)
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
  }

  for (const match of svg.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    add(match[0])
  }

  for (const match of svg.matchAll(/rgba?\(([^)]+)\)/gi)) {
    try {
      add(rgbToHex(parseColor(match[0], "rgb").rgb))
    } catch {
      // Ignore unsupported CSS color functions while keeping SVG extraction resilient.
    }
  }

  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1])
    .slice(0, maxColors)
    .map(([hex, count]) => ({
      rgb: hexToRgb(hex),
      count,
    }))
}

async function extractRasterPalette(buffer: Buffer, maxColors: number) {
  const { data, info } = await sharp(buffer, { failOn: "none" })
    .rotate()
    .resize({
      width: 240,
      height: 240,
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const buckets = new Map<string, Bucket>()
  let visiblePixels = 0

  for (let index = 0; index < data.length; index += info.channels) {
    const alpha = data[index + 3]
    if (alpha < 32) continue

    visiblePixels += 1
    const r = data[index]
    const g = data[index + 1]
    const b = data[index + 2]
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`
    const existing = buckets.get(key)
    if (existing) {
      existing.count += 1
      existing.r += r
      existing.g += g
      existing.b += b
    } else {
      buckets.set(key, { count: 1, r, g, b })
    }
  }

  const candidates = Array.from(buckets.values())
    .map((bucket) => ({
      rgb: {
        r: Math.round(bucket.r / bucket.count),
        g: Math.round(bucket.g / bucket.count),
        b: Math.round(bucket.b / bucket.count),
      },
      count: bucket.count,
    }))
    .sort((left, right) => right.count - left.count)

  const selected: Array<{ rgb: RgbColor; count: number }> = []
  for (const candidate of candidates) {
    if (
      selected.every(
        (existing) => colorDistance(existing.rgb, candidate.rgb) >= 24
      )
    ) {
      selected.push(candidate)
    }

    if (selected.length >= maxColors) break
  }

  return {
    colors: selected,
    visiblePixels,
  }
}

export const extractColorPaletteTool = createTool({
  id: "extract-color-palette",
  description: `Extract a dominant color palette from an image file.

Use this tool when the user asks to:
- Extract colors from SVG, JPG, PNG, WebP, TIFF, AVIF, or GIF files
- Build a palette from an uploaded logo or image
- Prepare extracted colors with HEX, RGB, CMYK, and nearest Pantone-style approximations

SVG files are parsed from color declarations. Raster files are sampled with sharp and quantized into dominant color buckets.`,
  inputSchema: z.object({
    file: z
      .string()
      .describe("Relative path to the image file inside the workspace"),
    maxColors: z
      .number()
      .int()
      .min(1)
      .max(16)
      .optional()
      .default(8)
      .describe("Maximum number of colors to return"),
    includeConversions: z
      .boolean()
      .optional()
      .default(true)
      .describe("Include CMYK and nearest Pantone-style approximations"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    file: z.string(),
    format: z.string().optional(),
    width: z.number().nullable().optional(),
    height: z.number().nullable().optional(),
    palette: z.array(paletteColorSchema),
    warnings: z.array(z.string()),
    errors: z.array(z.string()),
  }),
  execute: async (
    { file, maxColors = 8, includeConversions = true },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const warnings: string[] = []

    try {
      const normalizedFile = normalizeWorkspacePath(file)
      const exists = await fs.exists(normalizedFile)
      if (!exists) {
        return {
          success: false,
          file: normalizedFile,
          palette: [],
          warnings,
          errors: ["File not found in workspace"],
        }
      }

      const ext = path.posix.extname(normalizedFile).toLowerCase()
      const buffer = (await fs.readFile(normalizedFile)) as Buffer
      const metadata = await sharp(buffer, { failOn: "none" })
        .metadata()
        .catch(() => null)

      if (ext === ".svg") {
        const svg = buffer.toString("utf8")
        const extracted = extractSvgPalette(svg, maxColors)
        if (extracted.length === 0) {
          warnings.push(
            "No explicit HEX or RGB color declarations were found in the SVG."
          )
        }

        return {
          success: extracted.length > 0,
          file: normalizedFile,
          format: "svg",
          width: metadata?.width ?? null,
          height: metadata?.height ?? null,
          palette: extracted.map((color) =>
            buildPaletteColor(
              color.rgb,
              "svg-declaration",
              color.count,
              includeConversions
            )
          ),
          warnings,
          errors: [],
        }
      }

      if (!supportedRasterExtensions.has(ext)) {
        return {
          success: false,
          file: normalizedFile,
          format: ext.replace(/^\./, "") || "unknown",
          width: metadata?.width ?? null,
          height: metadata?.height ?? null,
          palette: [],
          warnings,
          errors: [`Unsupported image format: ${ext || "unknown"}`],
        }
      }

      const extracted = await extractRasterPalette(buffer, maxColors)
      if (includeConversions) {
        warnings.push(
          "Pantone values are nearest RGB-table approximations and should be verified with a current Pantone guide and printer proof before production."
        )
      }

      return {
        success: extracted.colors.length > 0,
        file: normalizedFile,
        format: metadata?.format ?? (ext.replace(/^\./, "") || "unknown"),
        width: metadata?.width ?? null,
        height: metadata?.height ?? null,
        palette: extracted.colors.map((color) =>
          buildPaletteColor(
            color.rgb,
            "raster-dominant-bucket",
            extracted.visiblePixels > 0
              ? Math.round((color.count / extracted.visiblePixels) * 10000) /
                  100
              : undefined,
            includeConversions
          )
        ),
        warnings,
        errors: [],
      }
    } catch (error) {
      return {
        success: false,
        file,
        palette: [],
        warnings,
        errors: [error instanceof Error ? error.message : String(error)],
      }
    }
  },
})
