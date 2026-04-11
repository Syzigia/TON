import path from "node:path"

import sharp from "sharp"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import {
  applyCanvasPresetToCanvas,
  createBlankPhotoStudioPage,
  createDefaultPhotoStudioAdjustments,
  getPhotoStudioCanvasPreset,
} from "@/lib/photo-studio-shared"
import type {
  PhotoStudioCanvas,
  PhotoStudioDocument,
  PhotoStudioImageLayer,
  PhotoStudioLayer,
  PhotoStudioPage,
  PhotoStudioShapeLayer,
  PhotoStudioTextLayer,
} from "@/types/photo-studio"
import {
  getPhotoStudioDocumentPath,
  writePhotoStudioDocument,
} from "@/src/server/projects/photo-studio"
import type {
  BrandManualPageSpec,
  BrandManualSpec,
} from "../steps/generate-manual-spec"
import type { BrandManualCanvasFormat } from "../steps/generate-manual-spec"
import {
  brandManualStylePacks,
  type BrandManualStylePack,
} from "../templates/style-packs"
import { getTemplateById } from "../templates/registry"
import type { TemplateStyleId } from "../templates/template-styles"

export type BrandManualPalette = {
  primary: string[]
  secondary: string[]
  accent: string[]
}

type BrandManualLogoAsset = {
  path: string
  width: number
  height: number
  isSvg: boolean
}

type PersistBrandManualDocumentParams = {
  filesystem: WorkspaceFilesystem
  projectId: string | null
  brandName: string
  documentName: string
  logoPath: string
  palette: BrandManualPalette
  spec: BrandManualSpec
  templateStyle?: TemplateStyleId
  referenceIds: string[]
  warnings: string[]
}

type BuiltBrandManualDocument = {
  document: PhotoStudioDocument
  pageTitles: string[]
  warnings: string[]
}

// ---------------------------------------------------------------------------
// Canvas preset resolution
// ---------------------------------------------------------------------------

const SUPPORTED_CANVAS_FORMATS: BrandManualCanvasFormat[] = [
  "print-a4-portrait",
  "print-a4-landscape",
]

function resolveCanvasPreset(format: BrandManualCanvasFormat) {
  const preset = getPhotoStudioCanvasPreset(format)
  if (!preset) {
    // Fallback to A4 portrait if format is not found
    const fallback = getPhotoStudioCanvasPreset("print-a4-portrait")
    if (!fallback) {
      throw new Error("Photo Studio A4 portrait preset is not available.")
    }
    return fallback
  }
  return preset
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString()
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function hexToRgb(hex: string) {
  const normalized = hex.replace(/^#/, "")
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  }
}

function rgbToHex(rgb: { r: number; g: number; b: number }) {
  return `#${[rgb.r, rgb.g, rgb.b]
    .map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

function mixHex(left: string, right: string, ratio: number) {
  const a = hexToRgb(left)
  const b = hexToRgb(right)
  const normalized = clamp(ratio, 0, 1)
  return rgbToHex({
    r: a.r + (b.r - a.r) * normalized,
    g: a.g + (b.g - a.g) * normalized,
    b: a.b + (b.b - a.b) * normalized,
  })
}

// ---------------------------------------------------------------------------
// Layer factory helpers
// ---------------------------------------------------------------------------

function layerBase(name: string, x: number, y: number, width: number, height: number) {
  return {
    id: crypto.randomUUID(),
    name,
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "normal" as const,
    transform: {
      x,
      y,
      width,
      height,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      skewX: 0,
      skewY: 0,
    },
    strokeOpacity: 100,
    shadow: null,
  }
}

function createTextLayer(params: {
  name: string
  x: number
  y: number
  width: number
  height?: number
  text: string
  fontFamily: string
  fontSize: number
  fontWeight?: string
  fontStyle?: string
  textAlign?: "left" | "center" | "right" | "justify"
  lineHeight?: number
  letterSpacing?: number
  fill: string
}): PhotoStudioTextLayer {
  return {
    ...layerBase(
      params.name,
      params.x,
      params.y,
      params.width,
      params.height ?? params.fontSize * 1.6
    ),
    type: "text",
    text: params.text,
    fontFamily: params.fontFamily,
    fontSize: params.fontSize,
    fontWeight: params.fontWeight ?? "500",
    fontStyle: params.fontStyle ?? "normal",
    textAlign: params.textAlign ?? "left",
    lineHeight: params.lineHeight ?? 1.18,
    letterSpacing: params.letterSpacing ?? 0,
    fill: params.fill,
  }
}

function createRectLayer(params: {
  name: string
  x: number
  y: number
  width: number
  height: number
  fill: string
  radius?: number
  stroke?: string | null
  strokeWidth?: number
}): PhotoStudioShapeLayer {
  return {
    ...layerBase(params.name, params.x, params.y, params.width, params.height),
    type: "shape",
    shape: params.radius && params.radius > 0 ? "rounded-rect" : "rect",
    fill: params.fill,
    fillOpacity: 100,
    cornerRadius: params.radius ?? 0,
    stroke: params.stroke ?? null,
    strokeWidth: params.strokeWidth ?? 0,
  }
}

function createLineLayer(params: {
  name: string
  x: number
  y: number
  width: number
  stroke: string
  strokeWidth?: number
}): PhotoStudioShapeLayer {
  return {
    ...layerBase(params.name, params.x, params.y, params.width, 2),
    type: "shape",
    shape: "line",
    fill: params.stroke,
    fillOpacity: 100,
    stroke: params.stroke,
    strokeWidth: params.strokeWidth ?? 3,
  }
}

function createImageLayer(params: {
  name: string
  x: number
  y: number
  boxWidth: number
  boxHeight: number
  asset: BrandManualLogoAsset
  tintColor?: string | null
}): PhotoStudioImageLayer {
  const scale = Math.min(
    params.boxWidth / Math.max(1, params.asset.width),
    params.boxHeight / Math.max(1, params.asset.height)
  )
  const scaledWidth = params.asset.width * scale
  const scaledHeight = params.asset.height * scale

  return {
    ...layerBase(
      params.name,
      params.x + (params.boxWidth - scaledWidth) / 2,
      params.y + (params.boxHeight - scaledHeight) / 2,
      params.asset.width,
      params.asset.height
    ),
    type: "image",
    workspacePath: params.asset.path,
    sourceKind: "workspace",
    sourceUrl: null,
    attribution: null,
    tintColor: params.tintColor ?? null,
    crop: null,
    mask: null,
    maskId: null,
    adjustments: createDefaultPhotoStudioAdjustments(),
    transform: {
      x: params.x + (params.boxWidth - scaledWidth) / 2,
      y: params.y + (params.boxHeight - scaledHeight) / 2,
      width: params.asset.width,
      height: params.asset.height,
      scaleX: scale,
      scaleY: scale,
      rotation: 0,
      flipX: false,
      flipY: false,
      skewX: 0,
      skewY: 0,
    },
  }
}

function createBaseCanvas(background: string, format: BrandManualCanvasFormat): PhotoStudioCanvas {
  const preset = resolveCanvasPreset(format)
  return applyCanvasPresetToCanvas(preset, { background })
}

function finalizePage(page: PhotoStudioPage, layers: PhotoStudioLayer[]) {
  const entities = Object.fromEntries(layers.map((layer) => [layer.id, layer]))
  return {
    ...page,
    layers: {
      order: layers.map((layer) => layer.id),
      entities,
    },
    activeLayerIds: [],
    updatedAt: nowIso(),
  } satisfies PhotoStudioPage
}

// ---------------------------------------------------------------------------
// Canvas dimensions context
// ---------------------------------------------------------------------------

type PageShell = {
  page: PhotoStudioPage
  W: number   // canvas width
  H: number   // canvas height
  mX: number  // horizontal margin
  mY: number  // vertical margin
}

function buildPageShell(params: {
  title: string
  background: string
  format: BrandManualCanvasFormat
}): PageShell {
  const page = createBlankPhotoStudioPage({
    name: params.title,
    canvas: createBaseCanvas(params.background, params.format),
  })
  const W = page.canvas.width
  const H = page.canvas.height
  // Margin is ~6.8% of the shorter side, rounded to nearest even number
  const mX = Math.round((W * 0.068) / 2) * 2
  const mY = Math.round((H * 0.068) / 2) * 2
  return { page, W, H, mX, mY }
}

// ---------------------------------------------------------------------------
// Page builders (all coordinates are relative to W/H)
// ---------------------------------------------------------------------------

function buildCoverPage(
  logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: pack.canvasBackground,
    format,
  })

  // For dark packs, cover text should be light
  const coverTextColor = pack.isDark ? "#F5F5F5" : mixHex(pack.textColor, palette.primary[0], 0.22)
  const coverSubtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const layers: PhotoStudioLayer[] = [
    // Full-bleed primary color field (top ~44%)
    createRectLayer({
      name: "cover color field",
      x: 0,
      y: 0,
      width: W,
      height: Math.round(H * 0.44),
      fill: palette.primary[0],
    }),
    // Secondary tinted field (bottom ~56%)
    createRectLayer({
      name: "cover secondary field",
      x: 0,
      y: Math.round(H * 0.44),
      width: W,
      height: Math.round(H * 0.56),
      fill: mixHex(pack.canvasBackground, palette.secondary[0], 0.24),
    }),
    // Frosted page panel
    createRectLayer({
      name: "cover panel",
      x: Math.round(W * 0.038),
      y: Math.round(H * 0.038),
      width: Math.round(W * 0.924),
      height: Math.round(H * 0.924),
      fill: mixHex(pack.pageBackground, "#FFFFFF", 0.2),
      radius: pack.cardRadius + 10,
    }),
    // Accent bar at top
    createRectLayer({
      name: "cover accent bar",
      x: mX,
      y: mY,
      width: W - mX * 2,
      height: Math.round(H * 0.013),
      fill: palette.accent[0],
      radius: Math.round(H * 0.006),
    }),
    // Logo zone — left ~36% width of content area
    createImageLayer({
      name: "cover logo",
      x: mX,
      y: Math.round(H * 0.135),
      boxWidth: Math.round(W * 0.36),
      boxHeight: Math.round(H * 0.12),
      asset: logo,
    }),
    // Eyebrow label
    createTextLayer({
      name: "cover eyebrow",
      x: mX,
      y: Math.round(H * 0.072),
      width: Math.round(W * 0.3),
      text: manualPage.goal.toUpperCase(),
      fontFamily: pack.bodyFont,
      fontSize: Math.round(H * 0.01),
      fontWeight: "700",
      letterSpacing: 160,
      fill: "#FFFFFF",
    }),
    // Large brand title — right zone
    createTextLayer({
      name: "cover title",
      x: Math.round(W * 0.42),
      y: Math.round(H * 0.145),
      width: Math.round(W * 0.5),
      height: Math.round(H * 0.09),
      text: spec.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.044 * pack.headingScale),
      fontWeight: "700",
      lineHeight: 0.96,
      fill: coverTextColor,
    }),
    // Subtitle
    createTextLayer({
      name: "cover subtitle",
      x: Math.round(W * 0.42),
      y: Math.round(H * 0.255),
      width: Math.round(W * 0.46),
      text: spec.subtitle,
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.016),
      fontWeight: "500",
      lineHeight: 1.08,
      fill: coverSubtleColor,
    }),
    // Intro paragraph
    createTextLayer({
      name: "cover intro",
      x: Math.round(W * 0.42),
      y: Math.round(H * 0.33),
      width: Math.round(W * 0.38),
      height: Math.round(H * 0.07),
      text: spec.copyBlocks?.coverIntro ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.0105),
      lineHeight: 1.28,
      fill: pack.isDark ? "#D0D0D0" : pack.textColor,
    }),
    // Brand name footer
    createTextLayer({
      name: "cover brand name footer",
      x: mX,
      y: H - mY - Math.round(H * 0.04),
      width: Math.round(W * 0.26),
      text: spec.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      fill: pack.isDark ? "#808080" : pack.textColor,
    }),
  ]

  return finalizePage(page, layers)
}

function buildEssencePage(
  logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: pack.pageBackground,
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.38),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.032 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createLineLayer({
      name: "divider",
      x: mX,
      y: Math.round(H * 0.148),
      width: W - mX * 2,
      stroke: mixHex(pack.dividerColor, palette.primary[0], 0.2),
      strokeWidth: Math.round(H * 0.0015),
    }),
    createTextLayer({
      name: "essence body",
      x: mX,
      y: Math.round(H * 0.182),
      width: Math.round(W * 0.4),
      height: Math.round(H * 0.115),
      text: spec.copyBlocks?.essenceParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.012),
      lineHeight: 1.28,
      fill: textColor,
    }),
    createTextLayer({
      name: "key message",
      x: mX,
      y: Math.round(H * 0.33),
      width: Math.round(W * 0.36),
      text: spec.intro,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.02 * pack.headingScale),
      fontWeight: "700",
      lineHeight: 1.02,
      fill: palette.primary[0],
    }),
    // Tone panel — right column
    createRectLayer({
      name: "tone panel",
      x: Math.round(W * 0.6),
      y: Math.round(H * 0.175),
      width: Math.round(W * 0.32),
      height: Math.round(H * 0.62),
      fill: mixHex(pack.panelFill, palette.secondary[0], 0.2),
      radius: pack.cardRadius,
    }),
    createTextLayer({
      name: "tone title",
      x: Math.round(W * 0.63),
      y: Math.round(H * 0.215),
      width: Math.round(W * 0.22),
      text: "Brand tone",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.01),
      fontWeight: "700",
      letterSpacing: 130,
      fill: subtleColor,
    }),
    // Tone chips
    ...(spec.toneAttributes || []).map((attribute, index) =>
      createRectLayer({
        name: `tone chip ${index + 1}`,
        x: Math.round(W * 0.63),
        y: Math.round(H * 0.27) + index * Math.round(H * 0.07),
        width: Math.round(W * 0.188),
        height: Math.round(H * 0.045),
        fill: [palette.primary[0], palette.secondary[0], palette.accent[0]][index % 3],
        radius: Math.round(H * 0.022),
      })
    ),
    ...(spec.toneAttributes || []).map((attribute, index) =>
      createTextLayer({
        name: `tone chip label ${index + 1}`,
        x: Math.round(W * 0.645),
        y: Math.round(H * 0.282) + index * Math.round(H * 0.07),
        width: Math.round(W * 0.16),
        text: attribute,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        fontWeight: "700",
        fill: "#FFFFFF",
      })
    ),
    // Logo watermark in tone panel
    createImageLayer({
      name: "essence logo",
      x: Math.round(W * 0.69),
      y: Math.round(H * 0.7),
      boxWidth: Math.round(W * 0.17),
      boxHeight: Math.round(H * 0.065),
      asset: logo,
    }),
  ]

  return finalizePage(page, layers)
}

function buildLogoPage(
  logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: mixHex(pack.pageBackground, palette.primary[0], 0.05),
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "logo title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.38),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.03 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "logo paragraph",
      x: mX,
      y: Math.round(H * 0.16),
      width: Math.round(W * 0.4),
      height: Math.round(H * 0.09),
      text: spec.copyBlocks?.logoParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.25,
      fill: subtleColor,
    }),
    // Logo stage white card
    createRectLayer({
      name: "logo stage",
      x: mX,
      y: Math.round(H * 0.305),
      width: Math.round(W * 0.455),
      height: Math.round(H * 0.47),
      fill: "#FFFFFF",
      radius: pack.cardRadius,
      stroke: pack.dividerColor,
      strokeWidth: 2,
    }),
    createImageLayer({
      name: "primary logo",
      x: mX + Math.round(W * 0.05),
      y: Math.round(H * 0.385),
      boxWidth: Math.round(W * 0.355),
      boxHeight: Math.round(H * 0.2),
      asset: logo,
    }),
    // Clear space guides
    createLineLayer({
      name: "clear space guide top",
      x: mX + Math.round(W * 0.044),
      y: Math.round(H * 0.375),
      width: Math.round(W * 0.37),
      stroke: palette.accent[0],
      strokeWidth: 3,
    }),
    createLineLayer({
      name: "clear space guide bottom",
      x: mX + Math.round(W * 0.044),
      y: Math.round(H * 0.606),
      width: Math.round(W * 0.37),
      stroke: palette.accent[0],
      strokeWidth: 3,
    }),
    // Rules panel
    createRectLayer({
      name: "rules panel",
      x: Math.round(W * 0.59),
      y: Math.round(H * 0.16),
      width: Math.round(W * 0.32),
      height: Math.round(H * 0.62),
      fill: mixHex(pack.panelFill, "#FFFFFF", 0.1),
      radius: pack.cardRadius,
    }),
    createTextLayer({
      name: "clear space rule",
      x: Math.round(W * 0.625),
      y: Math.round(H * 0.21),
      width: Math.round(W * 0.25),
      text: `Clear space\n${spec.logoRules?.clearSpace ?? ""}`,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      lineHeight: 1.08,
      fill: textColor,
    }),
    createTextLayer({
      name: "min size rule",
      x: Math.round(W * 0.625),
      y: Math.round(H * 0.33),
      width: Math.round(W * 0.25),
      text: `Minimum size\n${spec.logoRules?.minSize ?? ""}`,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      lineHeight: 1.08,
      fill: textColor,
    }),
    createTextLayer({
      name: "approved backgrounds rule",
      x: Math.round(W * 0.625),
      y: Math.round(H * 0.455),
      width: Math.round(W * 0.25),
      text: `Backgrounds\n${spec.logoRules?.approvedBackgrounds ?? ""}`,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      lineHeight: 1.08,
      fill: textColor,
    }),
    createTextLayer({
      name: "lockup guidance rule",
      x: Math.round(W * 0.625),
      y: Math.round(H * 0.58),
      width: Math.round(W * 0.25),
      text: `Lockup\n${spec.logoRules?.lockupGuidance ?? ""}`,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      lineHeight: 1.08,
      fill: textColor,
    }),
  ]

  // SVG color variants
  if (logo.isSvg) {
    const variantConfigs = [
      { label: "Original", tintColor: null as string | null, fill: "#FFFFFF" },
      {
        label: "Ink",
        tintColor: pack.isDark ? "#FFFFFF" : pack.textColor,
        fill: mixHex("#FFFFFF", pack.pageBackground, 0.2),
      },
      {
        label: "Primary",
        tintColor: palette.primary[0],
        fill: mixHex(pack.panelFill, "#FFFFFF", 0.1),
      },
    ]

    const variantCardW = Math.round(W * 0.105)
    const variantCardH = Math.round(H * 0.075)
    const variantStartX = mX
    const variantStartY = Math.round(H * 0.815)

    variantConfigs.forEach((variant, index) => {
      const x = variantStartX + index * (variantCardW + Math.round(W * 0.014))
      const y = variantStartY
      layers.push(
        createRectLayer({
          name: `${variant.label} variant card`,
          x,
          y,
          width: variantCardW,
          height: variantCardH,
          fill: variant.fill,
          radius: 14,
          stroke: pack.dividerColor,
          strokeWidth: 2,
        }),
        createImageLayer({
          name: `${variant.label} variant`,
          x: x + Math.round(variantCardW * 0.14),
          y: y + Math.round(variantCardH * 0.18),
          boxWidth: Math.round(variantCardW * 0.72),
          boxHeight: Math.round(variantCardH * 0.5),
          asset: logo,
          tintColor: variant.tintColor,
        }),
        createTextLayer({
          name: `${variant.label} label`,
          x: x + Math.round(variantCardW * 0.14),
          y: y + Math.round(variantCardH * 0.76),
          width: Math.round(variantCardW * 0.72),
          text: variant.label,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.0075),
          fontWeight: "700",
          fill: subtleColor,
        })
      )
    })
  }

  return finalizePage(page, layers)
}

function buildColorPage(
  _logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: pack.pageBackground,
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "color title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.38),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.03 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "color paragraph",
      x: mX,
      y: Math.round(H * 0.155),
      width: Math.round(W * 0.38),
      height: Math.round(H * 0.09),
      text: spec.copyBlocks?.colorParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.24,
      fill: subtleColor,
    }),
  ]

  const swatchGroupW = Math.round(W * 0.21)
  const swatchGroups = [
    {
      title: "Primary",
      colors: palette.primary,
      note: spec.paletteRoles?.primaryUsage ?? "",
      x: mX,
      y: Math.round(H * 0.3),
    },
    {
      title: "Secondary",
      colors: palette.secondary,
      note: spec.paletteRoles?.secondaryUsage ?? "",
      x: mX + swatchGroupW + Math.round(W * 0.03),
      y: Math.round(H * 0.3),
    },
    {
      title: "Accent",
      colors: palette.accent,
      note: spec.paletteRoles?.accentUsage ?? "",
      x: mX + (swatchGroupW + Math.round(W * 0.03)) * 2,
      y: Math.round(H * 0.3),
    },
  ]

  swatchGroups.forEach((group) => {
    layers.push(
      createTextLayer({
        name: `${group.title} group title`,
        x: group.x,
        y: group.y,
        width: swatchGroupW,
        text: group.title,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 120,
        fill: subtleColor,
      }),
      createTextLayer({
        name: `${group.title} usage note`,
        x: group.x,
        y: group.y + Math.round(H * 0.245),
        width: swatchGroupW + Math.round(W * 0.02),
        height: Math.round(H * 0.065),
        text: group.note,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.0085),
        lineHeight: 1.22,
        fill: textColor,
      })
    )

    group.colors.forEach((color, index) => {
      const swatchH = Math.round(H * 0.052)
      layers.push(
        createRectLayer({
          name: `${group.title} swatch ${index + 1}`,
          x: group.x,
          y: group.y + Math.round(H * 0.04) + index * (swatchH + Math.round(H * 0.015)),
          width: swatchGroupW,
          height: swatchH,
          fill: color,
          radius: Math.round(H * 0.012),
        }),
        createTextLayer({
          name: `${group.title} hex label ${index + 1}`,
          x: group.x + Math.round(W * 0.015),
          y: group.y + Math.round(H * 0.055) + index * (swatchH + Math.round(H * 0.015)),
          width: Math.round(swatchGroupW * 0.7),
          text: color,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.0085),
          fontWeight: "700",
          fill: "#FFFFFF",
        })
      )
    })
  })

  return finalizePage(page, layers)
}

function buildTypographyPage(
  _logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: mixHex(pack.pageBackground, palette.secondary[0], 0.08),
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const cardTop = Math.round(H * 0.3)
  const cardH = Math.round(H * 0.58)
  const headingCardW = Math.round(W * 0.39)
  const bodyCardW = Math.round(W * 0.41)
  const headingCardX = mX
  const bodyCardX = mX + headingCardW + Math.round(W * 0.03)

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "typography title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.38),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.03 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "typography paragraph",
      x: mX,
      y: Math.round(H * 0.155),
      width: Math.round(W * 0.38),
      height: Math.round(H * 0.09),
      text: spec.copyBlocks?.typographyParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.24,
      fill: subtleColor,
    }),
    // Heading card
    createRectLayer({
      name: "heading sample card",
      x: headingCardX,
      y: cardTop,
      width: headingCardW,
      height: cardH,
      fill: pack.isDark ? "#222222" : "#FFFFFF",
      radius: pack.cardRadius,
    }),
    // Body card
    createRectLayer({
      name: "body sample card",
      x: bodyCardX,
      y: cardTop,
      width: bodyCardW,
      height: cardH,
      fill: pack.isDark ? "#1C1C1C" : mixHex("#FFFFFF", pack.panelFill, 0.35),
      radius: pack.cardRadius,
    }),
    createTextLayer({
      name: "heading card label",
      x: headingCardX + Math.round(W * 0.036),
      y: cardTop + Math.round(H * 0.05),
      width: Math.round(W * 0.13),
      text: "Heading system",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.0085),
      fontWeight: "700",
      letterSpacing: 110,
      fill: subtleColor,
    }),
    createTextLayer({
      name: "heading sample",
      x: headingCardX + Math.round(W * 0.036),
      y: cardTop + Math.round(H * 0.115),
      width: Math.round(W * 0.305),
      height: Math.round(H * 0.2),
      text: spec.typographyRules?.headingExample ?? "Aa",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.038 * pack.headingScale),
      fontWeight: "700",
      lineHeight: 0.92,
      fill: palette.primary[0],
    }),
    createTextLayer({
      name: "spacing rule",
      x: headingCardX + Math.round(W * 0.036),
      y: cardTop + Math.round(H * 0.44),
      width: Math.round(W * 0.305),
      text: spec.typographyRules?.spacingRule ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.01),
      lineHeight: 1.18,
      fill: textColor,
    }),
    createTextLayer({
      name: "body card label",
      x: bodyCardX + Math.round(W * 0.036),
      y: cardTop + Math.round(H * 0.05),
      width: Math.round(W * 0.13),
      text: "Body system",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.0085),
      fontWeight: "700",
      letterSpacing: 110,
      fill: subtleColor,
    }),
    createTextLayer({
      name: "body sample",
      x: bodyCardX + Math.round(W * 0.036),
      y: cardTop + Math.round(H * 0.115),
      width: Math.round(W * 0.335),
      height: Math.round(H * 0.15),
      text: spec.typographyRules?.bodyExample ?? "Aa",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.28,
      fill: textColor,
    }),
    ...(spec.typographyRules?.hierarchy || []).map((item, index) =>
      createTextLayer({
        name: `hierarchy item ${index + 1}`,
        x: bodyCardX + Math.round(W * 0.036),
        y: cardTop + Math.round(H * 0.35) + index * Math.round(H * 0.065),
        width: Math.round(W * 0.335),
        text: item,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        fill: [palette.primary[0], palette.secondary[0], palette.accent[0]][index % 3],
      })
    ),
  ]

  return finalizePage(page, layers)
}

function buildCompositionPage(
  _logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: mixHex(pack.pageBackground, palette.primary[0], 0.08),
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const canvasCardX = mX
  const canvasCardY = Math.round(H * 0.3)
  const canvasCardW = Math.round(W * 0.455)
  const canvasCardH = Math.round(H * 0.585)
  const rulesCardX = Math.round(W * 0.59)
  const rulesCardW = Math.round(W * 0.32)

  const layers: PhotoStudioLayer[] = [
    // Accent side field
    createRectLayer({
      name: "composition soft field",
      x: Math.round(W * 0.5),
      y: 0,
      width: Math.round(W * 0.5),
      height: H,
      fill: mixHex(pack.pageBackground, palette.accent[0], 0.1),
    }),
    createTextLayer({
      name: "composition title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.38),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.03 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "composition paragraph",
      x: mX,
      y: Math.round(H * 0.155),
      width: Math.round(W * 0.38),
      height: Math.round(H * 0.09),
      text: spec.copyBlocks?.compositionParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.24,
      fill: subtleColor,
    }),
    // Composition demo canvas
    createRectLayer({
      name: "composition canvas",
      x: canvasCardX,
      y: canvasCardY,
      width: canvasCardW,
      height: canvasCardH,
      fill: pack.isDark ? "#222222" : "#FFFFFF",
      radius: pack.cardRadius,
    }),
    // Vertical accent bar in canvas
    createRectLayer({
      name: "composition accent bar",
      x: canvasCardX + Math.round(canvasCardW * 0.075),
      y: canvasCardY + Math.round(canvasCardH * 0.07),
      width: Math.round(canvasCardW * 0.028),
      height: Math.round(canvasCardH * 0.77),
      fill: palette.primary[0],
      radius: Math.round(canvasCardW * 0.014),
    }),
    // Shape 1 — horizontal pill
    createRectLayer({
      name: "composition shape 1",
      x: canvasCardX + Math.round(canvasCardW * 0.17),
      y: canvasCardY + Math.round(canvasCardH * 0.1),
      width: Math.round(canvasCardW * 0.6),
      height: Math.round(canvasCardH * 0.1),
      fill: mixHex(palette.secondary[0], "#FFFFFF", 0.15),
      radius: Math.round(canvasCardH * 0.05),
    }),
    // Shape 2 — square block
    createRectLayer({
      name: "composition shape 2",
      x: canvasCardX + Math.round(canvasCardW * 0.17),
      y: canvasCardY + Math.round(canvasCardH * 0.25),
      width: Math.round(canvasCardW * 0.38),
      height: Math.round(canvasCardH * 0.29),
      fill: palette.primary[0],
      radius: Math.round(pack.cardRadius * 0.6),
    }),
    // Shape 3 — tall accent
    createRectLayer({
      name: "composition shape 3",
      x: canvasCardX + Math.round(canvasCardW * 0.62),
      y: canvasCardY + Math.round(canvasCardH * 0.29),
      width: Math.round(canvasCardW * 0.15),
      height: Math.round(canvasCardH * 0.46),
      fill: palette.accent[0],
      radius: Math.round(canvasCardH * 0.076),
    }),
    createTextLayer({
      name: "divider motif",
      x: canvasCardX + Math.round(canvasCardW * 0.17),
      y: canvasCardY + Math.round(canvasCardH * 0.77),
      width: Math.round(canvasCardW * 0.6),
      text: spec.compositionRules?.dividerMotif ?? "",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      fill: textColor,
    }),
    // Rules panel
    createRectLayer({
      name: "rules card",
      x: rulesCardX,
      y: canvasCardY,
      width: rulesCardW,
      height: canvasCardH,
      fill: pack.isDark ? "#1C1C1C" : mixHex(pack.panelFill, "#FFFFFF", 0.22),
      radius: pack.cardRadius,
    }),
    ...(spec.compositionRules?.principles || []).map((item, index) =>
      createTextLayer({
        name: `principle ${index + 1}`,
        x: rulesCardX + Math.round(rulesCardW * 0.11),
        y: canvasCardY + Math.round(canvasCardH * 0.1) + index * Math.round(canvasCardH * 0.14),
        width: Math.round(rulesCardW * 0.78),
        text: item,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        lineHeight: 1.16,
        fill: textColor,
      })
    ),
    createTextLayer({
      name: "shape language",
      x: rulesCardX + Math.round(rulesCardW * 0.11),
      y: canvasCardY + Math.round(canvasCardH * 0.6),
      width: Math.round(rulesCardW * 0.78),
      text: `Shape language\n${(spec.compositionRules?.shapeLanguage ?? "")}`,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.016),
      fontWeight: "700",
      lineHeight: 1.08,
      fill: palette.primary[0],
    }),
    createTextLayer({
      name: "spacing logic",
      x: rulesCardX + Math.round(rulesCardW * 0.11),
      y: canvasCardY + Math.round(canvasCardH * 0.77),
      width: Math.round(rulesCardW * 0.78),
      text: `Spacing logic\n${(spec.compositionRules?.spacingLogic ?? "")}`,
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.01),
      lineHeight: 1.18,
      fill: textColor,
    }),
  ]

  return finalizePage(page, layers)
}

function buildApplicationsPage(
  logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: pack.pageBackground,
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor

  const cardW = Math.round(W * 0.245)
  const cardH = Math.round(H * 0.37)
  const cardsY = Math.round(H * 0.295)

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "applications title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.44),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.029 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "applications paragraph",
      x: mX,
      y: Math.round(H * 0.155),
      width: Math.round(W * 0.4),
      height: Math.round(H * 0.09),
      text: spec.copyBlocks?.applicationsParagraph ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.24,
      fill: subtleColor,
    }),
  ]

  // Application cards
  spec.applicationCards?.forEach((card: any, index: number) => {
    const x = mX + index * (cardW + Math.round(W * 0.015))
    const y = cardsY
    const headerH = Math.round(cardH * 0.26)
    layers.push(
      createRectLayer({
        name: `application card ${index + 1}`,
        x,
        y,
        width: cardW,
        height: cardH,
        fill:
          index % 2 === 0
            ? mixHex(pack.isDark ? "#222222" : "#FFFFFF", palette.secondary[0], 0.18)
            : mixHex(pack.isDark ? "#1C1C1C" : "#FFFFFF", palette.primary[0], 0.16),
        radius: pack.cardRadius,
      }),
      createRectLayer({
        name: `application header ${index + 1}`,
        x: x + Math.round(cardW * 0.085),
        y: y + Math.round(cardH * 0.07),
        width: Math.round(cardW * 0.83),
        height: headerH,
        fill: index % 2 === 0 ? palette.primary[0] : palette.accent[0],
        radius: Math.round(pack.cardRadius * 0.65),
      }),
      createImageLayer({
        name: `application logo ${index + 1}`,
        x: x + Math.round(cardW * 0.145),
        y: y + Math.round(cardH * 0.1),
        boxWidth: Math.round(cardW * 0.45),
        boxHeight: Math.round(headerH * 0.55),
        asset: logo,
        tintColor: logo.isSvg ? "#FFFFFF" : null,
      }),
      createTextLayer({
        name: `application title ${index + 1}`,
        x: x + Math.round(cardW * 0.085),
        y: y + Math.round(cardH * 0.41),
        width: Math.round(cardW * 0.83),
        text: card.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.017),
        fontWeight: "700",
        lineHeight: 1.02,
        fill: textColor,
      }),
      createTextLayer({
        name: `application description ${index + 1}`,
        x: x + Math.round(cardW * 0.085),
        y: y + Math.round(cardH * 0.55),
        width: Math.round(cardW * 0.83),
        height: Math.round(cardH * 0.32),
        text: card.description,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.0095),
        lineHeight: 1.2,
        fill: subtleColor,
      })
    )
  })

  // Dos & Don'ts section
  const checklistY = Math.round(H * 0.715)
  const checklistCardW = Math.round(W * 0.41)
  const checklistCardH = Math.round(H * 0.24)

  layers.push(
    createRectLayer({
      name: "dos card",
      x: mX,
      y: checklistY,
      width: checklistCardW,
      height: checklistCardH,
      fill: pack.isDark
        ? mixHex("#1C2218", palette.secondary[0], 0.1)
        : mixHex("#FFFFFF", palette.secondary[0], 0.12),
      radius: pack.cardRadius,
    }),
    createRectLayer({
      name: "donts card",
      x: mX + checklistCardW + Math.round(W * 0.02),
      y: checklistY,
      width: checklistCardW,
      height: checklistCardH,
      fill: pack.isDark
        ? mixHex("#1C1818", palette.accent[0], 0.08)
        : mixHex("#FFFFFF", palette.accent[0], 0.1),
      radius: pack.cardRadius,
    }),
    createTextLayer({
      name: "dos title",
      x: mX + Math.round(checklistCardW * 0.07),
      y: checklistY + Math.round(checklistCardH * 0.1),
      width: Math.round(checklistCardW * 0.25),
      text: "Do",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.018),
      fontWeight: "700",
      fill: palette.primary[0],
    }),
    createTextLayer({
      name: "donts title",
      x: mX + checklistCardW + Math.round(W * 0.02) + Math.round(checklistCardW * 0.07),
      y: checklistY + Math.round(checklistCardH * 0.1),
      width: Math.round(checklistCardW * 0.25),
      text: "Don't",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.018),
      fontWeight: "700",
      fill: palette.accent[0],
    })
  )

  spec.dos?.forEach((item: any, index: number) => {
    layers.push(
      createTextLayer({
        name: `do item ${index + 1}`,
        x: mX + Math.round(checklistCardW * 0.07),
        y: checklistY + Math.round(checklistCardH * 0.36) + index * Math.round(checklistCardH * 0.21),
        width: Math.round(checklistCardW * 0.86),
        text: `✓ ${item}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        fill: textColor,
      })
    )
  })

  spec.donts?.forEach((item: any, index: number) => {
    layers.push(
      createTextLayer({
        name: `dont item ${index + 1}`,
        x: mX + checklistCardW + Math.round(W * 0.02) + Math.round(checklistCardW * 0.07),
        y: checklistY + Math.round(checklistCardH * 0.36) + index * Math.round(checklistCardH * 0.21),
        width: Math.round(checklistCardW * 0.86),
        text: `✕ ${item}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        fill: textColor,
      })
    )
  })

  return finalizePage(page, layers)
}

function buildRulesPage(
  logo: BrandManualLogoAsset,
  palette: BrandManualPalette,
  spec: BrandManualSpec,
  pack: BrandManualStylePack,
  format: BrandManualCanvasFormat,
  manualPage: BrandManualPageSpec,
  title: string
) {
  const { page, W, H, mX, mY } = buildPageShell({
    title,
    background: mixHex(pack.pageBackground, palette.primary[0], 0.06),
    format,
  })

  const textColor = pack.isDark ? "#F5F5F5" : pack.textColor
  const subtleColor = pack.isDark ? "#A0A0A0" : pack.subtleTextColor
  const cardTop = Math.round(H * 0.27)
  const cardH = Math.round(H * 0.58)
  const cardW = Math.round(W * 0.37)
  const logoCardX = Math.round(W * 0.64)

  const layers: PhotoStudioLayer[] = [
    createTextLayer({
      name: "rules title",
      x: mX,
      y: mY,
      width: Math.round(W * 0.48),
      text: manualPage.title,
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.03 * pack.headingScale),
      fontWeight: "700",
      fill: textColor,
    }),
    createTextLayer({
      name: "rules paragraph",
      x: mX,
      y: Math.round(H * 0.155),
      width: Math.round(W * 0.44),
      height: Math.round(H * 0.08),
      text: spec.logoRules?.lockupGuidance ?? "",
      fontFamily: spec.fontPair.body,
      fontSize: Math.round(H * 0.011),
      lineHeight: 1.22,
      fill: subtleColor,
    }),
    createRectLayer({
      name: "rules do card",
      x: mX,
      y: cardTop,
      width: cardW,
      height: cardH,
      fill: pack.isDark ? "#19221D" : mixHex("#FFFFFF", palette.secondary[0], 0.16),
      radius: pack.cardRadius,
    }),
    createRectLayer({
      name: "rules dont card",
      x: mX + cardW + Math.round(W * 0.035),
      y: cardTop,
      width: cardW,
      height: cardH,
      fill: pack.isDark ? "#221B1B" : mixHex("#FFFFFF", palette.accent[0], 0.1),
      radius: pack.cardRadius,
    }),
    createTextLayer({
      name: "rules do title",
      x: mX + Math.round(cardW * 0.1),
      y: cardTop + Math.round(cardH * 0.09),
      width: Math.round(cardW * 0.7),
      text: "Do",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.026 * pack.headingScale),
      fontWeight: "700",
      fill: palette.primary[0],
    }),
    createTextLayer({
      name: "rules dont title",
      x: mX + cardW + Math.round(W * 0.035) + Math.round(cardW * 0.1),
      y: cardTop + Math.round(cardH * 0.09),
      width: Math.round(cardW * 0.7),
      text: "Don't",
      fontFamily: spec.fontPair.heading,
      fontSize: Math.round(H * 0.026 * pack.headingScale),
      fontWeight: "700",
      fill: palette.accent[0],
    }),
    createRectLayer({
      name: "rules logo anchor",
      x: logoCardX,
      y: Math.round(H * 0.085),
      width: Math.round(W * 0.25),
      height: Math.round(H * 0.12),
      fill: pack.isDark ? "#111111" : "#FFFFFF",
      radius: pack.cardRadius,
      stroke: pack.dividerColor,
      strokeWidth: 2,
    }),
    createImageLayer({
      name: "rules logo",
      x: logoCardX + Math.round(W * 0.035),
      y: Math.round(H * 0.11),
      boxWidth: Math.round(W * 0.18),
      boxHeight: Math.round(H * 0.065),
      asset: logo,
    }),
  ]

  spec.dos?.forEach((item, index) => {
    layers.push(
      createTextLayer({
        name: `rules do item ${index + 1}`,
        x: mX + Math.round(cardW * 0.1),
        y: cardTop + Math.round(cardH * 0.28) + index * Math.round(cardH * 0.18),
        width: Math.round(cardW * 0.78),
        text: `- ${item}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        fontWeight: "700",
        lineHeight: 1.16,
        fill: textColor,
      })
    )
  })

  spec.donts?.forEach((item, index) => {
    layers.push(
      createTextLayer({
        name: `rules dont item ${index + 1}`,
        x: mX + cardW + Math.round(W * 0.035) + Math.round(cardW * 0.1),
        y: cardTop + Math.round(cardH * 0.28) + index * Math.round(cardH * 0.18),
        width: Math.round(cardW * 0.78),
        text: `- ${item}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        fontWeight: "700",
        lineHeight: 1.16,
        fill: textColor,
      })
    )
  })

  return finalizePage(page, layers)
}

// ---------------------------------------------------------------------------
// Document builder
// ---------------------------------------------------------------------------

function pageHasLogo(page: PhotoStudioPage, logoPath: string) {
  return page.layers.order.some((layerId) => {
    const layer = page.layers.entities[layerId]
    return layer?.type === "image" && layer.workspacePath === logoPath
  })
}

function getImageLayerDebug(pages: PhotoStudioPage[]) {
  return pages.flatMap((page, pageIndex) =>
    page.layers.order.flatMap((layerId) => {
      const layer = page.layers.entities[layerId]
      if (layer?.type !== "image") return []
      return [
        {
          pageIndex,
          pageName: page.name,
          layerId,
          layerName: layer.name,
          workspacePath: layer.workspacePath,
          sourceKind: layer.sourceKind ?? "workspace",
          sourceUrl: layer.sourceUrl ?? null,
          tintColor: layer.tintColor ?? null,
          transform: layer.transform,
        },
      ]
    })
  )
}

function assertLogoUsage(
  logo: BrandManualLogoAsset,
  manualPages: BrandManualPageSpec[],
  pages: PhotoStudioPage[]
) {
  const logoLayerCount = pages.reduce(
    (count, page) => count + (pageHasLogo(page, logo.path) ? 1 : 0),
    0
  )
  if (logoLayerCount === 0) {
    throw new Error(
      `Brand manual renderer produced no logo image layers for ${logo.path}.`
    )
  }

  manualPages.forEach((manualPage, index) => {
    if (manualPage.type !== "cover" && manualPage.type !== "logo") return
    const renderedPage = pages[index]
    if (!renderedPage || !pageHasLogo(renderedPage, logo.path)) {
      throw new Error(
        `Brand manual ${manualPage.type} page "${manualPage.title}" did not include the logo ${logo.path}.`
      )
    }
  })
}

function buildBrandManualDocument(params: {
  documentName: string
  logo: BrandManualLogoAsset
  palette: BrandManualPalette
  spec: BrandManualSpec
  templateStyle?: TemplateStyleId
  warnings: string[]
}): BuiltBrandManualDocument {
  const pack = brandManualStylePacks[params.spec.stylePack]
  const format: BrandManualCanvasFormat = SUPPORTED_CANVAS_FORMATS.includes(
    params.spec.canvasFormat as BrandManualCanvasFormat
  )
    ? params.spec.canvasFormat
    : "print-a4-portrait"

  const pageTitles = params.spec.pages.map((page) => page.title)
  const timestamp = nowIso()
  const documentId = crypto.randomUUID()

  const pages = params.spec.pages.map((manualPage) => {
    const template = getTemplateById(manualPage.template, params.templateStyle)
    if (template && "slots" in manualPage && manualPage.slots) {
      const isCover = manualPage.type === "cover"
      const { page, W, H, mX, mY } = buildPageShell({
        title: manualPage.title,
        background: isCover 
          ? pack.canvasBackground 
          : (manualPage.type === "logo" 
              ? mixHex(pack.pageBackground, params.palette.primary[0], 0.05)
              : pack.pageBackground),
        format,
      })

      const layers = template.compileToPhotoStudio({
        slots: (manualPage as any).slots,
        canvas: page.canvas,
        dimensions: { W, H, mX, mY },
        theme: pack,
        palette: params.palette,
        assets: { logo: params.logo },
        spec: {
          title: params.spec.title,
          fontPair: params.spec.fontPair,
        }
      })
      return finalizePage(page, layers)
    }

    switch (manualPage.type) {
      case "cover":
        return buildCoverPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "essence":
        return buildEssencePage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "logo":
        return buildLogoPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "color":
        return buildColorPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "typography":
        return buildTypographyPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "composition":
        return buildCompositionPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "applications":
        return buildApplicationsPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
      case "rules":
        return buildRulesPage(
          params.logo,
          params.palette,
          params.spec,
          pack,
          format,
          manualPage,
          manualPage.title
        )
    }
  })

  assertLogoUsage(params.logo, params.spec.pages, pages)
  const imageLayerDebug = getImageLayerDebug(pages)

  const document: PhotoStudioDocument = {
    id: documentId,
    version: 7,
    name: params.documentName,
    sourcePaths: [params.logo.path],
    pages,
    activePageId: pages[0].id,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const warnings = [...params.warnings]
  if (!params.logo.isSvg) {
    warnings.push(
      "Raster logo detected: monochrome logo variants were skipped on the logo page."
    )
  }
  if (format !== params.spec.canvasFormat) {
    warnings.push(
      `Canvas format "${params.spec.canvasFormat}" is not supported; fell back to print-a4-portrait.`
    )
  }

  console.info("[brand-manual] renderer:document", {
    documentId,
    documentName: params.documentName,
    logoPath: params.logo.path,
    logoDimensions: {
      width: params.logo.width,
      height: params.logo.height,
      isSvg: params.logo.isSvg,
    },
    pageCount: pages.length,
    pageTitles,
    imageLayerCount: imageLayerDebug.length,
    logoLayerCount: imageLayerDebug.filter(
      (layer) => layer.workspacePath === params.logo.path
    ).length,
    imageLayers: imageLayerDebug,
  })

  return { document, pageTitles, warnings }
}

// ---------------------------------------------------------------------------
// Logo asset resolver
// ---------------------------------------------------------------------------

async function resolveLogoAsset(
  filesystem: WorkspaceFilesystem,
  logoPath: string
): Promise<BrandManualLogoAsset> {
  const exists = await filesystem.exists(logoPath)
  if (!exists) {
    throw new Error(`Logo file not found: ${logoPath}`)
  }

  const ext = path.posix.extname(logoPath).toLowerCase()
  const isSvg = ext === ".svg"
  const logoBuffer = Buffer.from(await filesystem.readFile(logoPath))

  try {
    const metadata = await sharp(logoBuffer, { failOn: "none" }).metadata()
    return {
      path: logoPath,
      width: Math.max(1, metadata.width ?? 1000),
      height: Math.max(1, metadata.height ?? 1000),
      isSvg,
    }
  } catch {
    return { path: logoPath, width: 1000, height: 1000, isSvg }
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function persistBrandManualDocument(
  params: PersistBrandManualDocumentParams
) {
  const logo = await resolveLogoAsset(params.filesystem, params.logoPath)
  const built = buildBrandManualDocument({
    documentName: params.documentName,
    logo,
    palette: params.palette,
    spec: params.spec,
    templateStyle: params.templateStyle,
    warnings: params.warnings,
  })
  const saved = await writePhotoStudioDocument(params.filesystem, built.document)
  const editorUrl = params.projectId
    ? `/dashboard/${params.projectId}/studio/editor?doc=${saved.id}`
    : `?doc=${saved.id}`

  console.info("[brand-manual] renderer:saved", {
    documentId: saved.id,
    outputPath: getPhotoStudioDocumentPath(saved.id),
    editorUrl,
    sourcePaths: saved.sourcePaths,
    activePageId: saved.activePageId,
  })

  return {
    success: true as const,
    documentId: saved.id,
    documentName: saved.name,
    outputPath: getPhotoStudioDocumentPath(saved.id),
    editorUrl,
    pageCount: saved.pages.length,
    pageTitles: built.pageTitles,
    referenceIds: params.referenceIds,
    warnings: built.warnings,
    document: saved,
  }
}

export { buildBrandManualDocument }
