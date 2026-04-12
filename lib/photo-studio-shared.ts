import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioCanvas,
  PhotoStudioCanvasPreset,
  PhotoStudioFrameImage,
  PhotoStudioImageMask,
  PhotoStudioCanvasUnit,
  PhotoStudioDocument,
  PhotoStudioLayoutGrid,
  PhotoStudioPage,
  PhotoStudioPreset,
  PhotoStudioSmartGuides,
} from "@/types/photo-studio"

export const PHOTO_STUDIO_BLEND_MODES: PhotoStudioBlendMode[] = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
]

export const PHOTO_STUDIO_TOOLS = [
  "select",
  "images",
  "text",
  "shapes",
  "settings",
] as const

export const PHOTO_STUDIO_PRINT_DPI = 300

type LegacyPhotoStudioDocument = {
  id: string
  version?: number
  name?: string
  canvas?: Partial<PhotoStudioCanvas>
  sourcePaths?: string[]
  layers?: {
    order?: string[]
    entities?: Record<string, PhotoStudioPage["layers"]["entities"][string]>
  }
  activeLayerIds?: string[]
  masks?: PhotoStudioPage["masks"]
  grid?: PhotoStudioPage["grid"]
  smartGuides?: PhotoStudioPage["smartGuides"]
  layoutGrid?: PhotoStudioPage["layoutGrid"]
  guides?: PhotoStudioPage["guides"]
  scene?: PhotoStudioPage["scene"]
  updatedAt?: string
  createdAt?: string
}

function roundDimension(value: number) {
  return Math.max(1, Math.round(value))
}

export function convertSizeToPixels(params: {
  width: number
  height: number
  unit: PhotoStudioCanvasUnit
  dpi?: number | null
}) {
  const dpi =
    params.unit === "px"
      ? null
      : Math.max(1, Math.round(params.dpi ?? PHOTO_STUDIO_PRINT_DPI))

  if (params.unit === "cm") {
    return {
      width: roundDimension(
        (params.width / 2.54) * (dpi ?? PHOTO_STUDIO_PRINT_DPI)
      ),
      height: roundDimension(
        (params.height / 2.54) * (dpi ?? PHOTO_STUDIO_PRINT_DPI)
      ),
      dpi,
    }
  }

  if (params.unit === "in") {
    return {
      width: roundDimension(params.width * (dpi ?? PHOTO_STUDIO_PRINT_DPI)),
      height: roundDimension(params.height * (dpi ?? PHOTO_STUDIO_PRINT_DPI)),
      dpi,
    }
  }

  return {
    width: roundDimension(params.width),
    height: roundDimension(params.height),
    dpi: null,
  }
}

export function createPhotoStudioCanvas(params?: {
  width?: number
  height?: number
  background?: string
  pixelRatioBase?: number
  displayUnit?: PhotoStudioCanvasUnit
  displayWidth?: number
  displayHeight?: number
  dpi?: number | null
  presetId?: string | null
}) {
  const width = roundDimension(params?.width ?? 1600)
  const height = roundDimension(params?.height ?? 1200)

  return {
    width,
    height,
    background: params?.background ?? "#f4efe6",
    pixelRatioBase: params?.pixelRatioBase ?? 1,
    displayUnit: params?.displayUnit ?? "px",
    displayWidth: params?.displayWidth ?? width,
    displayHeight: params?.displayHeight ?? height,
    dpi:
      params?.displayUnit && params.displayUnit !== "px"
        ? Math.max(1, Math.round(params?.dpi ?? PHOTO_STUDIO_PRINT_DPI))
        : (params?.dpi ?? null),
    presetId: params?.presetId ?? null,
  } satisfies PhotoStudioCanvas
}

export function createDefaultPhotoStudioCanvas(): PhotoStudioCanvas {
  return createPhotoStudioCanvas()
}

export function createDefaultPhotoStudioAdjustments(): PhotoStudioAdjustmentStack {
  return {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    grayscale: false,
    sepia: false,
    invert: false,
    blur: 0,
    presetId: null,
  }
}

export function createDefaultPhotoStudioSmartGuides(
  current?: Partial<PhotoStudioSmartGuides>
): PhotoStudioSmartGuides {
  return {
    enabled: current?.enabled ?? true,
    snapThreshold: Math.max(1, Math.round(current?.snapThreshold ?? 6)),
  }
}

export function createDefaultPhotoStudioLayoutGrid(
  current?: Partial<PhotoStudioLayoutGrid>
): PhotoStudioLayoutGrid {
  const preset = current?.preset
  return {
    preset:
      preset === "thirds" || preset === "quarters" || preset === "none"
        ? preset
        : "none",
    visible: current?.visible ?? false,
    snap: current?.snap ?? true,
  }
}

function isValidPhotoStudioImageMaskShape(
  shape: unknown
): shape is PhotoStudioImageMask["shape"] {
  return (
    shape === "rect" ||
    shape === "circle" ||
    shape === "ellipse" ||
    shape === "polygon" ||
    shape === "rounded-rect" ||
    shape === "triangle" ||
    shape === "diamond" ||
    shape === "star"
  )
}

export function normalizePhotoStudioImageMask(
  mask: Partial<PhotoStudioImageMask> | null | undefined
): PhotoStudioImageMask | null {
  if (!mask || !isValidPhotoStudioImageMaskShape(mask.shape)) {
    return null
  }

  const cornerRadius =
    typeof mask.cornerRadius === "number" && Number.isFinite(mask.cornerRadius)
      ? Math.max(0, Math.round(mask.cornerRadius))
      : undefined
  const points = Array.isArray(mask.points)
    ? mask.points
        .map((point) => ({
          x: Number(point?.x),
          y: Number(point?.y),
        }))
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    : undefined

  return {
    shape: mask.shape,
    cornerRadius,
    points: points?.length ? points : undefined,
  }
}

export function normalizePhotoStudioFrameImage(
  frameImage: Partial<PhotoStudioFrameImage> | null | undefined
): PhotoStudioFrameImage | null {
  if (!frameImage) {
    return null
  }

  const zoom =
    typeof frameImage.zoom === "number" && Number.isFinite(frameImage.zoom)
      ? Math.max(1, Number(frameImage.zoom))
      : 1
  const offsetX =
    typeof frameImage.offsetX === "number" &&
    Number.isFinite(frameImage.offsetX)
      ? Number(frameImage.offsetX)
      : 0
  const offsetY =
    typeof frameImage.offsetY === "number" &&
    Number.isFinite(frameImage.offsetY)
      ? Number(frameImage.offsetY)
      : 0

  return {
    zoom,
    offsetX,
    offsetY,
  }
}

export function createBundledPhotoStudioPresets(): PhotoStudioPreset[] {
  const now = new Date().toISOString()

  return [
    {
      id: "preset-neutral-soft",
      name: "Neutral Soft",
      createdAt: now,
      updatedAt: now,
      adjustments: {
        ...createDefaultPhotoStudioAdjustments(),
        brightness: 6,
        contrast: -4,
        saturation: -8,
      },
    },
    {
      id: "preset-editorial-bw",
      name: "Editorial B/W",
      createdAt: now,
      updatedAt: now,
      adjustments: {
        ...createDefaultPhotoStudioAdjustments(),
        grayscale: true,
        contrast: 14,
      },
    },
    {
      id: "preset-warm-proof",
      name: "Warm Proof",
      createdAt: now,
      updatedAt: now,
      adjustments: {
        ...createDefaultPhotoStudioAdjustments(),
        sepia: true,
        saturation: -12,
        contrast: 8,
      },
    },
  ]
}

function createCanvasPreset(params: {
  id: string
  name: string
  category: PhotoStudioCanvasPreset["category"]
  width: number
  height: number
  unit?: PhotoStudioCanvasUnit
  dpi?: number | null
}) {
  const unit = params.unit ?? "px"
  const converted = convertSizeToPixels({
    width: params.width,
    height: params.height,
    unit,
    dpi: params.dpi ?? null,
  })

  return {
    id: params.id,
    name: params.name,
    category: params.category,
    width: converted.width,
    height: converted.height,
    displayUnit: unit,
    displayWidth: params.width,
    displayHeight: params.height,
    dpi: converted.dpi,
  } satisfies PhotoStudioCanvasPreset
}

export const PHOTO_STUDIO_CANVAS_PRESETS: PhotoStudioCanvasPreset[] = [
  createCanvasPreset({
    id: "quick-square",
    name: "Square",
    category: "quick",
    width: 1600,
    height: 1600,
  }),
  createCanvasPreset({
    id: "quick-portrait",
    name: "Portrait",
    category: "quick",
    width: 1200,
    height: 1600,
  }),
  createCanvasPreset({
    id: "quick-landscape",
    name: "Landscape",
    category: "quick",
    width: 1600,
    height: 1200,
  }),
  createCanvasPreset({
    id: "quick-story",
    name: "Story",
    category: "quick",
    width: 1080,
    height: 1920,
  }),
  createCanvasPreset({
    id: "instagram-post",
    name: "Post",
    category: "instagram",
    width: 1080,
    height: 1080,
  }),
  createCanvasPreset({
    id: "instagram-story",
    name: "Story",
    category: "instagram",
    width: 1080,
    height: 1920,
  }),
  createCanvasPreset({
    id: "instagram-ad",
    name: "Ad",
    category: "instagram",
    width: 1080,
    height: 1080,
  }),
  createCanvasPreset({
    id: "facebook-post-landscape",
    name: "Post Landscape",
    category: "facebook",
    width: 1200,
    height: 630,
  }),
  createCanvasPreset({
    id: "facebook-post-square",
    name: "Post Square",
    category: "facebook",
    width: 1080,
    height: 1080,
  }),
  createCanvasPreset({
    id: "facebook-cover",
    name: "Cover",
    category: "facebook",
    width: 851,
    height: 315,
  }),
  createCanvasPreset({
    id: "youtube-thumbnail",
    name: "Thumbnail",
    category: "youtube",
    width: 1280,
    height: 720,
  }),
  createCanvasPreset({
    id: "youtube-channel",
    name: "Channel",
    category: "youtube",
    width: 2560,
    height: 1440,
  }),
  createCanvasPreset({
    id: "youtube-short",
    name: "Short",
    category: "youtube",
    width: 1080,
    height: 1920,
  }),
  createCanvasPreset({
    id: "linkedin-post",
    name: "Post",
    category: "linkedin",
    width: 1200,
    height: 627,
  }),
  createCanvasPreset({
    id: "linkedin-banner",
    name: "Banner",
    category: "linkedin",
    width: 1584,
    height: 396,
  }),
  createCanvasPreset({
    id: "linkedin-square",
    name: "Square",
    category: "linkedin",
    width: 1080,
    height: 1080,
  }),
  createCanvasPreset({
    id: "twitter-post",
    name: "Post",
    category: "twitter",
    width: 1600,
    height: 900,
  }),
  createCanvasPreset({
    id: "twitter-header",
    name: "Header",
    category: "twitter",
    width: 1500,
    height: 500,
  }),
  createCanvasPreset({
    id: "twitter-square",
    name: "Square",
    category: "twitter",
    width: 1080,
    height: 1080,
  }),
  createCanvasPreset({
    id: "print-invitation",
    name: "Invitation",
    category: "print",
    width: 14,
    height: 14,
    unit: "cm",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-a4-portrait",
    name: "A4 Portrait",
    category: "print",
    width: 21,
    height: 29.7,
    unit: "cm",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-a4-landscape",
    name: "A4 Landscape",
    category: "print",
    width: 29.7,
    height: 21,
    unit: "cm",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-a3",
    name: "A3",
    category: "print",
    width: 29.7,
    height: 42,
    unit: "cm",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-letter-portrait",
    name: "Letter Portrait",
    category: "print",
    width: 8.5,
    height: 11,
    unit: "in",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-letter-landscape",
    name: "Letter Landscape",
    category: "print",
    width: 11,
    height: 8.5,
    unit: "in",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-business-card",
    name: "Business card",
    category: "print",
    width: 3.5,
    height: 2,
    unit: "in",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
  createCanvasPreset({
    id: "print-poster",
    name: "Poster",
    category: "print",
    width: 18,
    height: 24,
    unit: "in",
    dpi: PHOTO_STUDIO_PRINT_DPI,
  }),
]

export function getPhotoStudioCanvasPreset(
  presetId: string | null | undefined
) {
  if (!presetId) {
    return null
  }

  return (
    PHOTO_STUDIO_CANVAS_PRESETS.find((preset) => preset.id === presetId) ?? null
  )
}

export function applyCanvasPresetToCanvas(
  preset: PhotoStudioCanvasPreset,
  current?: Partial<PhotoStudioCanvas>
) {
  return createPhotoStudioCanvas({
    ...current,
    width: preset.width,
    height: preset.height,
    displayUnit: preset.displayUnit,
    displayWidth: preset.displayWidth,
    displayHeight: preset.displayHeight,
    dpi: preset.dpi,
    presetId: preset.id,
  })
}

export function formatPhotoStudioCanvasSize(canvas: PhotoStudioCanvas) {
  if (canvas.displayUnit === "px") {
    return `${canvas.width} x ${canvas.height} px`
  }

  return `${canvas.displayWidth} x ${canvas.displayHeight} ${canvas.displayUnit}`
}

export function createBlankPhotoStudioPage(params?: {
  id?: string
  name?: string
  canvas?: Partial<PhotoStudioCanvas>
  smartGuides?: Partial<PhotoStudioSmartGuides>
  layoutGrid?: Partial<PhotoStudioLayoutGrid>
  createdAt?: string
  updatedAt?: string
}) {
  const timestamp = params?.createdAt ?? new Date().toISOString()

  return {
    id: params?.id ?? crypto.randomUUID(),
    name: params?.name?.trim() || "Page 1",
    canvas: createPhotoStudioCanvas(params?.canvas),
    layers: {
      order: [],
      entities: {},
    },
    activeLayerIds: [],
    masks: {},
    grid: {
      enabled: false,
      size: 16,
      snap: true,
    },
    smartGuides: createDefaultPhotoStudioSmartGuides(params?.smartGuides),
    layoutGrid: createDefaultPhotoStudioLayoutGrid(params?.layoutGrid),
    guides: [],
    scene: null,
    createdAt: timestamp,
    updatedAt: params?.updatedAt ?? timestamp,
  } satisfies PhotoStudioPage
}

export function getPhotoStudioPageById(
  document: PhotoStudioDocument,
  pageId: string | null | undefined
) {
  return document.pages.find((page) => page.id === pageId) ?? null
}

export function getActivePage(document: PhotoStudioDocument) {
  return (
    getPhotoStudioPageById(document, document.activePageId) ??
    document.pages[0] ??
    null
  )
}

export function replaceActivePage(
  document: PhotoStudioDocument,
  page: PhotoStudioPage
) {
  const nextPages = document.pages.map((candidate) =>
    candidate.id === page.id ? page : candidate
  )

  return {
    ...document,
    pages: nextPages,
    activePageId: page.id,
  } satisfies PhotoStudioDocument
}

function clonePhotoStudioPage(
  page: PhotoStudioPage,
  params?: { id?: string; name?: string }
) {
  return {
    ...page,
    id: params?.id ?? crypto.randomUUID(),
    name: params?.name ?? page.name,
    canvas: { ...page.canvas },
    layers: {
      order: [...page.layers.order],
      entities: structuredClone(page.layers.entities),
    },
    activeLayerIds: [...page.activeLayerIds],
    masks: structuredClone(page.masks),
    grid: { ...page.grid },
    smartGuides: { ...page.smartGuides },
    layoutGrid: { ...page.layoutGrid },
    guides: page.guides.map((guide) => ({ ...guide })),
    scene: page.scene ? structuredClone(page.scene) : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } satisfies PhotoStudioPage
}

export function duplicatePhotoStudioPage(
  page: PhotoStudioPage,
  params?: { id?: string; name?: string }
) {
  return clonePhotoStudioPage(page, params)
}

export function getNextPhotoStudioPageName(pages: Array<{ name: string }>) {
  const taken = new Set(
    pages
      .map((page) => page.name.match(/^Page\s+(\d+)$/i)?.[1])
      .filter(Boolean)
      .map((value) => Number(value))
      .filter(Number.isFinite)
  )

  let next = 1
  while (taken.has(next)) {
    next += 1
  }

  return `Page ${next}`
}

export function createBasePhotoStudioDocument(params?: {
  id?: string
  name?: string
  sourcePath?: string | null
  canvas?: Partial<PhotoStudioCanvas>
}): PhotoStudioDocument {
  const firstPage = createBlankPhotoStudioPage({
    name: "Page 1",
    canvas: params?.canvas,
  })
  const timestamp = new Date().toISOString()

  return {
    id: params?.id ?? crypto.randomUUID(),
    version: 7,
    name: params?.name?.trim() || "Untitled Composition",
    sourcePaths: params?.sourcePath ? [params.sourcePath] : [],
    pages: [firstPage],
    activePageId: firstPage.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

function migrateLegacyCanvas(canvas?: Partial<PhotoStudioCanvas>) {
  const safeCanvas = canvas ?? {}
  const displayUnit = safeCanvas.displayUnit ?? "px"
  const dpi =
    displayUnit === "px"
      ? null
      : Math.max(1, Math.round(safeCanvas.dpi ?? PHOTO_STUDIO_PRINT_DPI))

  return createPhotoStudioCanvas({
    width: safeCanvas.width,
    height: safeCanvas.height,
    background: safeCanvas.background,
    pixelRatioBase: safeCanvas.pixelRatioBase,
    displayUnit,
    displayWidth: safeCanvas.displayWidth ?? safeCanvas.width,
    displayHeight: safeCanvas.displayHeight ?? safeCanvas.height,
    dpi,
    presetId: safeCanvas.presetId ?? null,
  })
}

function migrateLegacyPage(
  page: Partial<PhotoStudioPage> | undefined,
  fallbackName: string
) {
  const basePage = createBlankPhotoStudioPage({
    id: page?.id,
    name: page?.name ?? fallbackName,
    canvas: migrateLegacyCanvas(page?.canvas),
    smartGuides: page?.smartGuides,
    layoutGrid: page?.layoutGrid,
    createdAt: page?.createdAt,
    updatedAt: page?.updatedAt,
  })

  const nextEntities = Object.fromEntries(
    Object.entries(page?.layers?.entities ?? {}).map(([layerId, layer]) => {
      if (layer.type !== "image") {
        if (layer.type === "frame") {
          return [
            layerId,
            {
              ...layer,
              frameImage: normalizePhotoStudioFrameImage(layer.frameImage),
            },
          ]
        }

        return [layerId, layer]
      }

      const normalizedMask = normalizePhotoStudioImageMask(layer.mask)
      const legacyMask =
        !normalizedMask && layer.maskId
          ? normalizePhotoStudioImageMask(page?.masks?.[layer.maskId])
          : null

      return [
        layerId,
        {
          ...layer,
          mask: normalizedMask ?? legacyMask,
          adjustments: {
            ...createDefaultPhotoStudioAdjustments(),
            brightness:
              "brightness" in layer.adjustments
                ? layer.adjustments.brightness
                : 0,
            contrast:
              "contrast" in layer.adjustments ? layer.adjustments.contrast : 0,
            saturation:
              "saturation" in layer.adjustments
                ? layer.adjustments.saturation
                : 0,
            grayscale:
              "greyscale" in layer.adjustments
                ? Boolean(layer.adjustments.greyscale)
                : Boolean(layer.adjustments.grayscale),
            sepia:
              "sepia" in layer.adjustments
                ? Boolean(layer.adjustments.sepia)
                : false,
            invert:
              "invert" in layer.adjustments
                ? Boolean(layer.adjustments.invert)
                : false,
            blur: "blur" in layer.adjustments ? layer.adjustments.blur : 0,
            presetId:
              "presetId" in layer.adjustments
                ? (layer.adjustments.presetId ?? null)
                : null,
          },
        },
      ]
    })
  ) as PhotoStudioPage["layers"]["entities"]

  return {
    ...basePage,
    layers: {
      order: (page?.layers?.order ?? []).filter((id) => nextEntities[id]),
      entities: nextEntities,
    },
    activeLayerIds: page?.activeLayerIds ?? [],
    masks: page?.masks ?? {},
    grid: page?.grid ?? basePage.grid,
    smartGuides: createDefaultPhotoStudioSmartGuides(page?.smartGuides),
    layoutGrid: createDefaultPhotoStudioLayoutGrid(page?.layoutGrid),
    guides: page?.guides ?? [],
    scene: page?.scene ?? null,
    createdAt: page?.createdAt ?? basePage.createdAt,
    updatedAt: page?.updatedAt ?? basePage.updatedAt,
  } satisfies PhotoStudioPage
}

function normalizeSingleSourceImagePage(
  page: PhotoStudioPage,
  sourcePath: string | null | undefined
): PhotoStudioPage {
  if (!sourcePath || page.layers.order.length !== 1) {
    return page
  }

  const layerId = page.layers.order[0]
  const layer = page.layers.entities[layerId]
  if (
    !layer ||
    layer.type !== "image" ||
    (layer.workspacePath !== sourcePath && layer.sourceUrl !== sourcePath)
  ) {
    return page
  }

  const width = Math.round(layer.transform.width)
  const height = Math.round(layer.transform.height)
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isFinite(height) ||
    height <= 0
  ) {
    return page
  }

  // Skip normalization when the canvas was explicitly configured by the user
  // (via a preset or custom size). Normalization is only correct for legacy
  // "source documents" where the image fills the canvas at 1:1 scale.
  if (page.canvas.presetId !== null) {
    return page
  }

  // Skip normalization when the image has been intentionally scaled by the user.
  // In Fabric 7, transform.width/height represent the image's natural (source)
  // dimensions, and scaleX/scaleY represent the user's chosen scale. Resetting
  // scaleX/scaleY to 1 would make the image fill the canvas at its natural size,
  // discarding the user's layout.
  if (layer.transform.scaleX !== 1 || layer.transform.scaleY !== 1) {
    return page
  }

  const alreadyNormalized =
    page.canvas.displayUnit === "px" &&
    page.canvas.width === width &&
    page.canvas.height === height &&
    page.canvas.displayWidth === width &&
    page.canvas.displayHeight === height &&
    page.canvas.presetId === null &&
    layer.transform.x === 0 &&
    layer.transform.y === 0 &&
    layer.transform.scaleX === 1 &&
    layer.transform.scaleY === 1

  if (alreadyNormalized) {
    return page
  }

  return {
    ...page,
    canvas: createPhotoStudioCanvas({
      ...page.canvas,
      width,
      height,
      displayUnit: "px",
      displayWidth: width,
      displayHeight: height,
      dpi: null,
      presetId: null,
    }),
    layers: {
      ...page.layers,
      entities: {
        ...page.layers.entities,
        [layerId]: {
          ...layer,
          transform: {
            ...layer.transform,
            x: 0,
            y: 0,
            width,
            height,
            scaleX: 1,
            scaleY: 1,
          },
        },
      },
    },
  } satisfies PhotoStudioPage
}

export function createPhotoStudioDocumentFromLegacy(
  document: LegacyPhotoStudioDocument
): PhotoStudioDocument {
  const baseDocument = createBasePhotoStudioDocument({
    id: document.id,
    name: document.name,
    sourcePath: document.sourcePaths?.[0] ?? null,
    canvas: migrateLegacyCanvas(document.canvas),
  })

  const page = migrateLegacyPage(
    {
      id: crypto.randomUUID(),
      name: "Page 1",
      canvas: migrateLegacyCanvas(document.canvas),
      layers: {
        order: document.layers?.order ?? [],
        entities: document.layers?.entities ?? {},
      },
      activeLayerIds: document.activeLayerIds ?? [],
      masks: document.masks ?? {},
      grid: document.grid,
      smartGuides: document.smartGuides,
      layoutGrid: document.layoutGrid,
      guides: document.guides ?? [],
      scene: document.scene ?? null,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    },
    "Page 1"
  )

  return {
    ...baseDocument,
    sourcePaths: document.sourcePaths ?? [],
    pages: [page],
    activePageId: page.id,
    createdAt: document.createdAt ?? baseDocument.createdAt,
    updatedAt: document.updatedAt ?? baseDocument.updatedAt,
  }
}

export function migratePhotoStudioDocument(
  document: PhotoStudioDocument
): PhotoStudioDocument {
  const current = document as PhotoStudioDocument & LegacyPhotoStudioDocument

  if (
    (current.version === 3 ||
      current.version === 4 ||
      current.version === 5 ||
      current.version === 6 ||
      current.version === 7) &&
    Array.isArray(current.pages) &&
    current.pages.length > 0
  ) {
    const sourcePath =
      Array.isArray(current.sourcePaths) && current.sourcePaths.length === 1
        ? current.sourcePaths[0]
        : null
    const pages = current.pages.map((page, index) =>
      normalizeSingleSourceImagePage(
        migrateLegacyPage(page, `Page ${index + 1}`),
        sourcePath
      )
    )
    const activePage = getPhotoStudioPageById(
      {
        ...current,
        pages,
      },
      current.activePageId
    )

    return {
      ...current,
      version: 7,
      pages,
      activePageId: activePage?.id ?? pages[0].id,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
    }
  }

  return createPhotoStudioDocumentFromLegacy(current)
}
