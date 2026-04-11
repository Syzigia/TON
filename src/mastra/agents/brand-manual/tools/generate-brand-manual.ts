import path from "node:path"

import { createTool, type ToolExecutionContext } from "@mastra/core/tools"
import { z } from "zod"
import sharp from "sharp"

import { getFilesystem } from "../../../workspace/context"

const hexColorPattern = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const supportedLogoExtensions = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".tif",
  ".tiff",
  ".bmp",
  ".avif",
])

type PreparedLogo = {
  logoPath: string
  logoAnalysis: {
    format: string
    width: number | null
    height: number | null
    colors: string[]
    notes: string[]
  }
  warnings: string[]
}

export function normalizeHexColor(value: string) {
  const trimmed = value.trim()
  if (!hexColorPattern.test(trimmed)) {
    throw new Error(`Invalid hex color: ${value}`)
  }

  const normalized = trimmed.toUpperCase()
  if (normalized.length === 4) {
    return `#${normalized[1]}${normalized[1]}${normalized[2]}${normalized[2]}${normalized[3]}${normalized[3]}`
  }

  return normalized
}

function mixHex(left: string, right: string, ratio: number) {
  const normalizedRatio = Math.max(0, Math.min(1, ratio))
  const parse = (hex: string) => ({
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  })
  const a = parse(left)
  const b = parse(right)
  const toHex = (value: number) => Math.round(value).toString(16).padStart(2, "0")

  return `#${toHex(a.r + (b.r - a.r) * normalizedRatio)}${toHex(
    a.g + (b.g - a.g) * normalizedRatio
  )}${toHex(a.b + (b.b - a.b) * normalizedRatio)}`.toUpperCase()
}

export function normalizeRequestedPageCount(value: number | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 7
  }

  return Math.max(3, Math.min(12, Math.round(value)))
}

export function inferBrandManualOutputLanguage(input: {
  outputLanguage?: string
  brandDescription?: string
  brandTone?: string
  documentName?: string
}) {
  const explicit = input.outputLanguage?.trim()
  if (explicit) return explicit

  const text = [input.brandDescription, input.brandTone, input.documentName]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()

  if (/[áéíóúñü¿¡]/i.test(text)) return "Spanish"

  const spanishSignals = [
    " de ",
    " del ",
    " para ",
    " con ",
    " una ",
    " un ",
    " los ",
    " las ",
    " marca",
    " plataforma",
    " tecnología",
    " tecnologica",
    " tecnologico",
    " tecnológico",
    " claro",
    " clara",
    " confiable",
    " moderno",
    " moderna",
  ]

  if (spanishSignals.some((signal) => text.includes(signal))) {
    return "Spanish"
  }

  return "English"
}

function defaultBrandManualDocumentName(brandName: string, outputLanguage: string) {
  const normalizedLanguage = outputLanguage.trim().toLowerCase()
  if (normalizedLanguage.includes("spanish") || normalizedLanguage.includes("español")) {
    return `${brandName.trim()} Manual de marca`
  }

  return `${brandName.trim()} Brand Manual`
}

export function normalizeBrandPalette(input: {
  primary: string[]
  secondary?: string[]
  accent?: string[]
}) {
  const warnings: string[] = []
  const primary = Array.from(
    new Set(input.primary.map(normalizeHexColor).slice(0, 3))
  )

  if (primary.length === 0) {
    throw new Error("At least one primary color is required.")
  }

  const secondary =
    input.secondary && input.secondary.length > 0
      ? Array.from(new Set(input.secondary.map(normalizeHexColor).slice(0, 3)))
      : []
  const accent =
    input.accent && input.accent.length > 0
      ? Array.from(new Set(input.accent.map(normalizeHexColor).slice(0, 2)))
      : []

  const normalizedSecondary =
    secondary.length > 0
      ? secondary
      : [
          mixHex(primary[0], "#FFFFFF", 0.28),
          mixHex(primary[Math.min(1, primary.length - 1)], "#111111", 0.18),
        ].slice(0, 2)
  if (secondary.length === 0) {
    warnings.push(
      "Secondary colors were not provided, so the system derived a supporting pair."
    )
  }

  const normalizedAccent =
    accent.length > 0
      ? accent
      : [mixHex(primary[0], normalizedSecondary[0], 0.5)]
  if (accent.length === 0) {
    warnings.push(
      "Accent colors were not provided, so the system derived one accent color."
    )
  }

  return {
    palette: {
      primary,
      secondary: normalizedSecondary,
      accent: normalizedAccent,
    },
    warnings,
  }
}

function getLogoExtension(logoPath: string) {
  return path.posix.extname(logoPath).toLowerCase()
}

export function normalizeWorkspaceLogoPath(logoPath: string) {
  const normalized = logoPath.trim().replace(/\\/g, "/").replace(/^\/+/, "")
  const withoutDotPrefix = normalized.replace(/^\.\/+/, "")
  const segments = withoutDotPrefix.split("/")

  if (
    !withoutDotPrefix ||
    withoutDotPrefix.includes("\0") ||
    segments.some(
      (segment) => segment.length === 0 || segment === "." || segment === ".."
    )
  ) {
    throw new Error(`Invalid logo path: ${logoPath}`)
  }

  return segments.join("/")
}

function assertSupportedLogoExtension(logoPath: string) {
  const ext = getLogoExtension(logoPath)
  if (!supportedLogoExtensions.has(ext)) {
    throw new Error(`Logo must be an image or SVG file: ${logoPath}`)
  }
}

function extractSvgColors(svg: string) {
  const colors = new Set<string>()
  for (const match of svg.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    const raw = match[0]
    if (raw.length === 4 || raw.length === 7) {
      colors.add(normalizeHexColor(raw))
    }
  }

  return Array.from(colors).slice(0, 8)
}

async function analyzeLogoBuffer(buffer: Buffer, logoPath: string) {
  const ext = getLogoExtension(logoPath)
  const notes: string[] = []
  let width: number | null = null
  let height: number | null = null
  let colors: string[] = []

  if (ext === ".svg") {
    const svg = buffer.toString("utf8")
    colors = extractSvgColors(svg)
    const viewBox = svg.match(/viewBox=["']([^"']+)["']/i)?.[1]
    if (viewBox) {
      const [, , viewBoxWidth, viewBoxHeight] = viewBox
        .split(/\s+/)
        .map(Number)
      if (Number.isFinite(viewBoxWidth) && Number.isFinite(viewBoxHeight)) {
        width = viewBoxWidth
        height = viewBoxHeight
      }
    }
    notes.push("SVG logo, editable color variants are allowed.")
  } else {
    notes.push("Raster logo, avoid fake monochrome variants.")
  }

  try {
    const metadata = await sharp(buffer, { failOn: "none" }).metadata()
    width = metadata.width ?? width
    height = metadata.height ?? height
  } catch {
    notes.push("Logo dimensions could not be read reliably.")
  }

  return {
    format: ext.replace(/^\./, "") || "unknown",
    width,
    height,
    colors,
    notes,
  }
}

async function prepareLogoAsset(
  context: ToolExecutionContext,
  logoPath: string
): Promise<PreparedLogo> {
  const filesystem = getFilesystem(context)
  const normalizedLogoPath = normalizeWorkspaceLogoPath(logoPath)
  assertSupportedLogoExtension(normalizedLogoPath)

  const warnings: string[] = []
  const workspaceExists = await filesystem
    .exists(normalizedLogoPath)
    .catch(() => false)
  if (!workspaceExists) {
    throw new Error(`Logo file not found: ${normalizedLogoPath}`)
  }

  const logoBuffer = Buffer.from(await filesystem.readFile(normalizedLogoPath))

  return {
    logoPath: normalizedLogoPath,
    logoAnalysis: await analyzeLogoBuffer(logoBuffer, normalizedLogoPath),
    warnings,
  }
}

export const generateBrandManualTool = createTool({
  id: "generate-brand-manual",
  description:
    "Generate an editable multi-page brand manual as a Photo Studio document and save it into the project workspace.",
  inputSchema: z.object({
    brandName: z.string().min(1),
    brandDescription: z.string().min(1),
    brandTone: z.string().min(1),
    logoPath: z.string().min(1),
    palette: z.object({
      primary: z.array(z.string()).min(1).max(3),
      secondary: z.array(z.string()).max(3).optional(),
      accent: z.array(z.string()).max(2).optional(),
    }),
    documentName: z.string().optional(),
    templateStyle: z.enum(["pitch-deck", "brutalist", "swiss-editorial"]).optional(),
    pageCount: z.number().optional(),
    outputLanguage: z.string().min(2).max(40).optional(),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    documentId: z.string(),
    documentName: z.string(),
    outputPath: z.string(),
    editorUrl: z.string(),
    pageCount: z.number(),
    pageTitles: z.array(z.string()),
    referenceIds: z.array(z.string()),
    warnings: z.array(z.string()),
    error: z.string().optional(),
  }),
  execute: async (input, context) => {
    try {
      const preparedLogo = await prepareLogoAsset(context, input.logoPath)

      const { palette, warnings } = normalizeBrandPalette(input.palette)
      warnings.push(...preparedLogo.warnings)
      const pageCount = normalizeRequestedPageCount(input.pageCount)
      const outputLanguage = inferBrandManualOutputLanguage(input)
      // Canvas format (portrait vs landscape) is chosen by the AI planner at spec time.

      const documentName =
        input.documentName?.trim() ||
        defaultBrandManualDocumentName(input.brandName, outputLanguage)

      console.info("[brand-manual] tool:prepared-logo", {
        requestedLogoPath: input.logoPath,
        normalizedLogoPath: preparedLogo.logoPath,
        logoAnalysis: preparedLogo.logoAnalysis,
        pageCount,
        documentName,
      })

      let mastra = context?.mastra
      if (!mastra) {
        mastra = (await import("../../../index")).mastra
      }
      if (!mastra) {
        throw new Error("Mastra instance not available in tool context or globally.")
      }

      const workflow = mastra.getWorkflow("brandManualWorkflow")
      const run = await workflow.createRun()
      const workflowResult = await run.start({
        inputData: {
          brandName: input.brandName.trim(),
          brandDescription: input.brandDescription.trim(),
          brandTone: input.brandTone.trim(),
          logoPath: preparedLogo.logoPath,
          logoAnalysis: preparedLogo.logoAnalysis,
          palette,
          documentName,
          templateStyle: input.templateStyle ?? "pitch-deck",
          pageCount,
          outputLanguage,
          warnings,
        },
        requestContext: context?.requestContext,
      })

      if (workflowResult.status !== "success") {
        const errorMessage =
          workflowResult.status === "failed"
            ? workflowResult.error.message
            : `Unexpected workflow status: ${workflowResult.status}`

        return {
          success: false,
          documentId: "",
          documentName,
          outputPath: "",
          editorUrl: "",
          pageCount: 0,
          pageTitles: [],
          referenceIds: [],
          warnings,
          error: errorMessage,
        }
      }

      return workflowResult.result
    } catch (error) {
      return {
        success: false,
        documentId: "",
        documentName:
          input.documentName?.trim() ||
          defaultBrandManualDocumentName(
            input.brandName,
            inferBrandManualOutputLanguage(input)
          ),
        outputPath: "",
        editorUrl: "",
        pageCount: 0,
        pageTitles: [],
        referenceIds: [],
        warnings: [],
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
