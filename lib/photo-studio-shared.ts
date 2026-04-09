import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioCanvas,
  PhotoStudioDocument,
  PhotoStudioPreset,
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

export function createDefaultPhotoStudioCanvas(): PhotoStudioCanvas {
  return {
    width: 1600,
    height: 1200,
    background: "#f4efe6",
    pixelRatioBase: 1,
  }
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

export function createBasePhotoStudioDocument(params?: {
  id?: string
  name?: string
  sourcePath?: string | null
  canvas?: Partial<PhotoStudioCanvas>
}): PhotoStudioDocument {
  const canvas = {
    ...createDefaultPhotoStudioCanvas(),
    ...(params?.canvas ?? {}),
  }
  const timestamp = new Date().toISOString()

  return {
    id: params?.id ?? crypto.randomUUID(),
    version: 2,
    name: params?.name?.trim() || "Untitled Composition",
    canvas,
    sourcePaths: params?.sourcePath ? [params.sourcePath] : [],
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
    guides: [],
    scene: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function migratePhotoStudioDocument(
  document: PhotoStudioDocument
): PhotoStudioDocument {
  if (document.version === 2) {
    return document
  }

  const migrated = createBasePhotoStudioDocument({
    id: document.id,
    name: document.name,
    sourcePath: document.sourcePaths[0] ?? null,
    canvas: document.canvas,
  })

  const nextEntities = Object.fromEntries(
    Object.entries(document.layers.entities).map(([layerId, layer]) => {
      if (layer.type !== "image") {
        return [layerId, layer]
      }

      return [
        layerId,
        {
          ...layer,
          adjustments: {
            ...createDefaultPhotoStudioAdjustments(),
            brightness: "brightness" in layer.adjustments ? layer.adjustments.brightness : 0,
            contrast: "contrast" in layer.adjustments ? layer.adjustments.contrast : 0,
            saturation: "saturation" in layer.adjustments ? layer.adjustments.saturation : 0,
            grayscale:
              "greyscale" in layer.adjustments
                ? Boolean(layer.adjustments.greyscale)
                : false,
            sepia: "sepia" in layer.adjustments ? Boolean(layer.adjustments.sepia) : false,
            invert: "invert" in layer.adjustments ? Boolean(layer.adjustments.invert) : false,
            blur: "blur" in layer.adjustments ? layer.adjustments.blur : 0,
            presetId:
              "presetId" in layer.adjustments ? layer.adjustments.presetId ?? null : null,
          },
        },
      ]
    })
  ) as PhotoStudioDocument["layers"]["entities"]

  return {
    ...migrated,
    sourcePaths: document.sourcePaths,
    activeLayerIds: document.activeLayerIds,
    masks: document.masks ?? {},
    grid: document.grid ?? migrated.grid,
    guides: document.guides ?? [],
    layers: {
      order: document.layers.order.filter((id) => nextEntities[id]),
      entities: nextEntities,
    },
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  }
}
