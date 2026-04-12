import type { Canvas as FabricCanvas, FabricObject, TFiller } from "fabric"

import { buildProjectImageUrl } from "@/lib/project-image-url"
import {
  createDefaultPhotoStudioAdjustments,
  normalizePhotoStudioFrameImage,
  normalizePhotoStudioImageMask,
} from "@/lib/photo-studio-shared"
import type {
  PhotoStudioBlendMode,
  PhotoStudioFrameLayer,
  PhotoStudioFrameImage,
  PhotoStudioImageAttribution,
  PhotoStudioImageLayer,
  PhotoStudioLayer,
  PhotoStudioPage,
  PhotoStudioShapeKind,
  PhotoStudioShapeLayer,
} from "@/types/photo-studio"

export type PhotoStudioFabricModule = typeof import("fabric")

export type PhotoStudioRuntimeObject = FabricObject & {
  photoStudioLayerId?: string
  photoStudioLayerType?: PhotoStudioLayer["type"]
  photoStudioLayerName?: string
  photoStudioWorkspacePath?: string
  photoStudioSourceKind?: PhotoStudioImageLayer["sourceKind"]
  photoStudioSourceUrl?: string | null
  photoStudioAttribution?: PhotoStudioImageAttribution | null
  photoStudioTintColor?: string | null
  photoStudioShapeKind?: PhotoStudioShapeKind
  photoStudioAdjustments?: PhotoStudioImageLayer["adjustments"]
  photoStudioCrop?: PhotoStudioImageLayer["crop"]
  photoStudioMask?: PhotoStudioImageLayer["mask"]
  photoStudioMaskId?: string | null
  photoStudioFrameFill?: string | null
  photoStudioFrameImage?: PhotoStudioFrameImage | null
  photoStudioFrameSource?: CanvasImageSource | null
}

export type PhotoStudioFabricFontStyle = "" | "normal" | "italic" | "oblique"

export function normalizeFabricFontStyle(
  value: unknown
): PhotoStudioFabricFontStyle {
  return value === "" ||
    value === "normal" ||
    value === "italic" ||
    value === "oblique"
    ? value
    : "normal"
}

export const PHOTO_STUDIO_WORKSPACE_NAME = "__photo_studio_workspace__"

type NamedFabricObject = FabricObject & {
  name?: string
}

type FilterBackend = {
  Brightness?: new (options: { brightness: number }) => unknown
  Contrast?: new (options: { contrast: number }) => unknown
  Saturation?: new (options: { saturation: number }) => unknown
  Blur?: new (options: { blur: number }) => unknown
  Grayscale?: new () => unknown
  Sepia?: new () => unknown
  Invert?: new () => unknown
}

type FilterAwareFabricModule = PhotoStudioFabricModule & {
  filters?: FilterBackend
  Image?: { filters?: FilterBackend }
  FabricImage?: { filters?: FilterBackend }
}

type FilterableRuntimeObject = PhotoStudioRuntimeObject & {
  filters?: unknown[]
  applyFilters?: () => void
}

type GroupRuntimeObject = PhotoStudioRuntimeObject & {
  getObjects?: () => PhotoStudioRuntimeObject[]
}

type EditableTextRuntimeObject = PhotoStudioRuntimeObject & {
  enterEditing?: () => void
  text?: string
  fontFamily?: string
  fontSize?: number
  fontWeight?: string | number
  fontStyle?: string
  textAlign?: "left" | "center" | "right" | "justify"
  lineHeight?: number
  charSpacing?: number
}

type RadiusRuntimeObject = PhotoStudioRuntimeObject & {
  rx?: number
}

type CropRuntimeObject = PhotoStudioRuntimeObject & {
  cropX?: number
  cropY?: number
}

type PatternLikeFabricModule = PhotoStudioFabricModule & {
  Pattern: new (options: {
    source: CanvasImageSource
    offsetX?: number
    offsetY?: number
    patternTransform?: [number, number, number, number, number, number]
  }) => unknown
}

type SvgCapableFabricModule = PhotoStudioFabricModule & {
  util: PhotoStudioFabricModule["util"] & {
    groupSVGElements?: (
      elements: FabricObject[],
      options?: Record<string, unknown>
    ) => FabricObject
  }
}

type FillAwareRuntimeObject = PhotoStudioRuntimeObject & {
  fill?: unknown
  strokeDashArray?: number[] | null
}

type PathRuntimeObject = PhotoStudioRuntimeObject & {
  path?: (string | number)[][]
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function buildWorkspaceClipRect(
  fabricModule: PhotoStudioFabricModule,
  workspace: ReturnType<typeof findWorkspaceRect>
) {
  if (!workspace) {
    return undefined
  }

  return new fabricModule.Rect({
    left: workspace.left,
    top: workspace.top,
    originX: "left",
    originY: "top",
    width: workspace.width,
    height: workspace.height,
    absolutePositioned: true,
  })
}

function getImageMaskBaseDimensions(object: PhotoStudioRuntimeObject) {
  return {
    width: Math.max(1, Number(object.width) || 1),
    height: Math.max(1, Number(object.height) || 1),
  }
}

function buildClipPathPolygonPoints(
  points: NonNullable<PhotoStudioImageLayer["mask"]>["points"],
  width: number,
  height: number
) {
  if (!points?.length) {
    return null
  }

  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const sourceWidth = Math.max(1, maxX - minX)
  const sourceHeight = Math.max(1, maxY - minY)

  return points.map((point) => ({
    x: ((point.x - minX) / sourceWidth) * width,
    y: ((point.y - minY) / sourceHeight) * height,
  }))
}

function buildStarClipPathPoints(width: number, height: number) {
  const centerX = width / 2
  const centerY = height / 2
  const outerRadius = Math.min(width, height) / 2
  const innerRadius = outerRadius * 0.45
  const points: Array<{ x: number; y: number }> = []

  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius
    const angle = (-90 + index * 36) * (Math.PI / 180)
    points.push({
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
    })
  }

  return points
}

function createImageMaskClipPath(params: {
  fabricModule: PhotoStudioFabricModule
  object: PhotoStudioRuntimeObject
  mask: NonNullable<PhotoStudioImageLayer["mask"]>
}) {
  const { fabricModule, object, mask } = params
  const { width, height } = getImageMaskBaseDimensions(object)
  const common = {
    absolutePositioned: false,
    evented: false,
    selectable: false,
    objectCaching: false,
    excludeFromExport: true,
  }

  if (mask.shape === "rect") {
    return new fabricModule.Rect({
      left: -width / 2,
      top: -height / 2,
      width,
      height,
      ...common,
    })
  }

  if (mask.shape === "rounded-rect") {
    const defaultRadius = Math.max(
      12,
      Math.min(
        Math.round(Math.min(width, height) * 0.12),
        Math.min(width, height) / 2
      )
    )
    const cornerRadius = Math.min(
      Math.max(0, mask.cornerRadius ?? defaultRadius),
      Math.min(width, height) / 2
    )
    return new fabricModule.Rect({
      left: -width / 2,
      top: -height / 2,
      width,
      height,
      rx: cornerRadius,
      ry: cornerRadius,
      ...common,
    })
  }

  if (mask.shape === "circle") {
    const radius = Math.min(width, height) / 2
    return new fabricModule.Circle({
      left: -radius,
      top: -radius,
      radius,
      ...common,
    })
  }

  if (mask.shape === "ellipse") {
    const rx = width / 2
    const ry = height / 2
    return new fabricModule.Ellipse({
      left: -rx,
      top: -ry,
      rx,
      ry,
      ...common,
    })
  }

  if (mask.shape === "triangle") {
    return new fabricModule.Triangle({
      left: -width / 2,
      top: -height / 2,
      width,
      height,
      ...common,
    })
  }

  if (mask.shape === "diamond") {
    return new fabricModule.Polygon(
      [
        { x: width / 2, y: 0 },
        { x: width, y: height / 2 },
        { x: width / 2, y: height },
        { x: 0, y: height / 2 },
      ],
      {
        left: -width / 2,
        top: -height / 2,
        ...common,
      }
    )
  }

  if (mask.shape === "star") {
    return new fabricModule.Polygon(buildStarClipPathPoints(width, height), {
      left: -width / 2,
      top: -height / 2,
      ...common,
    })
  }

  if (mask.shape === "polygon") {
    const points = buildClipPathPolygonPoints(mask.points, width, height)
    if (!points || points.length < 3) {
      return null
    }

    return new fabricModule.Polygon(points, {
      left: -width / 2,
      top: -height / 2,
      ...common,
    })
  }

  return null
}

export function parseCssGradientToFabric(
  fabricModule: PhotoStudioFabricModule,
  cssString: string
): string | TFiller {
  if (typeof cssString !== "string" || !cssString.includes("gradient(")) {
    return cssString
  }

  try {
    const isRadial = cssString.startsWith("radial-gradient")
    const contentMatch = cssString.match(/gradient\((.*)\)/)
    if (!contentMatch) return cssString

    // Split by comma, ignoring commas inside rgba() or hsl()
    const parts = contentMatch[1].split(/,(?![^(]*\))/)
    if (parts.length < 2) return cssString

    let angleDegrees = 180
    let startIndex = 0

    if (!isRadial) {
      if (parts[0].includes("deg")) {
        angleDegrees = parseFloat(parts[0])
        startIndex = 1
      }
    } else {
      if (parts[0].includes("circle") || parts[0].includes("at ")) {
        startIndex = 1
      }
    }

    const colorStops: { offset: number; color: string }[] = []
    for (let i = startIndex; i < parts.length; i++) {
      const part = parts[i].trim()
      const match = part.match(
        /(rgba?\([^)]+\)|#[0-9a-fA-F]+|[a-zA-Z]+)\s+(\d+(?:\.\d+)?)%?/
      )
      if (match) {
        colorStops.push({
          color: match[1],
          offset: parseFloat(match[2]) / 100,
        })
      }
    }

    if (colorStops.length === 0) return cssString

    if (isRadial) {
      return new fabricModule.Gradient({
        type: "radial",
        gradientUnits: "percentage",
        coords: {
          r1: 0,
          r2: 0.5,
          x1: 0.5,
          y1: 0.5,
          x2: 0.5,
          y2: 0.5,
        },
        colorStops,
      })
    }

    const angleRad = (angleDegrees - 90) * (Math.PI / 180)
    const cx = 0.5
    const cy = 0.5
    // Very simple percentage mapping, good enough for most linear gradients in the picker
    const x1 = cx - Math.cos(angleRad) * 0.5
    const y1 = cy - Math.sin(angleRad) * 0.5
    const x2 = cx + Math.cos(angleRad) * 0.5
    const y2 = cy + Math.sin(angleRad) * 0.5

    return new fabricModule.Gradient({
      type: "linear",
      gradientUnits: "percentage",
      coords: { x1, y1, x2, y2 },
      colorStops,
    })
  } catch (e) {
    console.error("Failed to parse CSS gradient", e)
    return cssString
  }
}

function toFiniteNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function normalizeAngle(angle: number) {
  const mod = angle % 360
  return mod < 0 ? mod + 360 : mod
}

function formatGradientStopColor(color: unknown) {
  if (typeof color !== "string") {
    return "#000000"
  }
  return color
}

export function serializeFabricGradientToCss(fill: unknown): string | null {
  if (!fill || typeof fill !== "object") {
    return null
  }

  const gradient = fill as {
    type?: string
    coords?: {
      x1?: number
      y1?: number
      x2?: number
      y2?: number
    }
    colorStops?: Array<{ offset?: number; color?: string }>
  }

  const stops = Array.isArray(gradient.colorStops)
    ? gradient.colorStops
        .map((stop) => ({
          color: formatGradientStopColor(stop?.color),
          offset: clamp(toFiniteNumber(stop?.offset, 0), 0, 1),
        }))
        .sort((left, right) => left.offset - right.offset)
    : []

  if (!stops.length) {
    return null
  }

  const renderedStops = stops
    .map((stop) => `${stop.color} ${Math.round(stop.offset * 100)}%`)
    .join(", ")

  if (gradient.type === "radial") {
    return `radial-gradient(circle, ${renderedStops})`
  }

  const x1 = toFiniteNumber(gradient.coords?.x1, 0)
  const y1 = toFiniteNumber(gradient.coords?.y1, 0.5)
  const x2 = toFiniteNumber(gradient.coords?.x2, 1)
  const y2 = toFiniteNumber(gradient.coords?.y2, 0.5)
  const dx = x2 - x1
  const dy = y2 - y1
  const angle = normalizeAngle((Math.atan2(dy, dx) * 180) / Math.PI + 90)

  return `linear-gradient(${Math.round(angle)}deg, ${renderedStops})`
}

export function applyImageMaskToObject(params: {
  fabricModule: PhotoStudioFabricModule
  object: PhotoStudioRuntimeObject
  mask: PhotoStudioImageLayer["mask"] | null | undefined
}) {
  const normalizedMask = normalizePhotoStudioImageMask(params.mask)
  params.object.photoStudioMask = normalizedMask

  if (!normalizedMask) {
    params.object.set({ clipPath: undefined })
    return
  }

  const clipPath = createImageMaskClipPath({
    fabricModule: params.fabricModule,
    object: params.object,
    mask: normalizedMask,
  })

  params.object.set({
    clipPath: clipPath ?? undefined,
  })
}

function getFrameSourceDimensions(source: CanvasImageSource) {
  if (source instanceof HTMLImageElement) {
    return {
      width: Math.max(1, source.naturalWidth || source.width || 1),
      height: Math.max(1, source.naturalHeight || source.height || 1),
    }
  }

  if (source instanceof HTMLCanvasElement) {
    return {
      width: Math.max(1, source.width || 1),
      height: Math.max(1, source.height || 1),
    }
  }

  return {
    width: Math.max(1, (source as { width?: number }).width || 1),
    height: Math.max(1, (source as { height?: number }).height || 1),
  }
}

function resolveFrameImageLayout(params: {
  object: PhotoStudioRuntimeObject
  source: CanvasImageSource
  frameImage?: PhotoStudioFrameImage | null
}) {
  const objectWidth = Math.max(1, Number(params.object.width) || 1)
  const objectHeight = Math.max(1, Number(params.object.height) || 1)
  const { width: sourceWidth, height: sourceHeight } = getFrameSourceDimensions(
    params.source
  )
  const coverScale = Math.max(
    objectWidth / sourceWidth,
    objectHeight / sourceHeight
  )
  const normalizedFrameImage = normalizePhotoStudioFrameImage(params.frameImage)
  const zoom = Math.max(1, normalizedFrameImage?.zoom ?? 1)
  const scale = coverScale * zoom
  const renderedWidth = sourceWidth * scale
  const renderedHeight = sourceHeight * scale
  const defaultOffsetX = (objectWidth - renderedWidth) / 2
  const defaultOffsetY = (objectHeight - renderedHeight) / 2
  const minOffsetX = objectWidth - renderedWidth
  const minOffsetY = objectHeight - renderedHeight
  const offsetX = clamp(
    normalizedFrameImage?.offsetX ?? defaultOffsetX,
    minOffsetX,
    0
  )
  const offsetY = clamp(
    normalizedFrameImage?.offsetY ?? defaultOffsetY,
    minOffsetY,
    0
  )

  return {
    scale,
    zoom,
    offsetX,
    offsetY,
  }
}

export function applyFramePatternSourceToObject(params: {
  fabricModule: PhotoStudioFabricModule
  object: PhotoStudioRuntimeObject
  source: CanvasImageSource
  frameImage?: PhotoStudioFrameImage | null
}) {
  const layout = resolveFrameImageLayout({
    object: params.object,
    source: params.source,
    frameImage: params.frameImage,
  })
  const patternModule = params.fabricModule as PatternLikeFabricModule
  const pattern = new patternModule.Pattern({
    source: params.source,
    offsetX: layout.offsetX,
    offsetY: layout.offsetY,
    patternTransform: [layout.scale, 0, 0, layout.scale, 0, 0],
  })
  const fillObject = params.object as FillAwareRuntimeObject

  params.object.photoStudioFrameImage = {
    zoom: layout.zoom,
    offsetX: layout.offsetX,
    offsetY: layout.offsetY,
  }
  params.object.photoStudioFrameSource = params.source
  params.object.set({
    fill: pattern,
    strokeDashArray: null,
  })
  fillObject.fill = pattern
  fillObject.strokeDashArray = null
}

export function clearFrameImageFromObject(object: PhotoStudioRuntimeObject) {
  const fillObject = object as FillAwareRuntimeObject
  const fallbackFill = object.photoStudioFrameFill ?? "#e7ded0"
  object.photoStudioWorkspacePath = ""
  object.photoStudioSourceKind = "workspace"
  object.photoStudioSourceUrl = null
  object.photoStudioAttribution = null
  object.photoStudioFrameImage = null
  object.photoStudioFrameSource = null

  object.set({
    fill: fallbackFill,
    strokeDashArray: [10, 8],
  })
  fillObject.fill = fallbackFill
  fillObject.strokeDashArray = [10, 8]
}

export async function applyFrameImageToObject(params: {
  fabricModule: PhotoStudioFabricModule
  object: PhotoStudioRuntimeObject
  projectId: string
  workspacePath: string
  sourceUrl?: string | null
  version?: string | null
  frameImage?: PhotoStudioFrameImage | null
}) {
  const imageObject = await loadPhotoStudioImageObject({
    fabricModule: params.fabricModule,
    projectId: params.projectId,
    workspacePath: params.workspacePath,
    sourceUrl: params.sourceUrl ?? null,
    version: params.version,
  })
  const source = (
    imageObject as {
      getElement?: () => CanvasImageSource | undefined
    }
  ).getElement?.()

  if (!source) {
    clearFrameImageFromObject(params.object)
    return
  }

  applyFramePatternSourceToObject({
    fabricModule: params.fabricModule,
    object: params.object,
    source,
    frameImage: params.frameImage ?? null,
  })
}

export function updateFrameImageOnObject(params: {
  fabricModule: PhotoStudioFabricModule
  object: PhotoStudioRuntimeObject
  frameImage: Partial<PhotoStudioFrameImage>
}) {
  if (!params.object.photoStudioFrameSource) {
    return
  }

  applyFramePatternSourceToObject({
    fabricModule: params.fabricModule,
    object: params.object,
    source: params.object.photoStudioFrameSource,
    frameImage: {
      ...(params.object.photoStudioFrameImage ?? {
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }),
      ...params.frameImage,
    },
  })
}

function applyShadow(
  fabricModule: PhotoStudioFabricModule,
  object: PhotoStudioRuntimeObject,
  shadow: PhotoStudioLayer["shadow"]
) {
  if (!shadow) {
    object.set({ shadow: undefined })
    return
  }

  object.set({
    shadow: new fabricModule.Shadow({
      color: shadow.color,
      blur: shadow.blur,
      offsetX: shadow.offsetX,
      offsetY: shadow.offsetY,
    }),
  })
}

function getFiltersApi(fabricModule: PhotoStudioFabricModule) {
  const filterModule = fabricModule as FilterAwareFabricModule
  return (
    filterModule.filters ??
    filterModule.Image?.filters ??
    filterModule.FabricImage?.filters
  )
}

export function isTextObjectType(type?: string) {
  // Fabric 6 used "i-text"; Fabric 7 lowercases all types so it becomes "itext"
  return (
    type === "text" ||
    type === "i-text" ||
    type === "itext" ||
    type === "textbox"
  )
}

export function blendModeToCompositeOperation(mode: PhotoStudioBlendMode) {
  return mode === "normal" ? "source-over" : mode
}

export function compositeOperationToBlendMode(
  mode: string | undefined
): PhotoStudioBlendMode {
  if (!mode || mode === "source-over") {
    return "normal"
  }

  return mode as PhotoStudioBlendMode
}

export function createWorkspaceRect(
  fabricModule: PhotoStudioFabricModule,
  page: PhotoStudioPage
) {
  return new fabricModule.Rect({
    name: PHOTO_STUDIO_WORKSPACE_NAME,
    left: 0,
    top: 0,
    originX: "left",
    originY: "top",
    width: page.canvas.width,
    height: page.canvas.height,
    fill: parseCssGradientToFabric(fabricModule, page.canvas.background),
    selectable: false,
    evented: false,
    hasControls: false,
    hasBorders: false,
    shadow: new fabricModule.Shadow({
      color: "rgba(0,0,0,0.25)",
      blur: 50,
      offsetX: 0,
      offsetY: 25,
    }),
    rx: 0,
    ry: 0,
  }) as PhotoStudioRuntimeObject
}

export function isWorkspaceObject(object: FabricObject | undefined | null) {
  return Boolean(
    object && (object as NamedFabricObject).name === PHOTO_STUDIO_WORKSPACE_NAME
  )
}

export function findWorkspaceRect(canvas: FabricCanvas | null) {
  if (!canvas) {
    return null
  }

  return (
    (canvas.getObjects().find((candidate) => isWorkspaceObject(candidate)) as
      | PhotoStudioRuntimeObject
      | undefined) ?? null
  )
}

export function findCanvasObjectByLayerId(
  canvas: FabricCanvas,
  layerId: string
): PhotoStudioRuntimeObject | null {
  return (
    (canvas.getObjects().find((candidate) => {
      return (
        (candidate as PhotoStudioRuntimeObject).photoStudioLayerId === layerId
      )
    }) as PhotoStudioRuntimeObject | undefined) ?? null
  )
}

export function getCanvasSelectionLayerIds(canvas: FabricCanvas | null) {
  if (!canvas) {
    return []
  }

  const activeObject = canvas.getActiveObject() as
    | PhotoStudioRuntimeObject
    | undefined
  if (!activeObject) {
    return []
  }

  // Fabric 6: "activeSelection" (camelCase), Fabric 7: "activeselection" (all lowercase)
  if (
    activeObject.type === "activeSelection" ||
    activeObject.type === "activeselection"
  ) {
    return (
      ((activeObject as GroupRuntimeObject).getObjects?.() ??
        []) as PhotoStudioRuntimeObject[]
    )
      .map((object: PhotoStudioRuntimeObject) => object.photoStudioLayerId)
      .filter(Boolean) as string[]
  }

  return activeObject.photoStudioLayerId
    ? [activeObject.photoStudioLayerId]
    : []
}

export function getPhotoStudioWorkspaceSourceUrl(
  projectId: string,
  workspacePath: string,
  version?: string | null
) {
  return buildProjectImageUrl(projectId, workspacePath, {
    mode: "source",
    version,
  })
}

export function isPhotoStudioSvgAsset(workspacePath: string) {
  return workspacePath.trim().toLowerCase().endsWith(".svg")
}

function decodeSvgDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:image\/svg\+xml(?:;[^,]*)?,(.*)$/i)
  if (!match) {
    return null
  }

  const payload = match[1] ?? ""
  if (/;base64,/i.test(dataUrl)) {
    return atob(payload)
  }

  return decodeURIComponent(payload)
}

function tintSvgMarkup(svg: string, color: string) {
  const parser = new DOMParser()
  const document = parser.parseFromString(svg, "image/svg+xml")
  const root = document.documentElement

  root.setAttribute("color", color)
  root.style.color = color

  const elements = [root, ...Array.from(root.querySelectorAll("*"))]
  for (const element of elements) {
    if (element.tagName.toLowerCase() === "style") {
      element.textContent = (element.textContent ?? "")
        .replace(
          /fill:\s*(?!none\b|url\(|currentColor\b)[^;}]+/gi,
          `fill:${color}`
        )
        .replace(
          /stroke:\s*(?!none\b|url\(|currentColor\b)[^;}]+/gi,
          `stroke:${color}`
        )
      continue
    }

    const fill = element.getAttribute("fill")
    if (
      fill &&
      fill !== "none" &&
      !fill.startsWith("url(") &&
      fill !== "currentColor"
    ) {
      element.setAttribute("fill", color)
    }

    const stroke = element.getAttribute("stroke")
    if (
      stroke &&
      stroke !== "none" &&
      !stroke.startsWith("url(") &&
      stroke !== "currentColor"
    ) {
      element.setAttribute("stroke", color)
    }

    const style = element.getAttribute("style")
    if (style) {
      const nextStyle = style
        .replace(
          /fill:\s*(?!none\b|url\(|currentColor\b)[^;]+/gi,
          `fill:${color}`
        )
        .replace(
          /stroke:\s*(?!none\b|url\(|currentColor\b)[^;]+/gi,
          `stroke:${color}`
        )

      if (nextStyle !== style) {
        element.setAttribute("style", nextStyle)
      }
    }
  }

  return new XMLSerializer().serializeToString(document)
}

async function loadSvgMarkupFromSource(sourceUrl: string) {
  if (sourceUrl.startsWith("data:image/svg+xml")) {
    const decoded = decodeSvgDataUrl(sourceUrl)
    if (decoded) {
      return decoded
    }
  }

  const response = await fetch(sourceUrl, {
    cache: "no-store",
  })
  if (!response.ok) {
    throw new Error(
      `SVG source fetch failed with HTTP ${response.status} ${response.statusText}`
    )
  }

  const svg = await response.text()
  if (!svg.includes("<svg")) {
    throw new Error("SVG source response did not include SVG markup.")
  }

  return svg
}

async function loadPhotoStudioSvgObject(params: {
  fabricModule: PhotoStudioFabricModule
  sourceUrl: string
  tintColor?: string | null
}) {
  const fabricModule = params.fabricModule as SvgCapableFabricModule
  const groupSVGElements = fabricModule.util.groupSVGElements
  if (!groupSVGElements) {
    throw new Error("Fabric SVG grouping is not available.")
  }

  const sourceSvg = await loadSvgMarkupFromSource(params.sourceUrl)
  const svg = params.tintColor
    ? tintSvgMarkup(sourceSvg, params.tintColor)
    : sourceSvg
  const parsed = await fabricModule.loadSVGFromString(svg, undefined, {
    crossOrigin: "anonymous",
  })
  const objects = parsed.objects.filter(Boolean) as FabricObject[]
  if (!objects.length) {
    throw new Error("Fabric did not parse any SVG objects.")
  }

  const object = groupSVGElements(
    objects,
    parsed.options
  ) as PhotoStudioRuntimeObject
  object.set({
    objectCaching: false,
  })

  return object
}

export async function resolvePhotoStudioImageSource(params: {
  projectId: string
  workspacePath: string
  sourceUrl?: string | null
  version?: string | null
  tintColor?: string | null
}) {
  const sourceUrl =
    typeof params.sourceUrl === "string" && params.sourceUrl.trim().length > 0
      ? params.sourceUrl
      : getPhotoStudioWorkspaceSourceUrl(
          params.projectId,
          params.workspacePath,
          params.version
        )

  if (process.env.NODE_ENV === "development") {
    console.info("[photo-studio] image:resolve-source", {
      projectId: params.projectId,
      workspacePath: params.workspacePath,
      sourceUrl,
      tintColor: params.tintColor ?? null,
      isSvg: isPhotoStudioSvgAsset(params.workspacePath),
    })
  }

  if (!params.tintColor || !isPhotoStudioSvgAsset(params.workspacePath)) {
    return sourceUrl
  }

  const response = await fetch(sourceUrl, {
    cache: "no-store",
  })
  if (!response.ok) {
    console.warn("[photo-studio] image:tint-fetch-failed", {
      workspacePath: params.workspacePath,
      sourceUrl,
      status: response.status,
      statusText: response.statusText,
    })
    return sourceUrl
  }

  const svg = await response.text()
  if (!svg.includes("<svg")) {
    return sourceUrl
  }

  const tinted = tintSvgMarkup(svg, params.tintColor)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tinted)}`
}

export async function loadPhotoStudioImageObject(params: {
  fabricModule: PhotoStudioFabricModule
  projectId: string
  workspacePath: string
  sourceUrl?: string | null
  version?: string | null
  tintColor?: string | null
}) {
  const sourceUrl = await resolvePhotoStudioImageSource({
    projectId: params.projectId,
    workspacePath: params.workspacePath,
    sourceUrl: params.sourceUrl,
    version: params.version,
    tintColor: params.tintColor,
  })

  if (isPhotoStudioSvgAsset(params.workspacePath)) {
    try {
      return await loadPhotoStudioSvgObject({
        fabricModule: params.fabricModule,
        sourceUrl,
        tintColor: params.tintColor,
      })
    } catch (error) {
      console.warn("[photo-studio] image:svg-parse-failed", {
        workspacePath: params.workspacePath,
        sourceUrl,
        error,
      })
    }
  }

  return (await params.fabricModule.FabricImage.fromURL(
    sourceUrl,
    { crossOrigin: "anonymous" },
    { objectCaching: false }
  )) as PhotoStudioRuntimeObject
}

export function applyImageAdjustmentsToObject(
  fabricModule: PhotoStudioFabricModule,
  object: PhotoStudioRuntimeObject,
  adjustments: PhotoStudioImageLayer["adjustments"]
) {
  const filtersApi = getFiltersApi(fabricModule)
  if (!filtersApi) {
    return
  }

  const filters: unknown[] = []

  if (adjustments.brightness !== 0 && filtersApi.Brightness) {
    filters.push(
      new filtersApi.Brightness({
        brightness: clamp(adjustments.brightness / 100, -1, 1),
      })
    )
  }

  if (adjustments.contrast !== 0 && filtersApi.Contrast) {
    filters.push(
      new filtersApi.Contrast({
        contrast: clamp(adjustments.contrast / 100, -1, 1),
      })
    )
  }

  if (adjustments.saturation !== 0 && filtersApi.Saturation) {
    filters.push(
      new filtersApi.Saturation({
        saturation: clamp(adjustments.saturation / 100, -1, 1),
      })
    )
  }

  if (adjustments.blur > 0 && filtersApi.Blur) {
    filters.push(
      new filtersApi.Blur({
        blur: clamp(adjustments.blur / 100, 0, 1),
      })
    )
  }

  if (adjustments.grayscale && filtersApi.Grayscale) {
    filters.push(new filtersApi.Grayscale())
  }

  if (adjustments.sepia && filtersApi.Sepia) {
    filters.push(new filtersApi.Sepia())
  }

  if (adjustments.invert && filtersApi.Invert) {
    filters.push(new filtersApi.Invert())
  }

  const filterableObject = object as FilterableRuntimeObject
  filterableObject.filters = filters
  filterableObject.applyFilters?.()
}

function applyCommonObjectState(
  fabricModule: PhotoStudioFabricModule,
  object: PhotoStudioRuntimeObject,
  layer: PhotoStudioLayer
) {
  object.set({
    left: layer.transform.x,
    top: layer.transform.y,
    angle: layer.transform.rotation,
    scaleX: layer.transform.scaleX,
    scaleY: layer.transform.scaleY,
    flipX: layer.transform.flipX,
    flipY: layer.transform.flipY,
    skewX: layer.transform.skewX ?? 0,
    skewY: layer.transform.skewY ?? 0,
    visible: layer.visible,
    opacity: clamp(layer.opacity / 100, 0, 1),
    globalCompositeOperation: blendModeToCompositeOperation(layer.blendMode),
    stroke: layer.stroke
      ? parseCssGradientToFabric(fabricModule, layer.stroke)
      : undefined,
    strokeWidth: layer.strokeWidth ?? 0,
    selectable: !layer.locked,
    evented: !layer.locked,
    lockMovementX: layer.locked,
    lockMovementY: layer.locked,
    lockScalingX: layer.locked,
    lockScalingY: layer.locked,
    lockRotation: layer.locked,
    objectCaching: false,
  })

  applyShadow(fabricModule, object, layer.shadow ?? null)

  object.photoStudioLayerId = layer.id
  object.photoStudioLayerType = layer.type
  object.photoStudioLayerName = layer.name
}

function createShapeRuntimeObject(params: {
  fabricModule: PhotoStudioFabricModule
  layer:
    | PhotoStudioShapeLayer
    | PhotoStudioFrameLayer
    | Pick<
        PhotoStudioShapeLayer,
        | "shape"
        | "fill"
        | "transform"
        | "cornerRadius"
        | "path"
        | "stroke"
        | "strokeWidth"
      >
  fillOverride?: string | null
}) {
  const { fabricModule, layer } = params
  let object: PhotoStudioRuntimeObject

  if (layer.shape === "circle") {
    object = new fabricModule.Circle({
      radius: Math.max(24, layer.transform.width / 2),
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
    }) as PhotoStudioRuntimeObject
  } else if (layer.shape === "ellipse") {
    object = new fabricModule.Ellipse({
      rx: Math.max(24, layer.transform.width / 2),
      ry: Math.max(24, layer.transform.height / 2),
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
    }) as PhotoStudioRuntimeObject
  } else if (layer.shape === "triangle") {
    object = new fabricModule.Triangle({
      width: layer.transform.width,
      height: layer.transform.height,
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
    }) as PhotoStudioRuntimeObject
  } else if (layer.shape === "inverse-triangle") {
    object = new fabricModule.Polygon(
      [
        { x: 0, y: 0 },
        { x: layer.transform.width, y: 0 },
        { x: layer.transform.width / 2, y: layer.transform.height },
      ],
      {
        fill: parseCssGradientToFabric(
          fabricModule,
          params.fillOverride ?? layer.fill
        ),
      }
    ) as PhotoStudioRuntimeObject
  } else if (layer.shape === "line") {
    object = new fabricModule.Line([0, 0, layer.transform.width || 240, 0], {
      stroke: parseCssGradientToFabric(
        fabricModule,
        layer.stroke ?? layer.fill
      ),
      strokeWidth: layer.strokeWidth ?? 4,
    }) as PhotoStudioRuntimeObject
  } else if (layer.shape === "diamond") {
    object = new fabricModule.Polygon(
      [
        { x: layer.transform.width / 2, y: 0 },
        { x: layer.transform.width, y: layer.transform.height / 2 },
        { x: layer.transform.width / 2, y: layer.transform.height },
        { x: 0, y: layer.transform.height / 2 },
      ],
      {
        fill: parseCssGradientToFabric(
          fabricModule,
          params.fillOverride ?? layer.fill
        ),
      }
    ) as PhotoStudioRuntimeObject
  } else if (layer.shape === "star") {
    const points = [
      { x: 100, y: 10 },
      { x: 125, y: 70 },
      { x: 190, y: 70 },
      { x: 140, y: 110 },
      { x: 160, y: 170 },
      { x: 100, y: 135 },
      { x: 40, y: 170 },
      { x: 60, y: 110 },
      { x: 10, y: 70 },
      { x: 75, y: 70 },
    ]
    object = new fabricModule.Polygon(points, {
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
    }) as PhotoStudioRuntimeObject
  } else if (layer.shape === "freehand" && layer.path) {
    object = new fabricModule.Path(layer.path, {
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
      stroke: parseCssGradientToFabric(
        fabricModule,
        layer.stroke ?? layer.fill
      ),
      strokeWidth: layer.strokeWidth ?? 4,
    }) as PhotoStudioRuntimeObject
  } else {
    object = new fabricModule.Rect({
      width: layer.transform.width,
      height: layer.transform.height,
      rx: layer.shape === "rounded-rect" ? (layer.cornerRadius ?? 24) : 0,
      ry: layer.shape === "rounded-rect" ? (layer.cornerRadius ?? 24) : 0,
      fill: parseCssGradientToFabric(
        fabricModule,
        params.fillOverride ?? layer.fill
      ),
    }) as PhotoStudioRuntimeObject
  }

  object.photoStudioShapeKind = layer.shape
  return object
}

async function createObjectFromLayer(params: {
  fabricModule: PhotoStudioFabricModule
  layerId: string
  entities: PhotoStudioPage["layers"]["entities"]
  projectId: string
  version?: string | null
}) {
  const layer = params.entities[params.layerId]
  if (!layer) {
    return null
  }

  const { fabricModule } = params

  if (layer.type === "image") {
    const object = await loadPhotoStudioImageObject({
      fabricModule,
      projectId: params.projectId,
      workspacePath: layer.workspacePath,
      sourceUrl: layer.sourceUrl ?? null,
      version: params.version,
      tintColor: layer.tintColor ?? null,
    })

    if (
      Number.isFinite(layer.transform.width) &&
      layer.transform.width > 0 &&
      Number.isFinite(layer.transform.height) &&
      layer.transform.height > 0
    ) {
      object.set({
        width: layer.transform.width,
        height: layer.transform.height,
      })
    }

    applyCommonObjectState(fabricModule, object, layer)
    object.photoStudioWorkspacePath = layer.workspacePath
    object.photoStudioSourceKind = layer.sourceKind ?? "workspace"
    object.photoStudioSourceUrl = layer.sourceUrl ?? null
    object.photoStudioAttribution = layer.attribution ?? null
    object.photoStudioTintColor = layer.tintColor ?? null
    object.photoStudioAdjustments = layer.adjustments
    object.photoStudioCrop = layer.crop
    object.photoStudioMask = layer.mask ?? null
    object.photoStudioMaskId = layer.maskId ?? null

    if (layer.crop) {
      const cropObject = object as CropRuntimeObject
      object.set({
        cropX: layer.crop.x,
        cropY: layer.crop.y,
        width: layer.crop.width,
        height: layer.crop.height,
      })
      cropObject.cropX = layer.crop.x
      cropObject.cropY = layer.crop.y
    }

    applyImageMaskToObject({
      fabricModule,
      object,
      mask: layer.mask ?? null,
    })
    applyImageAdjustmentsToObject(fabricModule, object, layer.adjustments)
    return object
  }

  if (layer.type === "text") {
    const object = new fabricModule.Textbox(layer.text, {
      width: layer.transform.width || 320,
      fill: parseCssGradientToFabric(fabricModule, layer.fill),
      fontFamily: layer.fontFamily,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      fontStyle: normalizeFabricFontStyle(layer.fontStyle),
      textAlign: layer.textAlign,
      lineHeight: layer.lineHeight ?? 1.16,
      charSpacing: layer.letterSpacing ?? 0,
    }) as PhotoStudioRuntimeObject

    applyCommonObjectState(fabricModule, object, layer)
    return object
  }

  if (layer.type === "frame") {
    const object = createShapeRuntimeObject({
      fabricModule,
      layer,
      fillOverride: layer.fill,
    })

    applyCommonObjectState(fabricModule, object, layer)
    object.photoStudioWorkspacePath = layer.workspacePath ?? ""
    object.photoStudioSourceKind = layer.sourceKind ?? "workspace"
    object.photoStudioSourceUrl = layer.sourceUrl ?? null
    object.photoStudioAttribution = layer.attribution ?? null
    object.photoStudioFrameFill = layer.fill
    object.photoStudioFrameImage = layer.frameImage ?? null

    if (layer.workspacePath || layer.sourceUrl) {
      await applyFrameImageToObject({
        fabricModule,
        object,
        projectId: params.projectId,
        workspacePath: layer.workspacePath ?? "",
        sourceUrl: layer.sourceUrl ?? null,
        version: params.version,
        frameImage: layer.frameImage ?? null,
      })
    } else {
      clearFrameImageFromObject(object)
    }

    return object
  }

  if (layer.type === "shape") {
    const object = createShapeRuntimeObject({
      fabricModule,
      layer,
    })
    applyCommonObjectState(fabricModule, object, layer)
    return object
  }

  if (layer.type === "group") {
    const children = (
      await Promise.all(
        layer.childIds.map((childId) =>
          createObjectFromLayer({
            ...params,
            layerId: childId,
          })
        )
      )
    ).filter(Boolean) as PhotoStudioRuntimeObject[]

    const object = new fabricModule.Group(
      children,
      {}
    ) as PhotoStudioRuntimeObject
    applyCommonObjectState(fabricModule, object, layer)
    return object
  }

  return null
}

function serializeObjectToLayer(params: {
  object: PhotoStudioRuntimeObject
  entities: PhotoStudioPage["layers"]["entities"]
}) {
  const { object, entities } = params
  const layerId = object.photoStudioLayerId ?? crypto.randomUUID()
  object.photoStudioLayerId = layerId

  const serializedFill =
    typeof object.fill === "string"
      ? object.fill
      : serializeFabricGradientToCss(object.fill)
  const serializedStroke =
    typeof object.stroke === "string"
      ? object.stroke
      : serializeFabricGradientToCss(object.stroke)

  const baseLayer = {
    id: layerId,
    name:
      object.photoStudioLayerName ??
      (object as NamedFabricObject).name ??
      `${object.photoStudioLayerType ?? object.type ?? "layer"} layer`,
    visible: object.visible !== false,
    locked: Boolean(
      object.lockMovementX ||
      object.lockMovementY ||
      object.lockScalingX ||
      object.lockScalingY ||
      object.lockRotation
    ),
    opacity: Math.round((object.opacity ?? 1) * 100),
    blendMode: compositeOperationToBlendMode(
      object.globalCompositeOperation as string | undefined
    ),
    transform: {
      x: object.left ?? 0,
      y: object.top ?? 0,
      width: object.width ?? 0,
      height: object.height ?? 0,
      scaleX: object.scaleX ?? 1,
      scaleY: object.scaleY ?? 1,
      rotation: object.angle ?? 0,
      flipX: Boolean(object.flipX),
      flipY: Boolean(object.flipY),
      skewX: object.skewX ?? 0,
      skewY: object.skewY ?? 0,
    },
    stroke: serializedStroke,
    strokeWidth:
      typeof object.strokeWidth === "number" ? object.strokeWidth : 0,
    strokeOpacity: 100,
    shadow:
      object.shadow && typeof object.shadow === "object"
        ? {
            color: object.shadow.color ?? "#000000",
            blur: object.shadow.blur ?? 0,
            offsetX: object.shadow.offsetX ?? 0,
            offsetY: object.shadow.offsetY ?? 0,
            opacity: 100,
          }
        : null,
  } satisfies Omit<PhotoStudioLayer, "type"> & Record<string, unknown>

  if (object.photoStudioLayerType === "image") {
    entities[layerId] = {
      ...baseLayer,
      type: "image",
      workspacePath: object.photoStudioWorkspacePath ?? "",
      sourceKind: object.photoStudioSourceKind ?? "workspace",
      sourceUrl: object.photoStudioSourceUrl ?? null,
      attribution: object.photoStudioAttribution ?? null,
      tintColor: object.photoStudioTintColor ?? null,
      crop: object.photoStudioCrop ?? null,
      mask: object.photoStudioMask ?? null,
      maskId: object.photoStudioMaskId ?? null,
      adjustments:
        object.photoStudioAdjustments ?? createDefaultPhotoStudioAdjustments(),
    }
    return layerId
  }

  if (object.photoStudioLayerType === "frame") {
    entities[layerId] = {
      ...baseLayer,
      type: "frame",
      shape: (object.photoStudioShapeKind ??
        "rect") as PhotoStudioFrameLayer["shape"],
      fill: object.photoStudioFrameFill ?? serializedFill ?? "#e7ded0",
      fillOpacity: Math.round((object.opacity ?? 1) * 100),
      cornerRadius: (object as RadiusRuntimeObject).rx ?? 0,
      path:
        object.photoStudioShapeKind === "freehand" &&
        (object as PathRuntimeObject).path
          ? (object as PathRuntimeObject)
              .path!.map((cmd: (string | number)[]) => cmd.join(" "))
              .join(" ")
          : undefined,
      workspacePath: object.photoStudioWorkspacePath || null,
      sourceKind: object.photoStudioSourceKind ?? "workspace",
      sourceUrl: object.photoStudioSourceUrl ?? null,
      attribution: object.photoStudioAttribution ?? null,
      frameImage: object.photoStudioFrameImage ?? null,
    }
    return layerId
  }

  if (object.photoStudioLayerType === "text" || isTextObjectType(object.type)) {
    const textObject = object as EditableTextRuntimeObject
    entities[layerId] = {
      ...baseLayer,
      type: "text",
      text: textObject.text ?? "Text",
      fontFamily: textObject.fontFamily ?? "Georgia",
      fontSize: textObject.fontSize ?? 48,
      fontWeight: String(textObject.fontWeight ?? "600"),
      fontStyle: String(textObject.fontStyle ?? "normal"),
      textAlign: (textObject.textAlign ?? "left") as
        | "left"
        | "center"
        | "right"
        | "justify",
      lineHeight: textObject.lineHeight ?? 1.16,
      letterSpacing: textObject.charSpacing ?? 0,
      fill: serializedFill ?? "#111111",
    }
    return layerId
  }

  if (object.photoStudioLayerType === "group" || object.type === "group") {
    const children = ((object as GroupRuntimeObject).getObjects?.() ??
      []) as PhotoStudioRuntimeObject[]
    const childIds = children.map((child) =>
      serializeObjectToLayer({
        object: child,
        entities,
      })
    )

    entities[layerId] = {
      ...baseLayer,
      type: "group",
      childIds,
    }
    return layerId
  }

  entities[layerId] = {
    ...baseLayer,
    type: "shape",
    shape: (object.photoStudioShapeKind ?? "rect") as PhotoStudioShapeKind,
    fill: serializedFill ?? "#ffffff",
    fillOpacity: Math.round((object.opacity ?? 1) * 100),
    cornerRadius: (object as RadiusRuntimeObject).rx ?? 0,
    path:
      object.photoStudioShapeKind === "freehand" &&
      (object as PathRuntimeObject).path
        ? (object as PathRuntimeObject)
            .path!.map((cmd: (string | number)[]) => cmd.join(" "))
            .join(" ")
        : undefined,
  }

  return layerId
}

export function serializePhotoStudioPageFromCanvas(params: {
  canvas: FabricCanvas
  page: PhotoStudioPage
}): PhotoStudioPage {
  const entities: PhotoStudioPage["layers"]["entities"] = {}
  const order: string[] = []

  const objects = params.canvas
    .getObjects()
    .filter(
      (candidate) => !isWorkspaceObject(candidate)
    ) as PhotoStudioRuntimeObject[]

  for (const object of objects) {
    order.push(
      serializeObjectToLayer({
        object,
        entities,
      })
    )
  }

  const workspace = findWorkspaceRect(params.canvas)
  const serializedWorkspaceFill =
    typeof workspace?.fill === "string"
      ? workspace.fill
      : serializeFabricGradientToCss(workspace?.fill)

  return {
    ...params.page,
    layers: {
      order,
      entities,
    },
    activeLayerIds: getCanvasSelectionLayerIds(params.canvas),
    canvas: {
      ...params.page.canvas,
      width: workspace?.width ?? params.page.canvas.width,
      height: workspace?.height ?? params.page.canvas.height,
      background: serializedWorkspaceFill ?? params.page.canvas.background,
    },
    scene: null,
    updatedAt: new Date().toISOString(),
  }
}

export async function loadPhotoStudioPageIntoCanvas(params: {
  fabricModule: PhotoStudioFabricModule
  canvas: FabricCanvas
  page: PhotoStudioPage
  projectId: string
}) {
  const canvas = params.canvas
  const previousRenderOnAddRemove = canvas.renderOnAddRemove

  const failedAssetPaths: string[] = []

  canvas.renderOnAddRemove = false

  try {
    canvas.clear()

    const workspace = createWorkspaceRect(params.fabricModule, params.page)
    canvas.add(workspace)
    canvas.sendObjectToBack(workspace)

    const nestedChildIds = new Set<string>()
    for (const layer of Object.values(params.page.layers.entities)) {
      if (layer.type === "group") {
        layer.childIds.forEach((childId) => nestedChildIds.add(childId))
      }
    }

    const topLevelOrder = params.page.layers.order.filter((layerId) => {
      return !nestedChildIds.has(layerId)
    })

    for (const layerId of topLevelOrder) {
      const layer = params.page.layers.entities[layerId]
      let object: PhotoStudioRuntimeObject | null = null

      try {
        object = await createObjectFromLayer({
          fabricModule: params.fabricModule,
          layerId,
          entities: params.page.layers.entities,
          projectId: params.projectId,
          version: params.page.updatedAt,
        })
      } catch (error) {
        console.error("Failed to load photo studio layer", {
          layerId,
          layerType: layer?.type,
          workspacePath: layer?.type === "image" ? layer.workspacePath : null,
          sourceUrl: layer?.type === "image" ? (layer.sourceUrl ?? null) : null,
          error,
        })
        if (layer?.type === "image") {
          failedAssetPaths.push(layer.sourceUrl ?? layer.workspacePath)
        }
      }

      if (!object) {
        continue
      }

      canvas.add(object)
    }

    canvas.clipPath = buildWorkspaceClipRect(params.fabricModule, workspace)
  } finally {
    canvas.renderOnAddRemove = previousRenderOnAddRemove
  }

  canvas.renderAll()

  return {
    failedAssetPaths,
  }
}

export function getWorkspaceExportBounds(canvas: FabricCanvas) {
  const workspace = findWorkspaceRect(canvas)
  if (!workspace) {
    return {
      left: 0,
      top: 0,
      width: canvas.getWidth(),
      height: canvas.getHeight(),
    }
  }

  return {
    left: workspace.left ?? 0,
    top: workspace.top ?? 0,
    width: workspace.width ?? canvas.getWidth(),
    height: workspace.height ?? canvas.getHeight(),
  }
}
