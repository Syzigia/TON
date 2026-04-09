import type { Canvas as FabricCanvas, FabricObject } from "fabric"

import { buildProjectImageUrl } from "@/lib/project-image-url"
import {
  createDefaultPhotoStudioAdjustments,
  migratePhotoStudioDocument,
} from "@/lib/photo-studio-shared"
import type {
  PhotoStudioBlendMode,
  PhotoStudioDocument,
  PhotoStudioImageLayer,
  PhotoStudioLayer,
  PhotoStudioShapeKind,
} from "@/types/photo-studio"

export type PhotoStudioFabricModule = typeof import("fabric")

export type PhotoStudioRuntimeObject = FabricObject & {
  photoStudioLayerId?: string
  photoStudioLayerType?: PhotoStudioLayer["type"]
  photoStudioLayerName?: string
  photoStudioWorkspacePath?: string
  photoStudioShapeKind?: PhotoStudioShapeKind
  photoStudioAdjustments?: PhotoStudioImageLayer["adjustments"]
  photoStudioCrop?: PhotoStudioImageLayer["crop"]
  photoStudioMaskId?: string | null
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
}

type RadiusRuntimeObject = PhotoStudioRuntimeObject & {
  rx?: number
}

type CropRuntimeObject = PhotoStudioRuntimeObject & {
  cropX?: number
  cropY?: number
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
    width: workspace.width,
    height: workspace.height,
    absolutePositioned: true,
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
  return type === "text" || type === "i-text" || type === "textbox"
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
  document: PhotoStudioDocument
) {
  return new fabricModule.Rect({
    name: PHOTO_STUDIO_WORKSPACE_NAME,
    left: 0,
    top: 0,
    width: document.canvas.width,
    height: document.canvas.height,
    fill: document.canvas.background,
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

  if (activeObject.type === "activeSelection") {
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

export function getPhotoStudioSourceUrl(
  projectId: string,
  workspacePath: string,
  version?: string | null
) {
  return buildProjectImageUrl(projectId, workspacePath, {
    mode: "source",
    version,
  })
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
    stroke: layer.stroke ?? undefined,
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

async function createObjectFromLayer(params: {
  fabricModule: PhotoStudioFabricModule
  layerId: string
  entities: PhotoStudioDocument["layers"]["entities"]
  projectId: string
  version?: string | null
}) {
  const layer = params.entities[params.layerId]
  if (!layer) {
    return null
  }

  const { fabricModule } = params

  if (layer.type === "image") {
    const sourceUrl = getPhotoStudioSourceUrl(
      params.projectId,
      layer.workspacePath,
      params.version
    )
    const object = (await fabricModule.FabricImage.fromURL(
      sourceUrl,
      { crossOrigin: "anonymous" },
      { objectCaching: false }
    )) as PhotoStudioRuntimeObject

    applyCommonObjectState(fabricModule, object, layer)
    object.photoStudioWorkspacePath = layer.workspacePath
    object.photoStudioAdjustments = layer.adjustments
    object.photoStudioCrop = layer.crop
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

    applyImageAdjustmentsToObject(fabricModule, object, layer.adjustments)
    return object
  }

  if (layer.type === "text") {
    const object = new fabricModule.Textbox(layer.text, {
      width: layer.transform.width || 320,
      fill: layer.fill,
      fontFamily: layer.fontFamily,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      fontStyle: layer.fontStyle,
      textAlign: layer.textAlign,
    }) as PhotoStudioRuntimeObject

    applyCommonObjectState(fabricModule, object, layer)
    return object
  }

  if (layer.type === "shape") {
    let object: PhotoStudioRuntimeObject

    if (layer.shape === "circle") {
      object = new fabricModule.Circle({
        radius: Math.max(24, layer.transform.width / 2),
        fill: layer.fill,
      }) as PhotoStudioRuntimeObject
    } else if (layer.shape === "ellipse") {
      object = new fabricModule.Ellipse({
        rx: Math.max(24, layer.transform.width / 2),
        ry: Math.max(24, layer.transform.height / 2),
        fill: layer.fill,
      }) as PhotoStudioRuntimeObject
    } else if (layer.shape === "triangle") {
      object = new fabricModule.Triangle({
        width: layer.transform.width,
        height: layer.transform.height,
        fill: layer.fill,
      }) as PhotoStudioRuntimeObject
    } else if (layer.shape === "line") {
      object = new fabricModule.Line([0, 0, layer.transform.width || 240, 0], {
        stroke: layer.stroke ?? layer.fill,
        strokeWidth: layer.strokeWidth ?? 4,
      }) as PhotoStudioRuntimeObject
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
        fill: layer.fill,
      }) as PhotoStudioRuntimeObject
    } else if (layer.shape === 'freehand' && layer.path) {
      object = new fabricModule.Path(layer.path, {
        fill: layer.fill,
        stroke: layer.stroke ?? layer.fill,
        strokeWidth: layer.strokeWidth ?? 4,
      }) as PhotoStudioRuntimeObject
    } else {
      object = new fabricModule.Rect({
        width: layer.transform.width,
        height: layer.transform.height,
        rx: layer.cornerRadius ?? 0,
        ry: layer.cornerRadius ?? 0,
        fill: layer.fill,
      }) as PhotoStudioRuntimeObject
    }

    object.photoStudioShapeKind = layer.shape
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
  entities: PhotoStudioDocument["layers"]["entities"]
}) {
  const { object, entities } = params
  const layerId = object.photoStudioLayerId ?? crypto.randomUUID()
  object.photoStudioLayerId = layerId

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
    stroke: typeof object.stroke === "string" ? object.stroke : null,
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
      crop: object.photoStudioCrop ?? null,
      maskId: object.photoStudioMaskId ?? null,
      adjustments:
        object.photoStudioAdjustments ?? createDefaultPhotoStudioAdjustments(),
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
      fill: typeof object.fill === "string" ? object.fill : "#111111",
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
    fill: typeof object.fill === "string" ? object.fill : "#ffffff",
    fillOpacity: Math.round((object.opacity ?? 1) * 100),
    cornerRadius: (object as RadiusRuntimeObject).rx ?? 0,
    path: object.photoStudioShapeKind === 'freehand' && (object as PathRuntimeObject).path ? (object as PathRuntimeObject).path!.map((cmd: (string | number)[]) => cmd.join(' ')).join(' ') : undefined,
  }

  return layerId
}

export function serializePhotoStudioDocumentFromCanvas(params: {
  canvas: FabricCanvas
  document: PhotoStudioDocument
}): PhotoStudioDocument {
  const document = migratePhotoStudioDocument(params.document)
  const entities: PhotoStudioDocument["layers"]["entities"] = {}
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

  const sourcePaths = Array.from(
    new Set(
      Object.values(entities)
        .filter(
          (layer): layer is PhotoStudioImageLayer => layer.type === "image"
        )
        .map((layer) => layer.workspacePath)
        .filter(Boolean)
    )
  )

  const workspace = findWorkspaceRect(params.canvas)

  return {
    ...document,
    version: 2,
    sourcePaths,
    layers: {
      order,
      entities,
    },
    activeLayerIds: getCanvasSelectionLayerIds(params.canvas),
    canvas: {
      width: workspace?.width ?? document.canvas.width,
      height: workspace?.height ?? document.canvas.height,
      background:
        typeof workspace?.fill === "string"
          ? workspace.fill
          : document.canvas.background,
      pixelRatioBase: document.canvas.pixelRatioBase,
    },
    scene: null,
    updatedAt: new Date().toISOString(),
  }
}

export async function loadPhotoStudioDocumentIntoCanvas(params: {
  fabricModule: PhotoStudioFabricModule
  canvas: FabricCanvas
  document: PhotoStudioDocument
  projectId: string
}) {
  const document = migratePhotoStudioDocument(params.document)
  const canvas = params.canvas

  canvas.clear()

  const workspace = createWorkspaceRect(params.fabricModule, document)
  canvas.add(workspace)
  canvas.sendObjectToBack(workspace)

  const nestedChildIds = new Set<string>()
  for (const layer of Object.values(document.layers.entities)) {
    if (layer.type === "group") {
      layer.childIds.forEach((childId) => nestedChildIds.add(childId))
    }
  }

  const topLevelOrder = document.layers.order.filter((layerId) => {
    return !nestedChildIds.has(layerId)
  })

  const failedAssetPaths: string[] = []

  for (const layerId of topLevelOrder) {
    const layer = document.layers.entities[layerId]
    let object: PhotoStudioRuntimeObject | null = null

    try {
      object = await createObjectFromLayer({
        fabricModule: params.fabricModule,
        layerId,
        entities: document.layers.entities,
        projectId: params.projectId,
        version: document.updatedAt,
      })
    } catch (error) {
      console.error("Failed to load photo studio layer", {
        layerId,
        layerType: layer?.type,
        workspacePath: layer?.type === "image" ? layer.workspacePath : null,
        error,
      })
      if (layer?.type === "image") {
        failedAssetPaths.push(layer.workspacePath)
      }
    }

    if (!object) {
      continue
    }

    canvas.add(object)
  }

  canvas.clipPath = buildWorkspaceClipRect(params.fabricModule, workspace)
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
