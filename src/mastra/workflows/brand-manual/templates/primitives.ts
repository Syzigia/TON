import type {
  PhotoStudioImageLayer,
  PhotoStudioShapeLayer,
  PhotoStudioTextLayer,
} from "@/types/photo-studio"
import type { BrandManualLogoAsset } from "./types"
import { createDefaultPhotoStudioAdjustments } from "@/lib/photo-studio-shared"

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function hexToRgb(hex: string) {
  const normalized = hex.replace(/^#/, "")
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  }
}

export function rgbToHex(rgb: { r: number; g: number; b: number }) {
  return `#${[rgb.r, rgb.g, rgb.b]
    .map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

export function mixHex(left: string, right: string, ratio: number) {
  const a = hexToRgb(left)
  const b = hexToRgb(right)
  const normalized = clamp(ratio, 0, 1)
  return rgbToHex({
    r: a.r + (b.r - a.r) * normalized,
    g: a.g + (b.g - a.g) * normalized,
    b: a.b + (b.b - a.b) * normalized,
  })
}

export function layerBase(name: string, x: number, y: number, width: number, height: number) {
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

export function createTextLayer(params: {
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

export function createRectLayer(params: {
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

export function createLineLayer(params: {
  name: string
  x: number
  y: number
  width?: number
  height?: number
  stroke: string
  strokeWidth?: number
}): PhotoStudioShapeLayer {
  return {
    ...layerBase(params.name, params.x, params.y, params.width ?? params.strokeWidth ?? 2, params.height ?? params.strokeWidth ?? 2),
    type: "shape",
    shape: "line",
    fill: params.stroke,
    fillOpacity: 100,
    stroke: params.stroke,
    strokeWidth: params.strokeWidth ?? 3,
  }
}

export function createImageLayer(params: {
  name: string
  x: number
  y: number
  boxWidth: number
  boxHeight: number
  asset: BrandManualLogoAsset
  tintColor?: string | null
  opacity?: number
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
    opacity: params.opacity ?? 100,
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
