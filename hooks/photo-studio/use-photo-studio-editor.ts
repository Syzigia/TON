import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { ChangeEvent } from "react"
import type { Canvas as FabricCanvas } from "fabric"

import {
  getPhotoStudioLibraryShapeByKind,
  isPhotoStudioLibraryShapeKind,
  type PhotoStudioAddShapeKind,
} from "@/lib/photo-studio-shape-library"
import {
  PHOTO_STUDIO_CANVAS_PRESETS,
  PHOTO_STUDIO_PRINT_DPI,
  convertSizeToPixels,
  PHOTO_STUDIO_BLEND_MODES,
  createBasePhotoStudioDocument,
  createBlankPhotoStudioPage,
  createBundledPhotoStudioPresets,
  createDefaultPhotoStudioAdjustments,
  duplicatePhotoStudioPage,
  getActivePage,
  getNextPhotoStudioPageName,
  migratePhotoStudioDocument,
  replaceActivePage,
} from "@/lib/photo-studio-shared"
import {
  applyFramePatternSourceToObject,
  applyImageAdjustmentsToObject,
  applyFrameImageToObject,
  applyImageMaskToObject,
  clearFrameImageFromObject,
  findCanvasObjectByLayerId,
  findWorkspaceRect,
  getCanvasSelectionLayerIds,
  isPhotoStudioSvgAsset,
  getWorkspaceExportBounds,
  isTextObjectType,
  loadPhotoStudioImageObject,
  loadPhotoStudioPageIntoCanvas,
  normalizeFabricFontStyle,
  parseCssGradientToFabric,
  resolvePhotoStudioImageSource,
  serializePhotoStudioPageFromCanvas,
  updateFrameImageOnObject,
  type PhotoStudioFabricModule,
  type PhotoStudioRuntimeObject,
} from "@/lib/photo-studio-fabric-adapter"
import { usePhotoStudioCanvasBootstrap } from "@/hooks/photo-studio/use-photo-studio-canvas-bootstrap"
import { usePhotoStudioCanvasEvents } from "@/hooks/photo-studio/use-photo-studio-canvas-events"
import { usePhotoStudioHistory } from "@/hooks/photo-studio/use-photo-studio-history"
import { usePhotoStudioHotkeys } from "@/hooks/photo-studio/use-photo-studio-hotkeys"
import { usePhotoStudioLoadState } from "@/hooks/photo-studio/use-photo-studio-load-state"
import { usePhotoStudioSelectionUi } from "@/hooks/photo-studio/use-photo-studio-selection-ui"
import { usePhotoStudioSmartGuides } from "@/hooks/photo-studio/use-photo-studio-smart-guides"
import { usePhotoStudioViewport } from "@/hooks/photo-studio/use-photo-studio-viewport"
import { usePhotoStudioPenTool } from "@/hooks/photo-studio/use-photo-studio-pen-tool"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioCanvasAssetRef,
  PhotoStudioBlendMode,
  PhotoStudioCanvas,
  PhotoStudioCanvasUnit,
  PhotoStudioDocument,
  PhotoStudioDocumentSummary,
  PhotoStudioFrameImage,
  PhotoStudioImageMask,
  PhotoStudioPage,
  PhotoStudioPanel,
  PhotoStudioPreset,
  PhotoStudioShapeKind,
  PhotoStudioDrawState,
  PhotoStudioDrawTool,
  PhotoStudioTool,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type UsePhotoStudioEditorProps = {
  projectId: string
  initialFiles: ProjectFileWithUrls[]
  initialDocuments: PhotoStudioDocumentSummary[]
  initialPresets: PhotoStudioPreset[]
  initialDocument: PhotoStudioDocument | null
  initialSourcePath: string | null
}

type SaveState = "saved" | "saving" | "unsaved" | "error"

type ExportOptions = {
  format: "png" | "jpeg" | "pdf"
  quality: number
  pixelRatio: number
  fileName: string
  selectedLayerOnly?: boolean
}

type ImageElementLike = {
  naturalWidth?: number
  naturalHeight?: number
  width?: number
  height?: number
}

type ImageRuntimeObject = PhotoStudioRuntimeObject & {
  getElement?: () => ImageElementLike | undefined
  cropX?: number
  cropY?: number
  setSrc?: (
    src: string,
    options?: {
      crossOrigin?: string
    }
  ) => Promise<unknown> | unknown
}

type EditableTextRuntimeObject = PhotoStudioRuntimeObject & {
  enterEditing?: () => void
}

type GroupRuntimeObject = PhotoStudioRuntimeObject & {
  getObjects?: () => PhotoStudioRuntimeObject[]
}

type BoundsRuntimeObject = PhotoStudioRuntimeObject & {
  getBoundingRect?: () => {
    left: number
    top: number
    width: number
    height: number
  }
}

type PathRuntimeObject = PhotoStudioRuntimeObject & {
  path?: (string | number)[][]
}

type FrameDropPreviewSnapshot = {
  frameId: string
  frameImage: PhotoStudioFrameImage | null
  frameSource: CanvasImageSource | null
  opacity: number
  stroke: PhotoStudioRuntimeObject["stroke"]
  strokeWidth: number
  strokeDashArray: number[] | null | undefined
}

type AddImageAssetOptions = {
  resizeCanvasToImage?: boolean
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getPositiveDimension(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null
}

function getImageObjectDimensions(object: PhotoStudioRuntimeObject) {
  const element = (object as ImageRuntimeObject).getElement?.()
  const width =
    getPositiveDimension(element?.naturalWidth) ??
    getPositiveDimension(element?.width) ??
    getPositiveDimension(object.width)
  const height =
    getPositiveDimension(element?.naturalHeight) ??
    getPositiveDimension(element?.height) ??
    getPositiveDimension(object.height)

  return width && height ? { width, height } : null
}

function createSourceImageCanvas(
  dimensions: { width: number; height: number } | null
): Partial<PhotoStudioCanvas> | undefined {
  if (!dimensions) {
    return undefined
  }

  return {
    width: dimensions.width,
    height: dimensions.height,
    displayUnit: "px",
    displayWidth: dimensions.width,
    displayHeight: dimensions.height,
    dpi: null,
    presetId: null,
  }
}

function getExportExtension(format: "png" | "jpeg" | "pdf") {
  if (format === "jpeg") {
    return "jpg"
  }

  if (format === "pdf") {
    return "pdf"
  }

  return "png"
}

function normalizeExportBaseName(fileName: string) {
  const withoutExtension = fileName.trim().replace(/\.[^.]+$/, "")
  return withoutExtension || "studio-export"
}

function normalizeExportToken(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function getPagedExportFileName(params: {
  baseName: string
  format: "png" | "jpeg" | "pdf"
  pageName: string
  pageIndex: number
  totalPages: number
}) {
  const extension = getExportExtension(params.format)
  if (params.totalPages <= 1) {
    return `${params.baseName}.${extension}`
  }

  const pageNumber = `page-${String(params.pageIndex + 1).padStart(2, "0")}`
  const pageToken = normalizeExportToken(params.pageName)
  const suffix = pageToken ? `${pageNumber}-${pageToken}` : pageNumber
  return `${params.baseName}-${suffix}.${extension}`
}

function getExportFileName(baseName: string, format: "png" | "jpeg" | "pdf") {
  return `${baseName}.${getExportExtension(format)}`
}

async function blobToDataUrl(blob: Blob) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === "string") {
        resolve(result)
        return
      }

      reject(new Error("Could not encode file data"))
    }
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read file"))
    reader.readAsDataURL(blob)
  })
}

async function downloadBlobAsFile(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob)

  const link = document.createElement("a")
  link.href = objectUrl
  link.download = fileName
  link.style.display = "none"
  document.body.appendChild(link)
  link.click()
  link.remove()

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl)
  }, 1000)
}

async function downloadDataUrlAsFile(dataUrl: string, fileName: string) {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  await downloadBlobAsFile(blob, fileName)
}

async function buildPdfBlobFromImages(
  imageDataUrls: Array<{
    dataUrl: string
    pointsWidth: number
    pointsHeight: number
  }>
) {
  if (!imageDataUrls.length) {
    throw new Error("No pages available for PDF export")
  }

  const { PDFDocument } = await import("pdf-lib")
  const pdf = await PDFDocument.create()

  for (const pageInfo of imageDataUrls) {
    const imageResponse = await fetch(pageInfo.dataUrl)
    const imageBytes = await imageResponse.arrayBuffer()
    const image = await pdf.embedPng(imageBytes)

    const page = pdf.addPage([pageInfo.pointsWidth, pageInfo.pointsHeight])
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: pageInfo.pointsWidth,
      height: pageInfo.pointsHeight,
    })
  }

  const pdfBytes = await pdf.save()
  const copiedBytes = Uint8Array.from(pdfBytes)
  return new Blob([copiedBytes], { type: "application/pdf" })
}

async function getExportFailureMessage(response: Response) {
  let details = ""

  try {
    const payload = (await response.json()) as { error?: string }
    if (typeof payload.error === "string" && payload.error.trim()) {
      details = payload.error.trim()
    }
  } catch {
    // Ignore non-JSON error payloads.
  }

  return details
    ? `Export failed (${response.status}): ${details}`
    : `Export failed (${response.status})`
}

function getLayerSummary(
  document: PhotoStudioDocument
): PhotoStudioDocumentSummary {
  const activePage = getActivePage(document) ?? document.pages[0]

  return {
    id: document.id,
    name: document.name,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    sourcePaths: document.sourcePaths,
    canvas: activePage?.canvas ?? createBlankPhotoStudioPage().canvas,
    activePageId: activePage?.id ?? document.activePageId,
    pageCount: document.pages.length,
    thumbnailPath: activePage
      ? `.studio/photo-studio/thumbnails/${document.id}/${activePage.id}.webp`
      : `.studio/photo-studio/thumbnails/${document.id}.webp`,
  }
}

function getDocumentSourcePaths(document: PhotoStudioDocument) {
  return Array.from(
    new Set(
      document.pages.flatMap((page) =>
        Object.values(page.layers.entities).flatMap((layer) => {
          if (layer.type === "image") {
            return layer.workspacePath ? [layer.workspacePath] : []
          }

          if (layer.type === "frame") {
            return layer.workspacePath ? [layer.workspacePath] : []
          }

          return []
        })
      )
    )
  )
}

function getDisplayLayerName(name: string) {
  return name.trim() || "Untitled Layer"
}

function getImageSourceDimensions(object: PhotoStudioRuntimeObject) {
  const element = (object as ImageRuntimeObject).getElement?.()

  return {
    width: Math.max(
      1,
      Math.round(
        element?.naturalWidth ??
          element?.width ??
          object.width ??
          object.getScaledWidth?.() ??
          1
      )
    ),
    height: Math.max(
      1,
      Math.round(
        element?.naturalHeight ??
          element?.height ??
          object.height ??
          object.getScaledHeight?.() ??
          1
      )
    ),
  }
}

function isTextInputTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return Boolean(
    target.closest(
      'input, textarea, [contenteditable="true"], [data-photo-studio-ignore-shortcuts="true"]'
    )
  )
}

function isClosedPhotoStudioPath(object: PhotoStudioRuntimeObject) {
  const path = (object as PathRuntimeObject).path
  if (!Array.isArray(path) || !path.length) {
    return false
  }

  return path.some((command) => {
    const token = command[0]
    return typeof token === "string" && token.toLowerCase() === "z"
  })
}

function getCanvasPointFromClient(params: {
  canvas: FabricCanvas
  canvasElement: HTMLCanvasElement
  clientX: number
  clientY: number
}) {
  const rect = params.canvasElement.getBoundingClientRect()
  const viewport = (params.canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0]) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]

  return {
    x: (params.clientX - rect.left - viewport[4]) / viewport[0],
    y: (params.clientY - rect.top - viewport[5]) / viewport[3],
  }
}

function getViewportPointFromClient(params: {
  canvasElement: HTMLCanvasElement
  clientX: number
  clientY: number
}) {
  const rect = params.canvasElement.getBoundingClientRect()
  return {
    x: params.clientX - rect.left,
    y: params.clientY - rect.top,
  }
}

function isPointInsideBounds(
  point: { x: number; y: number },
  bounds: { left: number; top: number; width: number; height: number }
) {
  return (
    point.x >= bounds.left &&
    point.x <= bounds.left + bounds.width &&
    point.y >= bounds.top &&
    point.y <= bounds.top + bounds.height
  )
}

function getBoundsIntersectionArea(
  left: { left: number; top: number; width: number; height: number },
  right: { left: number; top: number; width: number; height: number }
) {
  const x = Math.max(
    0,
    Math.min(left.left + left.width, right.left + right.width) -
      Math.max(left.left, right.left)
  )
  const y = Math.max(
    0,
    Math.min(left.top + left.height, right.top + right.height) -
      Math.max(left.top, right.top)
  )

  return x * y
}

function getAssetRefFromRuntimeObject(
  object: PhotoStudioRuntimeObject
): PhotoStudioCanvasAssetRef | null {
  if (object.photoStudioLayerType !== "image") {
    return null
  }

  const workspacePath = object.photoStudioWorkspacePath ?? null
  const sourceUrl = object.photoStudioSourceUrl ?? null
  if (!workspacePath && !sourceUrl) {
    return null
  }

  return {
    path: workspacePath,
    name: object.photoStudioLayerName ?? "Image",
    modifiedAt: null,
    sourceKind: object.photoStudioSourceKind ?? "workspace",
    sourceUrl,
    attribution: object.photoStudioAttribution ?? null,
  }
}

function getContextToolbarAnchor(
  canvas: FabricCanvas | null,
  canvasElement: HTMLCanvasElement | null,
  containerElement: HTMLDivElement | null
) {
  if (!canvas || !canvasElement) {
    return null
  }

  const activeObject = canvas.getActiveObject() as
    | BoundsRuntimeObject
    | undefined
  const bounds = activeObject?.getBoundingRect?.()
  if (!bounds) {
    return null
  }

  const canvasRect = canvasElement.getBoundingClientRect()
  const containerRect = containerElement?.getBoundingClientRect()
  const canvasOffsetLeft = containerRect
    ? canvasRect.left - containerRect.left
    : canvasElement.offsetLeft
  const canvasOffsetTop = containerRect
    ? canvasRect.top - containerRect.top
    : canvasElement.offsetTop

  return {
    left: canvasOffsetLeft + bounds.left + bounds.width / 2,
    top: Math.max(canvasOffsetTop + bounds.top - 18, 52),
  }
}

export function usePhotoStudioEditor({
  projectId,
  initialFiles,
  initialDocuments,
  initialPresets,
  initialDocument,
  initialSourcePath,
}: UsePhotoStudioEditorProps) {
  const [documents, setDocuments] = useState(initialDocuments)
  const [projectPresets] = useState<PhotoStudioPreset[]>([
    ...createBundledPhotoStudioPresets(),
    ...initialPresets,
  ])
  const [activeDocument, setActiveDocument] =
    useState<PhotoStudioDocument | null>(
      initialDocument ? migratePhotoStudioDocument(initialDocument) : null
    )
  const [pageThumbnails, setPageThumbnails] = useState<Record<string, string>>(
    {}
  )
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(
    initialDocument
      ? (getActivePage(migratePhotoStudioDocument(initialDocument))
          ?.activeLayerIds ?? [])
      : []
  )
  const [activeTool, setActiveTool] = useState<PhotoStudioTool>("select")
  const [drawState, setDrawState] = useState<PhotoStudioDrawState>({
    drawTool: "brush",
    brushWidth: 10,
    brushColor: "#000000",
  })

  const onDrawToolChange = useCallback((drawTool: PhotoStudioDrawTool) => {
    setDrawState((prev) => ({ ...prev, drawTool }))
  }, [])

  const onBrushWidthChange = useCallback((brushWidth: number) => {
    setDrawState((prev) => ({ ...prev, brushWidth }))
  }, [])

  const onBrushColorChange = useCallback((brushColor: string) => {
    setDrawState((prev) => ({ ...prev, brushColor }))
  }, [])

  const [isLeftPanelCollapsed, setIsLeftPanelCollapsed] = useState(false)
  const [isAdjustmentsPanelOpen, setIsAdjustmentsPanelOpen] = useState(false)
  const [isCropping, setIsCropping] = useState(false)
  const [isEditingFrameImage, setIsEditingFrameImage] = useState(false)
  const cropRectRef = useRef<PhotoStudioRuntimeObject | null>(null)
  const frameDropPreviewRef = useRef<{
    assetKey: string | null
    snapshot: FrameDropPreviewSnapshot | null
  }>({
    assetKey: null,
    snapshot: null,
  })
  const editingFrameIdRef = useRef<string | null>(null)
  const frameImageDraftRef = useRef<PhotoStudioFrameImage | null>(null)
  const frameImageSnapshotRef = useRef<PhotoStudioFrameImage | null>(null)
  const frameImagePointerRef = useRef<{
    isDragging: boolean
    x: number
    y: number
  }>({
    isDragging: false,
    x: 0,
    y: 0,
  })
  const frameEditLockSnapshotRef = useRef<{
    selectable: boolean
    evented: boolean
    lockMovementX: boolean
    lockMovementY: boolean
  } | null>(null)
  const [contextToolbarAnchor, setContextToolbarAnchor] = useState<{
    left: number
    top: number
  } | null>(null)
  const [saveState, setSaveState] = useState<SaveState>(
    initialDocument ? "saved" : "unsaved"
  )
  const [busyLabel, setBusyLabel] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [assetLoadError, setAssetLoadError] = useState<string | null>(null)
  const [lastAttemptedAssetPath, setLastAttemptedAssetPath] = useState<
    string | null
  >(initialSourcePath)
  const [canvasElement, setCanvasElement] = useState<HTMLCanvasElement | null>(
    null
  )
  const [containerElement, setContainerElement] =
    useState<HTMLDivElement | null>(null)

  const canvasRef = useRef<FabricCanvas | null>(null)
  const fabricRef = useRef<PhotoStudioFabricModule | null>(null)
  const activeDocumentRef = useRef<PhotoStudioDocument | null>(
    initialDocument ? migratePhotoStudioDocument(initialDocument) : null
  )
  const saveStateRef = useRef<SaveState>(initialDocument ? "saved" : "unsaved")
  const hydratingRef = useRef(false)
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initialSourceHandledRef = useRef(false)

  const history = usePhotoStudioHistory()
  const {
    canvasInstance,
    fabricModule,
    surfaceState,
    surfaceError,
    retrySurface,
  } = usePhotoStudioCanvasBootstrap({
    canvasElement,
    containerElement,
  })
  const { zoom, fitToScreen, setCanvasZoom, zoomIn, zoomOut } =
    usePhotoStudioViewport({
      canvas: canvasInstance,
      container: containerElement,
      fabricModule,
    })

  const activePage = useMemo(() => {
    if (!activeDocument) {
      return null
    }

    return getActivePage(activeDocument)
  }, [activeDocument])

  const selectedLayers = useMemo(() => {
    if (!activePage) {
      return []
    }

    return selectedLayerIds
      .map((layerId) => activePage.layers.entities[layerId])
      .filter(Boolean)
  }, [activePage, selectedLayerIds])

  const activeLayer = useMemo(() => {
    if (selectedLayers.length !== 1) {
      return null
    }

    return selectedLayers[0]
  }, [selectedLayers])

  const topLevelLayers = useMemo(() => {
    if (!activePage) {
      return []
    }

    return [...activePage.layers.order]
      .reverse()
      .map((layerId) => activePage.layers.entities[layerId])
      .filter(Boolean)
  }, [activePage])

  const activePanel = useMemo<PhotoStudioPanel>(() => {
    if (activeTool === "select" || activeTool === "images") {
      return "workspace"
    }

    if (activeTool === "layers") {
      return "layers"
    }

    return activeTool as Exclude<PhotoStudioPanel, "workspace">
  }, [activeTool])

  const selectionUi = usePhotoStudioSelectionUi({
    selectedCount: selectedLayerIds.length,
  })

  const openAdjustmentsPanel = useCallback(() => {
    if (selectedLayers.length === 1 && activeLayer?.type === "image") {
      setIsAdjustmentsPanelOpen(true)
    }
  }, [activeLayer, selectedLayers.length])

  const closeAdjustmentsPanel = useCallback(() => {
    setIsAdjustmentsPanelOpen(false)
  }, [])

  const setCanvasNode = useCallback((node: HTMLCanvasElement | null) => {
    setCanvasElement(node)
  }, [])

  const setContainerNode = useCallback((node: HTMLDivElement | null) => {
    setContainerElement(node)
  }, [])

  const syncSelectionFromCanvas = useCallback(() => {
    const canvas = canvasRef.current
    setSelectedLayerIds(getCanvasSelectionLayerIds(canvas))
    setContextToolbarAnchor(
      getContextToolbarAnchor(canvas, canvasElement, containerElement)
    )
  }, [canvasElement, containerElement])

  const getEditingFrameObject = useCallback(() => {
    const canvas = canvasRef.current
    const frameId = editingFrameIdRef.current
    if (!canvas || !frameId) {
      return null
    }

    const object = findCanvasObjectByLayerId(canvas, frameId)
    return object?.photoStudioLayerType === "frame" ? object : null
  }, [])

  const findFrameAtViewportPoint = useCallback(
    (point: { x: number; y: number }, excludeId?: string | null) => {
      const canvas = canvasRef.current
      if (!canvas) {
        return null
      }

      return (
        ([...canvas.getObjects()].reverse().find((candidate) => {
          const runtimeObject = candidate as PhotoStudioRuntimeObject
          if (
            runtimeObject.photoStudioLayerType !== "frame" ||
            runtimeObject.photoStudioLayerId === excludeId
          ) {
            return false
          }

          const bounds = (
            runtimeObject as BoundsRuntimeObject
          ).getBoundingRect?.()
          return bounds ? isPointInsideBounds(point, bounds) : false
        }) as PhotoStudioRuntimeObject | undefined) ?? null
      )
    },
    []
  )

  const findBestFrameForImageObject = useCallback(
    (imageObject: PhotoStudioRuntimeObject) => {
      const canvas = canvasRef.current
      const imageBounds = (
        imageObject as BoundsRuntimeObject
      ).getBoundingRect?.()
      if (!canvas || !imageBounds) {
        return null
      }

      const imageArea = Math.max(1, imageBounds.width * imageBounds.height)
      let bestMatch: {
        object: PhotoStudioRuntimeObject
        overlap: number
      } | null = null

      for (const candidate of [...canvas.getObjects()].reverse()) {
        const runtimeObject = candidate as PhotoStudioRuntimeObject
        if (
          runtimeObject === imageObject ||
          runtimeObject.photoStudioLayerType !== "frame"
        ) {
          continue
        }

        const frameBounds = (
          runtimeObject as BoundsRuntimeObject
        ).getBoundingRect?.()
        if (!frameBounds) {
          continue
        }

        const overlap =
          getBoundsIntersectionArea(imageBounds, frameBounds) / imageArea
        const imageCenter = {
          x: imageBounds.left + imageBounds.width / 2,
          y: imageBounds.top + imageBounds.height / 2,
        }
        const isCenterInside = isPointInsideBounds(imageCenter, frameBounds)

        if (!isCenterInside && overlap < 0.2) {
          continue
        }

        if (!bestMatch || overlap > bestMatch.overlap) {
          bestMatch = {
            object: runtimeObject,
            overlap,
          }
        }
      }

      return bestMatch?.object ?? null
    },
    []
  )

  const clearFrameDropPreview = useCallback(
    (options?: { restore?: boolean }) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const previewState = frameDropPreviewRef.current
      const snapshot = previewState.snapshot
      if (!canvas || !snapshot) {
        frameDropPreviewRef.current = {
          assetKey: null,
          snapshot: null,
        }
        return
      }

      const object = findCanvasObjectByLayerId(canvas, snapshot.frameId)
      if (object?.photoStudioLayerType === "frame") {
        if (options?.restore !== false) {
          if (fabricModule && snapshot.frameSource) {
            applyFramePatternSourceToObject({
              fabricModule,
              object,
              source: snapshot.frameSource,
              frameImage: snapshot.frameImage,
            })
          } else {
            clearFrameImageFromObject(object)
          }
        }

        object.set({
          opacity: snapshot.opacity,
          stroke: snapshot.stroke,
          strokeWidth: snapshot.strokeWidth,
          strokeDashArray: snapshot.strokeDashArray ?? null,
        })
        object.setCoords()
        canvas.requestRenderAll()
      }

      frameDropPreviewRef.current = {
        assetKey: null,
        snapshot: null,
      }
    },
    []
  )

  const previewFrameDrop = useCallback(
    async (
      frameObject: PhotoStudioRuntimeObject | null,
      asset: PhotoStudioCanvasAssetRef | null
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      if (!canvas || !fabricModule || !frameObject || !asset) {
        clearFrameDropPreview()
        return
      }

      const assetKey = JSON.stringify({
        path: asset.path ?? null,
        sourceUrl: asset.sourceUrl ?? null,
        name: asset.name,
      })
      const currentPreview = frameDropPreviewRef.current.snapshot
      if (
        currentPreview?.frameId === frameObject.photoStudioLayerId &&
        frameDropPreviewRef.current.assetKey === assetKey
      ) {
        return
      }

      clearFrameDropPreview()

      frameDropPreviewRef.current = {
        assetKey,
        snapshot: {
          frameId: frameObject.photoStudioLayerId ?? "",
          frameImage: frameObject.photoStudioFrameImage
            ? { ...frameObject.photoStudioFrameImage }
            : null,
          frameSource: frameObject.photoStudioFrameSource ?? null,
          opacity: frameObject.opacity ?? 1,
          stroke: frameObject.stroke,
          strokeWidth: frameObject.strokeWidth ?? 0,
          strokeDashArray: Array.isArray(frameObject.strokeDashArray)
            ? [...frameObject.strokeDashArray]
            : (frameObject.strokeDashArray ?? null),
        },
      }

      await applyFrameImageToObject({
        fabricModule,
        object: frameObject,
        projectId,
        workspacePath: asset.path ?? "",
        sourceUrl: asset.sourceUrl ?? null,
        version: asset.modifiedAt,
        frameImage: frameObject.photoStudioFrameImage ?? null,
      })

      frameObject.set({
        opacity: Math.max(0.72, (frameObject.opacity ?? 1) * 0.82),
        stroke: "#19b8aa",
        strokeWidth: Math.max(2, frameObject.strokeWidth ?? 0),
        strokeDashArray: null,
      })
      frameObject.setCoords()
      canvas.requestRenderAll()
    },
    [clearFrameDropPreview, projectId]
  )

  const buildDocumentFromCanvas = useCallback(
    (document: PhotoStudioDocument) => {
      const canvas = canvasRef.current
      const currentPage = getActivePage(document)
      if (!canvas || !currentPage) {
        return document
      }

      const serializedPage = serializePhotoStudioPageFromCanvas({
        canvas,
        page: currentPage,
      })
      const nextDocument = replaceActivePage(document, serializedPage)

      return {
        ...nextDocument,
        sourcePaths: getDocumentSourcePaths(nextDocument),
      } satisfies PhotoStudioDocument
    },
    []
  )

  const syncDocumentFromCanvas = useCallback(
    (pushHistory = true) => {
      const canvas = canvasRef.current
      const current = activeDocumentRef.current
      if (!canvas || !current || hydratingRef.current) {
        return
      }

      const next = buildDocumentFromCanvas(current)

      if (pushHistory) {
        history.push(current)
      }

      activeDocumentRef.current = next
      setActiveDocument(next)
      setSelectedLayerIds(getActivePage(next)?.activeLayerIds ?? [])
      setSaveState("unsaved")
    },
    [buildDocumentFromCanvas, history]
  )

  const patchActivePageState = useCallback(
    (updater: (page: PhotoStudioPage) => PhotoStudioPage) => {
      const currentDocument = activeDocumentRef.current
      const currentPage = currentDocument
        ? getActivePage(currentDocument)
        : null
      if (!currentDocument || !currentPage) {
        return
      }

      history.push(currentDocument)
      const nextPage = {
        ...updater(currentPage),
        updatedAt: new Date().toISOString(),
      }
      const nextDocument = replaceActivePage(currentDocument, nextPage)
      const syncedDocument = {
        ...nextDocument,
        sourcePaths: getDocumentSourcePaths(nextDocument),
      } satisfies PhotoStudioDocument

      activeDocumentRef.current = syncedDocument
      setActiveDocument(syncedDocument)
      setSelectedLayerIds(nextPage.activeLayerIds)
      setSaveState("unsaved")
    },
    [history]
  )

  const hydrateCanvasFromDocument = useCallback(
    async (document: PhotoStudioDocument) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentPage = getActivePage(document)
      if (!canvas || !fabricModule || !currentPage) {
        return
      }

      hydratingRef.current = true
      setBusyLabel("Loading document")
      setLoadError(null)
      setAssetLoadError(null)

      try {
        if (process.env.NODE_ENV === "development") {
          const imageLayers = currentPage.layers.order.flatMap((layerId) => {
            const layer = currentPage.layers.entities[layerId]
            if (layer?.type !== "image") return []
            return [
              {
                layerId,
                name: layer.name,
                workspacePath: layer.workspacePath,
                sourceKind: layer.sourceKind ?? "workspace",
                sourceUrl: layer.sourceUrl ?? null,
                tintColor: layer.tintColor ?? null,
                transform: layer.transform,
              },
            ]
          })
          console.info("[photo-studio] hydrate:page", {
            documentId: document.id,
            documentName: document.name,
            pageId: currentPage.id,
            pageName: currentPage.name,
            projectId,
            imageLayerCount: imageLayers.length,
            imageLayers,
          })
        }

        const result = await loadPhotoStudioPageIntoCanvas({
          fabricModule,
          canvas,
          page: currentPage,
          projectId,
        })
        if (result.failedAssetPaths.length) {
          console.warn("[photo-studio] hydrate:failed-assets", {
            documentId: document.id,
            pageId: currentPage.id,
            failedAssetPaths: result.failedAssetPaths,
          })
          setLastAttemptedAssetPath(result.failedAssetPaths[0] ?? null)
          const failedPaths = result.failedAssetPaths.slice(0, 3).join(", ")
          const suffix =
            result.failedAssetPaths.length > 3
              ? ` and ${result.failedAssetPaths.length - 3} more`
              : ""
          setAssetLoadError(
            `One or more project assets could not be rendered on the canvas: ${failedPaths}${suffix}.`
          )
        }
        syncSelectionFromCanvas()
        fitToScreen()
      } catch (error) {
        console.error(error)
        setLoadError("The document could not be loaded.")
      } finally {
        hydratingRef.current = false
        setBusyLabel(null)
      }
    },
    [fitToScreen, projectId, syncSelectionFromCanvas]
  )

  const openDocument = useCallback(
    async (
      document: PhotoStudioDocument,
      options?: { resetHistory?: boolean }
    ) => {
      const migrated = migratePhotoStudioDocument(document)
      const currentPage = getActivePage(migrated)
      activeDocumentRef.current = migrated
      setActiveDocument(migrated)
      setSelectedLayerIds(currentPage?.activeLayerIds ?? [])
      setSaveState("saved")
      if (options?.resetHistory) {
        history.reset()
      }
      await hydrateCanvasFromDocument(migrated)
    },
    [history, hydrateCanvasFromDocument]
  )

  const saveDocumentNow = useCallback(async () => {
    const current = activeDocumentRef.current
    const canvas = canvasRef.current
    if (!current) {
      return
    }

    setSaveState("saving")
    try {
      const document = buildDocumentFromCanvas(current)
      activeDocumentRef.current = document
      setActiveDocument(document)

      const response = await fetch(
        `/api/projects/${projectId}/photo-studio/documents/${document.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ document }),
        }
      )

      if (!response.ok) {
        throw new Error("Failed to save document")
      }

      const payload = (await response.json()) as {
        document: PhotoStudioDocument
      }
      const savedDocument = migratePhotoStudioDocument(payload.document)
      activeDocumentRef.current = savedDocument
      setActiveDocument(savedDocument)
      setSaveState("saved")

      setDocuments((current) => {
        const next = current.filter((item) => item.id !== savedDocument.id)
        return [getLayerSummary(savedDocument), ...next].sort((left, right) =>
          right.updatedAt.localeCompare(left.updatedAt)
        )
      })

      const savedPage = getActivePage(savedDocument)
      if (canvas && savedPage) {
        const thumbnailDataUrl = canvas.toDataURL({
          format: "png",
          multiplier: Math.max(
            0.18,
            320 /
              Math.max(
                savedPage.canvas.width || 1,
                savedPage.canvas.height || 1
              )
          ),
        })

        setPageThumbnails((currentMap) => ({
          ...currentMap,
          [savedPage.id]: thumbnailDataUrl,
        }))

        await fetch(
          `/api/projects/${projectId}/photo-studio/documents/${savedDocument.id}/thumbnail`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              dataUrl: thumbnailDataUrl,
              pageId: savedPage.id,
            }),
          }
        )
      }
    } catch (error) {
      console.error(error)
      setSaveState("error")
    }
  }, [buildDocumentFromCanvas, projectId])

  const queueAutosave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
    }

    autosaveTimerRef.current = setTimeout(() => {
      void saveDocumentNow()
    }, 800)
  }, [saveDocumentNow])

  const createBlankDocument = useCallback(
    async (params?: {
      name?: string
      sourcePath?: string | null
      canvas?: Partial<PhotoStudioCanvas>
    }) => {
      const document = createBasePhotoStudioDocument({
        name: params?.name,
        sourcePath: params?.sourcePath ?? null,
        canvas: params?.canvas,
      })
      await openDocument(document, { resetHistory: true })
      setSaveState("unsaved")
      return document
    },
    [openDocument]
  )

  const updateLayerObject = useCallback(
    async (
      layerId: string,
      mutator: (object: PhotoStudioRuntimeObject) => void | Promise<void>
    ) => {
      const canvas = canvasRef.current
      if (!canvas) {
        return
      }

      const object = findCanvasObjectByLayerId(canvas, layerId)
      if (!object) {
        return
      }

      const currentDocument = activeDocumentRef.current
      if (currentDocument) {
        history.push(currentDocument)
      }

      await mutator(object)
      object.setCoords()
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const fillFrameObjectWithAsset = useCallback(
    async (
      object: PhotoStudioRuntimeObject,
      asset: PhotoStudioCanvasAssetRef
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      if (!canvas || !fabricModule) {
        return
      }

      object.photoStudioWorkspacePath = asset.path ?? ""
      object.photoStudioSourceKind = asset.sourceKind ?? "workspace"
      object.photoStudioSourceUrl = asset.sourceUrl ?? null
      object.photoStudioAttribution = asset.attribution ?? null

      await applyFrameImageToObject({
        fabricModule,
        object,
        projectId,
        workspacePath: asset.path ?? "",
        sourceUrl: asset.sourceUrl ?? null,
        version: asset.modifiedAt,
        frameImage: null,
      })

      canvas.setActiveObject(object)
      object.setCoords()
    },
    [projectId]
  )

  const insertStandaloneImageAsset = useCallback(
    async (
      asset: PhotoStudioCanvasAssetRef,
      options?: AddImageAssetOptions
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const workspace = findWorkspaceRect(canvas)
      if (!canvas || !fabricModule) {
        return
      }

      const object = await loadPhotoStudioImageObject({
        fabricModule,
        projectId,
        workspacePath: asset.path ?? "",
        sourceUrl: asset.sourceUrl ?? null,
        version: asset.modifiedAt,
      })

      const sourceDimensions =
        getImageObjectDimensions(object) ??
        (asset.imageWidth && asset.imageHeight
          ? {
              width: asset.imageWidth,
              height: asset.imageHeight,
            }
          : null)

      if (workspace && options?.resizeCanvasToImage && sourceDimensions) {
        workspace.set({
          width: sourceDimensions.width,
          height: sourceDimensions.height,
        })
        workspace.setCoords()

        const currentDocument = activeDocumentRef.current
        const currentPage = currentDocument
          ? getActivePage(currentDocument)
          : null
        if (currentDocument && currentPage) {
          const patchedPage: PhotoStudioPage = {
            ...currentPage,
            canvas: {
              ...currentPage.canvas,
              ...createSourceImageCanvas(sourceDimensions),
            },
            updatedAt: new Date().toISOString(),
          }
          const replaced = replaceActivePage(currentDocument, patchedPage)
          activeDocumentRef.current = replaced
          setActiveDocument(replaced)
        }
      }

      const workspaceWidth = workspace?.width ?? 1200
      const workspaceHeight = workspace?.height ?? 900
      const objectWidth = object.width ?? sourceDimensions?.width ?? 1
      const objectHeight = object.height ?? sourceDimensions?.height ?? 1
      const longestEdge = Math.max(objectWidth, objectHeight)
      const isSvgAsset = (asset.path ?? "").toLowerCase().endsWith(".svg")
      const targetWidth = Math.max(240, workspaceWidth * 0.58)
      const targetIconSize = Math.min(220, Math.max(120, workspaceWidth * 0.18))
      const ratio =
        options?.resizeCanvasToImage && sourceDimensions
          ? Math.min(
              workspaceWidth / Math.max(1, objectWidth),
              workspaceHeight / Math.max(1, objectHeight)
            )
          : isSvgAsset
            ? Math.min(12, targetIconSize / longestEdge)
            : Math.min(1, targetWidth / longestEdge)

      object.scale(ratio)
      object.set({
        left:
          (workspace?.left ?? 0) +
          (workspaceWidth - (object.getScaledWidth?.() ?? 0)) / 2,
        top:
          (workspace?.top ?? 0) +
          (workspaceHeight - (object.getScaledHeight?.() ?? 0)) / 2,
        globalCompositeOperation: "source-over",
      })
      object.photoStudioLayerId = crypto.randomUUID()
      object.photoStudioLayerType = "image"
      object.photoStudioLayerName = asset.name.replace(/\.[^.]+$/, "")
      object.photoStudioWorkspacePath = asset.path ?? ""
      object.photoStudioSourceKind = asset.sourceKind ?? "workspace"
      object.photoStudioSourceUrl = asset.sourceUrl ?? null
      object.photoStudioAttribution = asset.attribution ?? null
      object.photoStudioTintColor = null
      object.photoStudioAdjustments = createDefaultPhotoStudioAdjustments()
      object.photoStudioMask = null

      canvas.add(object)
      canvas.setActiveObject(object)
    },
    [projectId]
  )

  const addImageAsset = useCallback(
    async (
      asset: PhotoStudioCanvasAssetRef,
      options?: AddImageAssetOptions
    ) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas) {
        return
      }

      setBusyLabel(`Adding ${asset.name}`)
      setLastAttemptedAssetPath(asset.path ?? asset.sourceUrl ?? asset.name)
      setAssetLoadError(null)
      try {
        const activeObject = canvas.getActiveObject() as
          | PhotoStudioRuntimeObject
          | undefined
        if (activeObject?.photoStudioLayerType === "frame") {
          if (currentDocument) {
            history.push(currentDocument)
          }
          await fillFrameObjectWithAsset(activeObject, asset)
          if (hydratingRef.current) return
          canvas.requestRenderAll()
          syncDocumentFromCanvas(false)
          return
        }

        if (currentDocument) {
          history.push(currentDocument)
        }
        await insertStandaloneImageAsset(asset, options)
        if (hydratingRef.current) return
        canvas.requestRenderAll()
        syncDocumentFromCanvas(false)
        if (options?.resizeCanvasToImage) {
          fitToScreen()
        }
      } catch (error) {
        console.error(error)
        setAssetLoadError(`Could not load "${asset.name}" into the canvas.`)
      } finally {
        setBusyLabel(null)
      }
    },
    [
      fillFrameObjectWithAsset,
      fitToScreen,
      history,
      insertStandaloneImageAsset,
      syncDocumentFromCanvas,
    ]
  )

  const addImageFromWorkspace = useCallback(
    async (file: ProjectFileWithUrls) => {
      await addImageAsset({
        path: file.path,
        name: file.name,
        modifiedAt: file.modifiedAt,
        imageWidth: file.imageWidth ?? null,
        imageHeight: file.imageHeight ?? null,
      })
    },
    [addImageAsset]
  )

  const dropImageAsset = useCallback(
    async (
      asset: PhotoStudioCanvasAssetRef,
      clientX: number,
      clientY: number
    ) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      const domCanvas =
        canvasElement ??
        (canvas as unknown as { upperCanvasEl?: HTMLCanvasElement })
          ?.upperCanvasEl ??
        null
      if (!canvas || !domCanvas) {
        return
      }

      setBusyLabel(`Adding ${asset.name}`)
      setLastAttemptedAssetPath(asset.path ?? asset.sourceUrl ?? asset.name)
      setAssetLoadError(null)

      try {
        const point = getViewportPointFromClient({
          canvasElement: domCanvas,
          clientX,
          clientY,
        })
        const targetFrame = findFrameAtViewportPoint(point)

        if (currentDocument) {
          history.push(currentDocument)
        }

        if (targetFrame) {
          await fillFrameObjectWithAsset(targetFrame, asset)
          clearFrameDropPreview({ restore: false })
        } else {
          clearFrameDropPreview()
          await insertStandaloneImageAsset(asset)
        }

        if (hydratingRef.current) return
        canvas.requestRenderAll()
        syncDocumentFromCanvas(false)
      } catch (error) {
        console.error(error)
        setAssetLoadError(`Could not load "${asset.name}" into the canvas.`)
      } finally {
        setBusyLabel(null)
      }
    },
    [
      canvasElement,
      clearFrameDropPreview,
      findFrameAtViewportPoint,
      fillFrameObjectWithAsset,
      history,
      insertStandaloneImageAsset,
      syncDocumentFromCanvas,
    ]
  )

  const hoverImageAsset = useCallback(
    async (
      asset: PhotoStudioCanvasAssetRef,
      clientX: number,
      clientY: number
    ) => {
      const canvas = canvasRef.current
      const domCanvas =
        canvasElement ??
        (canvas as unknown as { upperCanvasEl?: HTMLCanvasElement })
          ?.upperCanvasEl ??
        null
      if (!canvas || !domCanvas || isCropping || isEditingFrameImage) {
        clearFrameDropPreview()
        return
      }

      const point = getViewportPointFromClient({
        canvasElement: domCanvas,
        clientX,
        clientY,
      })
      const frameObject = findFrameAtViewportPoint(point)
      await previewFrameDrop(frameObject, asset)
    },
    [
      canvasElement,
      clearFrameDropPreview,
      findFrameAtViewportPoint,
      isCropping,
      isEditingFrameImage,
      previewFrameDrop,
    ]
  )

  const createFromSource = useCallback(
    async (sourcePath: string) => {
      const file = initialFiles.find((item) => item.path === sourcePath)
      const fallbackName = sourcePath.split("/").pop() || "Image"
      const sourceDimensions =
        file?.imageWidth && file.imageHeight
          ? { width: file.imageWidth, height: file.imageHeight }
          : null
      const document = await createBlankDocument({
        name: (file?.name ?? fallbackName).replace(/\.[^.]+$/, ""),
        sourcePath,
        canvas: createSourceImageCanvas(sourceDimensions),
      })

      activeDocumentRef.current = document
      setActiveDocument(document)
      setSaveState("unsaved")

      await addImageAsset(
        {
          path: file?.path ?? sourcePath,
          name: file?.name ?? fallbackName,
          modifiedAt: file?.modifiedAt ?? null,
          imageWidth: file?.imageWidth ?? null,
          imageHeight: file?.imageHeight ?? null,
        },
        {
          resizeCanvasToImage: true,
        }
      )
    },
    [addImageAsset, createBlankDocument, initialFiles]
  )

  const addText = useCallback(
    (
      preset?: Partial<{
        text: string
        width: number
        fill: string
        fontFamily: string
        fontSize: number
        fontWeight: string
        fontStyle: string
      }>
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      const workspace = findWorkspaceRect(canvas)
      if (!canvas || !fabricModule) {
        return
      }

      if (currentDocument) {
        history.push(currentDocument)
      }

      const object = new fabricModule.Textbox(preset?.text ?? "Headline", {
        width: preset?.width ?? 320,
        left: (workspace?.left ?? 0) + 120,
        top: (workspace?.top ?? 0) + 120,
        fill: preset?.fill ?? "#111111",
        fontFamily: preset?.fontFamily ?? "Georgia",
        fontSize: preset?.fontSize ?? 62,
        fontWeight: preset?.fontWeight ?? "600",
        fontStyle: normalizeFabricFontStyle(preset?.fontStyle),
        textAlign: "left",
        lineHeight: 1.16,
        charSpacing: 0,
        objectCaching: false,
      }) as PhotoStudioRuntimeObject
      object.photoStudioLayerId = crypto.randomUUID()
      object.photoStudioLayerType = "text"
      object.photoStudioLayerName = "Text Layer"
      canvas.add(object)
      canvas.setActiveObject(object)
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
      ;(object as EditableTextRuntimeObject).enterEditing?.()
    },
    [history, syncDocumentFromCanvas]
  )

  const addShape = useCallback(
    (kind: PhotoStudioAddShapeKind) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const workspace = findWorkspaceRect(canvas)
      const currentDocument = activeDocumentRef.current
      if (!canvas || !fabricModule) {
        return
      }

      if (currentDocument) {
        history.push(currentDocument)
      }

      let object: PhotoStudioRuntimeObject
      if (isPhotoStudioLibraryShapeKind(kind)) {
        const libraryShape = getPhotoStudioLibraryShapeByKind(kind)
        if (!libraryShape) {
          return
        }

        object = new fabricModule.Path(libraryShape.path, {
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
          scaleX: 0.28,
          scaleY: 0.28,
        }) as PhotoStudioRuntimeObject
        object.photoStudioShapeKind = "freehand"
      } else if (kind === "circle") {
        object = new fabricModule.Circle({
          radius: 90,
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
        }) as PhotoStudioRuntimeObject
      } else if (kind === "ellipse") {
        object = new fabricModule.Ellipse({
          rx: 140,
          ry: 88,
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
        }) as PhotoStudioRuntimeObject
      } else if (kind === "triangle") {
        object = new fabricModule.Triangle({
          width: 220,
          height: 190,
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
        }) as PhotoStudioRuntimeObject
      } else if (kind === "line") {
        object = new fabricModule.Line([0, 0, 260, 0], {
          stroke: "#28353d",
          strokeWidth: 4,
        }) as PhotoStudioRuntimeObject
      } else if (kind === "star") {
        // A simple 5-pointed star polygon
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
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
        }) as PhotoStudioRuntimeObject
      } else {
        object = new fabricModule.Rect({
          width: 240,
          height: 160,
          fill: "#f3efe8",
          stroke: "#28353d",
          strokeWidth: 2,
        }) as PhotoStudioRuntimeObject
      }

      object.set({
        left: (workspace?.left ?? 0) + 160,
        top: (workspace?.top ?? 0) + 160,
        objectCaching: false,
      })
      object.photoStudioLayerId = crypto.randomUUID()
      object.photoStudioLayerType = "shape"
      object.photoStudioLayerName = `${kind} shape`
      if (!object.photoStudioShapeKind) {
        object.photoStudioShapeKind = kind as PhotoStudioShapeKind
      }
      canvas.add(object)
      canvas.setActiveObject(object)
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const convertSelectionToFrame = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !currentDocument) {
      return
    }

    const object = canvas.getActiveObject() as
      | PhotoStudioRuntimeObject
      | undefined
    if (
      !object ||
      object.type === "activeSelection" ||
      object.type === "activeselection"
    ) {
      return
    }

    if (
      object.photoStudioLayerType !== "shape" ||
      !object.photoStudioShapeKind
    ) {
      return
    }

    if (object.photoStudioShapeKind === "line") {
      return
    }

    if (
      object.photoStudioShapeKind === "freehand" &&
      !isClosedPhotoStudioPath(object)
    ) {
      return
    }

    history.push(currentDocument)
    const fill =
      typeof object.fill === "string" && object.fill.trim().length > 0
        ? object.fill
        : "#e7ded0"

    object.photoStudioLayerType = "frame"
    object.photoStudioLayerName = `${object.photoStudioLayerName ?? "Shape"} Frame`
    object.photoStudioFrameFill = fill
    object.photoStudioFrameImage = null
    clearFrameImageFromObject(object)
    object.setCoords()
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const clearSelectedFrame = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !currentDocument) {
      return
    }

    const object = canvas.getActiveObject() as
      | PhotoStudioRuntimeObject
      | undefined
    if (!object || object.photoStudioLayerType !== "frame") {
      return
    }

    history.push(currentDocument)
    clearFrameImageFromObject(object)
    object.setCoords()
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const finishFrameImageEditSession = useCallback(() => {
    const canvas = canvasRef.current
    const object = getEditingFrameObject()
    const lockSnapshot = frameEditLockSnapshotRef.current

    if (object && lockSnapshot) {
      object.set({
        selectable: lockSnapshot.selectable,
        evented: lockSnapshot.evented,
        lockMovementX: lockSnapshot.lockMovementX,
        lockMovementY: lockSnapshot.lockMovementY,
      })
      if (canvas) {
        canvas.setActiveObject(object)
      }
    }

    frameEditLockSnapshotRef.current = null
    frameImagePointerRef.current = {
      isDragging: false,
      x: 0,
      y: 0,
    }
    editingFrameIdRef.current = null
    frameImageSnapshotRef.current = null
    frameImageDraftRef.current = null
    setIsEditingFrameImage(false)
    if (canvas) {
      canvas.selection = true
      canvas.requestRenderAll()
    }
  }, [getEditingFrameObject])

  const startFrameImageEdit = useCallback(() => {
    const canvas = canvasRef.current
    const object = canvas?.getActiveObject() as
      | PhotoStudioRuntimeObject
      | undefined
    if (!canvas || !object || object.photoStudioLayerType !== "frame") {
      return
    }

    if (!object.photoStudioFrameSource) {
      return
    }

    frameEditLockSnapshotRef.current = {
      selectable: object.selectable !== false,
      evented: object.evented !== false,
      lockMovementX: Boolean(object.lockMovementX),
      lockMovementY: Boolean(object.lockMovementY),
    }
    frameImageSnapshotRef.current = object.photoStudioFrameImage
      ? { ...object.photoStudioFrameImage }
      : { zoom: 1, offsetX: 0, offsetY: 0 }
    frameImageDraftRef.current = frameImageSnapshotRef.current
      ? { ...frameImageSnapshotRef.current }
      : null
    editingFrameIdRef.current = object.photoStudioLayerId ?? null
    frameImagePointerRef.current = {
      isDragging: false,
      x: 0,
      y: 0,
    }

    canvas.selection = false
    object.set({
      selectable: false,
      evented: false,
      lockMovementX: true,
      lockMovementY: true,
    })
    setIsEditingFrameImage(true)
    canvas.requestRenderAll()
  }, [])

  const cancelFrameImageEdit = useCallback(() => {
    const fabricModule = fabricRef.current
    const object = getEditingFrameObject()
    const snapshot = frameImageSnapshotRef.current

    if (fabricModule && object && object.photoStudioFrameSource) {
      updateFrameImageOnObject({
        fabricModule,
        object,
        frameImage: snapshot ?? { zoom: 1, offsetX: 0, offsetY: 0 },
      })
      object.setCoords()
    }

    finishFrameImageEditSession()
  }, [finishFrameImageEditSession, getEditingFrameObject])

  const applyFrameImageEdit = useCallback(() => {
    const currentDocument = activeDocumentRef.current
    const object = getEditingFrameObject()
    if (!currentDocument || !object) {
      finishFrameImageEditSession()
      return
    }

    history.push(currentDocument)
    object.setCoords()
    finishFrameImageEditSession()
    syncDocumentFromCanvas(false)
  }, [
    finishFrameImageEditSession,
    getEditingFrameObject,
    history,
    syncDocumentFromCanvas,
  ])

  const deleteSelection = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas) {
      return
    }

    const objects = canvas.getActiveObjects() as PhotoStudioRuntimeObject[]
    if (!objects.length) {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    objects.forEach((object) => {
      if (!object.lockMovementX) {
        canvas.remove(object)
      }
    })
    canvas.discardActiveObject()
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const duplicateSelection = useCallback(async () => {
    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !fabricModule) {
      return
    }

    const objects = canvas.getActiveObjects() as PhotoStudioRuntimeObject[]
    if (!objects.length) {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    for (const object of objects) {
      const clone = (await object.clone()) as PhotoStudioRuntimeObject
      clone.set({
        left: (object.left ?? 0) + 28,
        top: (object.top ?? 0) + 28,
      })
      clone.photoStudioLayerId = crypto.randomUUID()
      clone.photoStudioLayerType = object.photoStudioLayerType
      clone.photoStudioLayerName = `${object.photoStudioLayerName ?? "Layer"} Copy`
      clone.photoStudioWorkspacePath = object.photoStudioWorkspacePath
      clone.photoStudioSourceKind = object.photoStudioSourceKind
      clone.photoStudioSourceUrl = object.photoStudioSourceUrl ?? null
      clone.photoStudioAttribution = object.photoStudioAttribution ?? null
      clone.photoStudioTintColor = object.photoStudioTintColor ?? null
      clone.photoStudioShapeKind = object.photoStudioShapeKind
      clone.photoStudioAdjustments = object.photoStudioAdjustments
        ? { ...object.photoStudioAdjustments }
        : undefined
      clone.photoStudioCrop = object.photoStudioCrop
        ? { ...object.photoStudioCrop }
        : null
      clone.photoStudioMask = object.photoStudioMask
        ? structuredClone(object.photoStudioMask)
        : null
      clone.photoStudioMaskId = object.photoStudioMaskId ?? null
      clone.photoStudioFrameFill = object.photoStudioFrameFill ?? null
      clone.photoStudioFrameImage = object.photoStudioFrameImage
        ? { ...object.photoStudioFrameImage }
        : null
      clone.photoStudioFrameSource = object.photoStudioFrameSource ?? null

      if (clone.photoStudioLayerType === "image") {
        applyImageMaskToObject({
          fabricModule,
          object: clone,
          mask: clone.photoStudioMask,
        })
      }

      if (
        clone.photoStudioLayerType === "frame" &&
        clone.photoStudioFrameSource
      ) {
        updateFrameImageOnObject({
          fabricModule,
          object: clone,
          frameImage: clone.photoStudioFrameImage ?? {
            zoom: 1,
            offsetX: 0,
            offsetY: 0,
          },
        })
      }

      canvas.add(clone)
    }

    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const groupSelection = useCallback(() => {
    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !fabricModule) {
      return
    }

    const objects = canvas.getActiveObjects() as PhotoStudioRuntimeObject[]
    if (objects.length < 2) {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    const group = new fabricModule.Group(
      objects,
      {}
    ) as PhotoStudioRuntimeObject
    objects.forEach((object) => canvas.remove(object))
    group.photoStudioLayerId = crypto.randomUUID()
    group.photoStudioLayerType = "group"
    group.photoStudioLayerName = "Grouped Layers"
    canvas.add(group)
    canvas.setActiveObject(group)
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const ungroupSelection = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas) {
      return
    }

    const group = canvas.getActiveObject() as
      | PhotoStudioRuntimeObject
      | undefined
    if (!group || group.type !== "group") {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    const children = ((group as GroupRuntimeObject).getObjects?.() ??
      []) as PhotoStudioRuntimeObject[]
    canvas.remove(group)
    children.forEach((child) => {
      child.set({
        left: (group.left ?? 0) + (child.left ?? 0),
        top: (group.top ?? 0) + (child.top ?? 0),
      })
      canvas.add(child)
    })
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const bringForward = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas) {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    canvas.getActiveObjects().forEach((object) => {
      canvas.bringObjectForward(object)
    })
    const workspace = findWorkspaceRect(canvas)
    if (workspace) {
      canvas.sendObjectToBack(workspace)
    }
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const sendBackward = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas) {
      return
    }

    if (currentDocument) {
      history.push(currentDocument)
    }

    canvas.getActiveObjects().forEach((object) => {
      canvas.sendObjectBackwards(object)
    })
    const workspace = findWorkspaceRect(canvas)
    if (workspace) {
      canvas.sendObjectToBack(workspace)
    }
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const changeCanvasSize = useCallback(
    (params: {
      width: number
      height: number
      displayWidth: number
      displayHeight: number
      displayUnit: PhotoStudioCanvasUnit
      dpi: number | null
      presetId?: string | null
    }) => {
      const canvas = canvasRef.current
      const workspace = findWorkspaceRect(canvas)
      const currentDocument = activeDocumentRef.current
      const currentPage = currentDocument
        ? getActivePage(currentDocument)
        : null
      if (!canvas || !workspace || !currentDocument) {
        return
      }

      history.push(currentDocument)
      workspace.set({ width: params.width, height: params.height })
      workspace.setCoords()
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)

      const nextDocument = activeDocumentRef.current
      const nextPage = nextDocument ? getActivePage(nextDocument) : null
      if (nextDocument && nextPage) {
        const patchedPage: PhotoStudioPage = {
          ...nextPage,
          canvas: {
            ...nextPage.canvas,
            width: params.width,
            height: params.height,
            displayWidth: params.displayWidth,
            displayHeight: params.displayHeight,
            displayUnit: params.displayUnit,
            dpi: params.displayUnit === "px" ? null : params.dpi,
            presetId: params.presetId ?? null,
          },
          updatedAt: new Date().toISOString(),
        }
        const replaced = {
          ...replaceActivePage(nextDocument, patchedPage),
          sourcePaths: getDocumentSourcePaths(nextDocument),
        }
        activeDocumentRef.current = replaced
        setActiveDocument(replaced)
        setSelectedLayerIds(patchedPage.activeLayerIds)
      } else if (currentPage) {
        setSelectedLayerIds(currentPage.activeLayerIds)
      }

      setSaveState("unsaved")
      fitToScreen()
    },
    [fitToScreen, history, syncDocumentFromCanvas]
  )

  const changeCanvasBackground = useCallback(
    (background: string) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const workspace = findWorkspaceRect(canvas)
      if (!canvas || !workspace || !fabricModule) {
        return
      }

      workspace.set({
        fill: parseCssGradientToFabric(fabricModule, background),
      })
      canvas.requestRenderAll()
      patchActivePageState((page) => ({
        ...page,
        canvas: {
          ...page.canvas,
          background,
        },
      }))
    },
    [patchActivePageState]
  )

  const updateSmartGuides = useCallback(
    (patch: Partial<PhotoStudioPage["smartGuides"]>) => {
      patchActivePageState((page) => ({
        ...page,
        smartGuides: {
          ...page.smartGuides,
          ...patch,
        },
      }))
      canvasRef.current?.requestRenderAll()
    },
    [patchActivePageState]
  )

  const updateLayoutGrid = useCallback(
    (patch: Partial<PhotoStudioPage["layoutGrid"]>) => {
      patchActivePageState((page) => ({
        ...page,
        layoutGrid: {
          ...page.layoutGrid,
          ...patch,
        },
      }))
      canvasRef.current?.requestRenderAll()
    },
    [patchActivePageState]
  )

  const applyCanvasPreset = useCallback(
    (presetId: string) => {
      const preset = PHOTO_STUDIO_CANVAS_PRESETS.find(
        (item) => item.id === presetId
      )
      if (!preset) {
        return
      }

      changeCanvasSize({
        width: preset.width,
        height: preset.height,
        displayWidth: preset.displayWidth,
        displayHeight: preset.displayHeight,
        displayUnit: preset.displayUnit,
        dpi: preset.dpi,
        presetId: preset.id,
      })
    },
    [changeCanvasSize]
  )

  const updateCanvasCustomSize = useCallback(
    (params: {
      width: number
      height: number
      unit: PhotoStudioCanvasUnit
      dpi?: number | null
    }) => {
      const converted = convertSizeToPixels({
        width: params.width,
        height: params.height,
        unit: params.unit,
        dpi: params.dpi ?? PHOTO_STUDIO_PRINT_DPI,
      })

      changeCanvasSize({
        width: converted.width,
        height: converted.height,
        displayWidth: params.width,
        displayHeight: params.height,
        displayUnit: params.unit,
        dpi: converted.dpi,
        presetId: null,
      })
    },
    [changeCanvasSize]
  )

  const changeFill = useCallback(
    async (fill: string) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument || !fabricModule) {
        return
      }

      history.push(currentDocument)
      const activeObjects =
        canvas.getActiveObjects() as PhotoStudioRuntimeObject[]

      await Promise.all(
        activeObjects.map(async (object) => {
          if (
            object.photoStudioLayerType === "image" &&
            object.photoStudioWorkspacePath &&
            isPhotoStudioSvgAsset(object.photoStudioWorkspacePath)
          ) {
            const runtimeObject = object as ImageRuntimeObject
            const sourceUrl = await resolvePhotoStudioImageSource({
              projectId,
              workspacePath: object.photoStudioWorkspacePath,
              sourceUrl: object.photoStudioSourceUrl ?? null,
              tintColor: fill,
            })

            object.photoStudioTintColor = fill
            if (typeof runtimeObject.setSrc === "function") {
              await Promise.resolve(
                runtimeObject.setSrc(sourceUrl, { crossOrigin: "anonymous" })
              )
              object.setCoords()
            } else {
              const replacement = await loadPhotoStudioImageObject({
                fabricModule,
                projectId,
                workspacePath: object.photoStudioWorkspacePath,
                sourceUrl: object.photoStudioSourceUrl ?? null,
                tintColor: fill,
              })

              replacement.set({
                left: object.left,
                top: object.top,
                scaleX: object.scaleX,
                scaleY: object.scaleY,
                angle: object.angle,
                flipX: object.flipX,
                flipY: object.flipY,
              })
              replacement.photoStudioLayerId = object.photoStudioLayerId
              replacement.photoStudioLayerType = object.photoStudioLayerType
              replacement.photoStudioLayerName = object.photoStudioLayerName
              replacement.photoStudioWorkspacePath =
                object.photoStudioWorkspacePath
              replacement.photoStudioSourceKind = object.photoStudioSourceKind
              replacement.photoStudioSourceUrl =
                object.photoStudioSourceUrl ?? null
              replacement.photoStudioAttribution =
                object.photoStudioAttribution ?? null
              replacement.photoStudioTintColor = fill
              replacement.photoStudioAdjustments = object.photoStudioAdjustments
              replacement.photoStudioCrop = object.photoStudioCrop
              replacement.photoStudioMask = object.photoStudioMask ?? null
              replacement.photoStudioMaskId = object.photoStudioMaskId ?? null

              applyImageMaskToObject({
                fabricModule,
                object: replacement,
                mask: replacement.photoStudioMask,
              })

              canvas.remove(object)
              canvas.add(replacement)
              canvas.setActiveObject(replacement)
              replacement.setCoords()
            }
            return
          }

          const parsedFill = fill.includes("gradient(")
            ? parseCssGradientToFabric(fabricModule, fill)
            : fill
          object.set({ fill: parsedFill })
          object.setCoords()
        })
      )

      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, projectId, syncDocumentFromCanvas]
  )

  const changeStroke = useCallback(
    (stroke: string) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument || !fabricModule) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        const parsedStroke = stroke.includes("gradient(")
          ? parseCssGradientToFabric(fabricModule, stroke)
          : stroke

        if (isTextObjectType(object.type)) {
          object.set({ fill: parsedStroke })
        } else {
          object.set({ stroke: parsedStroke })
        }
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeStrokeWidth = useCallback(
    (strokeWidth: number) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        object.set({ strokeWidth })
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeOpacity = useCallback(
    (opacity: number) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        object.set({ opacity: clamp(opacity / 100, 0, 1) })
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeTextStyle = useCallback(
    (
      patch: Partial<{
        text: string
        fontFamily: string
        fontSize: number
        fontWeight: string
        fontStyle: string
        textAlign: "left" | "center" | "right" | "justify"
        fill: string
        lineHeight: number
        letterSpacing: number
      }>
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument || !fabricModule) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        if (isTextObjectType(object.type)) {
          const patchWithSpacing = {
            ...patch,
            ...(typeof patch.letterSpacing === "number"
              ? { charSpacing: patch.letterSpacing }
              : null),
          }
          const patchWithFill =
            patchWithSpacing.fill && patchWithSpacing.fill.includes("gradient(")
              ? {
                  ...patchWithSpacing,
                  fill: parseCssGradientToFabric(
                    fabricModule,
                    patchWithSpacing.fill
                  ),
                }
              : patchWithSpacing
          object.set(patchWithFill)
        }
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeImageAdjustments = useCallback(
    (patch: Partial<PhotoStudioAdjustmentStack>) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !fabricModule || !currentDocument) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        const runtimeObject = object as PhotoStudioRuntimeObject
        if (runtimeObject.photoStudioLayerType !== "image") {
          return
        }

        runtimeObject.photoStudioAdjustments = {
          ...(runtimeObject.photoStudioAdjustments ??
            createDefaultPhotoStudioAdjustments()),
          ...patch,
        }
        applyImageAdjustmentsToObject(
          fabricModule,
          runtimeObject,
          runtimeObject.photoStudioAdjustments
        )
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeImageFilter = useCallback(
    (filterName: "none" | "mono" | "warm" | "invert" | "soft") => {
      if (filterName === "mono") {
        changeImageAdjustments({
          grayscale: true,
          sepia: false,
          invert: false,
          contrast: 12,
          presetId: "preset-editorial-bw",
        })
      } else if (filterName === "warm") {
        changeImageAdjustments({
          grayscale: false,
          sepia: true,
          invert: false,
          contrast: 10,
          saturation: -10,
          presetId: "preset-warm-proof",
        })
      } else if (filterName === "invert") {
        changeImageAdjustments({
          invert: true,
          grayscale: false,
          sepia: false,
          presetId: null,
        })
      } else if (filterName === "soft") {
        changeImageAdjustments({
          brightness: 8,
          contrast: -8,
          blur: 4,
          grayscale: false,
          sepia: false,
          invert: false,
          presetId: "preset-neutral-soft",
        })
      } else {
        changeImageAdjustments(createDefaultPhotoStudioAdjustments())
      }
    },
    [changeImageAdjustments]
  )

  const applyPresetToSelection = useCallback(
    (presetId: string) => {
      const preset = projectPresets.find((item) => item.id === presetId)
      if (!preset) {
        return
      }

      changeImageAdjustments({
        ...preset.adjustments,
        presetId: preset.id,
      })
    },
    [changeImageAdjustments, projectPresets]
  )

  const changeBlendMode = useCallback(
    (blendMode: PhotoStudioBlendMode) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument) {
        return
      }

      history.push(currentDocument)
      canvas.getActiveObjects().forEach((object) => {
        object.set({
          globalCompositeOperation:
            blendMode === "normal" ? "source-over" : blendMode,
        })
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const flipSelectionHorizontal = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !currentDocument) {
      return
    }

    const objects = canvas.getActiveObjects() as PhotoStudioRuntimeObject[]
    if (!objects.length) {
      return
    }

    history.push(currentDocument)
    objects.forEach((object) => {
      object.set({ flipX: !object.flipX })
      object.setCoords()
    })
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const flipSelectionVertical = useCallback(() => {
    const canvas = canvasRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !currentDocument) {
      return
    }

    const objects = canvas.getActiveObjects() as PhotoStudioRuntimeObject[]
    if (!objects.length) {
      return
    }

    history.push(currentDocument)
    objects.forEach((object) => {
      object.set({ flipY: !object.flipY })
      object.setCoords()
    })
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const changeImageMask = useCallback(
    (mask: PhotoStudioImageMask | null) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !fabricModule || !currentDocument) {
        return
      }

      const objects = canvas.getActiveObjects().filter((object) => {
        return (
          (object as PhotoStudioRuntimeObject).photoStudioLayerType === "image"
        )
      }) as PhotoStudioRuntimeObject[]

      if (!objects.length) {
        return
      }

      history.push(currentDocument)
      objects.forEach((object) => {
        const nextMask = mask ? structuredClone(mask) : null
        object.photoStudioMask = nextMask
        object.photoStudioMaskId = null
        applyImageMaskToObject({
          fabricModule,
          object,
          mask: nextMask,
        })
        object.setCoords()
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const changeImageCrop = useCallback(
    (
      patch: Partial<{ x: number; y: number; width: number; height: number }>
    ) => {
      const canvas = canvasRef.current
      const fabricModule = fabricRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !fabricModule || !currentDocument) {
        return
      }

      const objects = canvas.getActiveObjects().filter((object) => {
        return (
          (object as PhotoStudioRuntimeObject).photoStudioLayerType === "image"
        )
      }) as PhotoStudioRuntimeObject[]

      if (!objects.length) {
        return
      }

      history.push(currentDocument)
      objects.forEach((object) => {
        const source = getImageSourceDimensions(object)
        const cropObject = object as ImageRuntimeObject
        const existingCrop = object.photoStudioCrop ?? {
          x: Math.round(Number(cropObject.cropX) || 0),
          y: Math.round(Number(cropObject.cropY) || 0),
          width: Math.round(Number(object.width) || source.width),
          height: Math.round(Number(object.height) || source.height),
        }

        const nextX = clamp(
          Math.round(patch.x ?? existingCrop.x),
          0,
          Math.max(0, source.width - 1)
        )
        const nextY = clamp(
          Math.round(patch.y ?? existingCrop.y),
          0,
          Math.max(0, source.height - 1)
        )
        const nextWidth = clamp(
          Math.round(patch.width ?? existingCrop.width),
          1,
          Math.max(1, source.width - nextX)
        )
        const nextHeight = clamp(
          Math.round(patch.height ?? existingCrop.height),
          1,
          Math.max(1, source.height - nextY)
        )

        object.set({
          cropX: nextX,
          cropY: nextY,
          width: nextWidth,
          height: nextHeight,
        })
        object.photoStudioCrop = {
          x: nextX,
          y: nextY,
          width: nextWidth,
          height: nextHeight,
        }
        applyImageMaskToObject({
          fabricModule,
          object,
          mask: object.photoStudioMask,
        })
        object.setCoords()
      })
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const targetImageIdRef = useRef<string | null>(null)

  const startCrop = useCallback(() => {
    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    if (!canvas || !fabricModule) return

    const object = canvas.getActiveObject() as ImageRuntimeObject
    if (!object || object.photoStudioLayerType !== "image") return

    setIsCropping(true)
    targetImageIdRef.current = object.photoStudioLayerId ?? null

    const existingCrop = object.photoStudioCrop
    const source = getImageSourceDimensions(object)

    const cropWidth = existingCrop?.width ?? source.width
    const cropHeight = existingCrop?.height ?? source.height

    const cropRect = new fabricModule.Rect({
      left: object.left,
      top: object.top,
      width: cropWidth,
      height: cropHeight,
      scaleX: object.scaleX,
      scaleY: object.scaleY,
      angle: object.angle,
      fill: "rgba(0,0,0,0.2)",
      stroke: "#0ea5e9",
      strokeWidth: 2 / Math.max(object.scaleX ?? 1, 0.01),
      cornerColor: "#0ea5e9",
      cornerStrokeColor: "#ffffff",
      cornerStyle: "circle",
      transparentCorners: false,
    }) as PhotoStudioRuntimeObject

    cropRect.photoStudioLayerId = "crop_overlay"

    object.selectable = false
    object.evented = false

    canvas.add(cropRect)
    canvas.setActiveObject(cropRect)
    cropRectRef.current = cropRect
    canvas.requestRenderAll()
  }, [])

  const cancelCrop = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (cropRectRef.current) {
      canvas.remove(cropRectRef.current)
      cropRectRef.current = null
    }

    if (targetImageIdRef.current) {
      const object = findCanvasObjectByLayerId(canvas, targetImageIdRef.current)
      if (object) {
        object.selectable = true
        object.evented = true
        canvas.setActiveObject(object)
      }
    }

    setIsCropping(false)
    targetImageIdRef.current = null
    canvas.requestRenderAll()
  }, [])

  const applyCrop = useCallback(() => {
    const canvas = canvasRef.current
    const cropRect = cropRectRef.current
    if (!canvas || !cropRect) {
      cancelCrop()
      return
    }

    const imageId = targetImageIdRef.current
    const object = imageId ? findCanvasObjectByLayerId(canvas, imageId) : null

    if (object && object.type === "image") {
      const imageObject = object as ImageRuntimeObject

      const scaleX = cropRect.scaleX ?? 1
      const scaleY = cropRect.scaleY ?? 1
      const visualWidth = (cropRect.width ?? 1) * scaleX
      const visualHeight = (cropRect.height ?? 1) * scaleY

      const imgScaleX = imageObject.scaleX ?? 1
      const imgScaleY = imageObject.scaleY ?? 1

      const newWidth = visualWidth / imgScaleX
      const newHeight = visualHeight / imgScaleY

      const deltaX = (cropRect.left ?? 0) - (imageObject.left ?? 0)
      const deltaY = (cropRect.top ?? 0) - (imageObject.top ?? 0)

      const deltaCropX = deltaX / imgScaleX
      const deltaCropY = deltaY / imgScaleY

      const existingCropX = imageObject.photoStudioCrop?.x ?? 0
      const existingCropY = imageObject.photoStudioCrop?.y ?? 0

      const newCropX = existingCropX + deltaCropX
      const newCropY = existingCropY + deltaCropY

      canvas.setActiveObject(imageObject)

      imageObject.set({
        left: cropRect.left,
        top: cropRect.top,
      })

      changeImageCrop({
        x: newCropX,
        y: newCropY,
        width: newWidth,
        height: newHeight,
      })
    }

    cancelCrop()
  }, [cancelCrop, changeImageCrop])

  const resetImageCrop = useCallback(() => {
    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    const currentDocument = activeDocumentRef.current
    if (!canvas || !fabricModule || !currentDocument) {
      return
    }

    const objects = canvas.getActiveObjects().filter((object) => {
      return (
        (object as PhotoStudioRuntimeObject).photoStudioLayerType === "image"
      )
    }) as PhotoStudioRuntimeObject[]

    if (!objects.length) {
      return
    }

    history.push(currentDocument)
    objects.forEach((object) => {
      const source = getImageSourceDimensions(object)
      object.set({
        cropX: 0,
        cropY: 0,
        width: source.width,
        height: source.height,
      })
      object.photoStudioCrop = null
      applyImageMaskToObject({
        fabricModule,
        object,
        mask: object.photoStudioMask,
      })
      object.setCoords()
    })
    canvas.requestRenderAll()
    syncDocumentFromCanvas(false)
  }, [history, syncDocumentFromCanvas])

  const toggleVisibility = useCallback(
    async (layerId: string) => {
      await updateLayerObject(layerId, async (object) => {
        object.set({
          visible: object.visible === false,
        })
      })
    },
    [updateLayerObject]
  )

  const toggleLock = useCallback(
    async (layerId: string) => {
      await updateLayerObject(layerId, async (object) => {
        const nextLocked = !(
          object.lockMovementX ||
          object.lockMovementY ||
          object.lockScalingX ||
          object.lockScalingY ||
          object.lockRotation
        )
        object.set({
          selectable: !nextLocked,
          evented: !nextLocked,
          lockMovementX: nextLocked,
          lockMovementY: nextLocked,
          lockScalingX: nextLocked,
          lockScalingY: nextLocked,
          lockRotation: nextLocked,
        })
      })
    },
    [updateLayerObject]
  )

  const renameLayer = useCallback(
    async (layerId: string, name: string) => {
      await updateLayerObject(layerId, async (object) => {
        object.photoStudioLayerName = getDisplayLayerName(name)
      })
    },
    [updateLayerObject]
  )

  const selectLayer = useCallback((layerId: string) => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    const object = findCanvasObjectByLayerId(canvas, layerId)
    if (!object) {
      return
    }

    canvas.setActiveObject(object)
    canvas.requestRenderAll()
    setSelectedLayerIds([layerId])
  }, [])

  const reorderLayers = useCallback(
    (displayLayerIds: string[]) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument) {
        return
      }

      history.push(currentDocument)
      const canvasOrder = [...displayLayerIds].reverse()
      canvasOrder.forEach((layerId, index) => {
        const object = findCanvasObjectByLayerId(canvas, layerId)
        if (object) {
          canvas.moveObjectTo(object, index + 1)
        }
      })

      const workspace = findWorkspaceRect(canvas)
      if (workspace) {
        canvas.sendObjectToBack(workspace)
      }
      canvas.requestRenderAll()
      syncDocumentFromCanvas(false)
    },
    [history, syncDocumentFromCanvas]
  )

  const exportDocument = useCallback(
    async ({
      format,
      quality,
      pixelRatio,
      fileName,
      selectedLayerOnly,
    }: ExportOptions) => {
      const canvas = canvasRef.current
      const currentDocument = activeDocumentRef.current
      if (!canvas || !currentDocument) {
        return
      }

      setLoadError(null)
      setBusyLabel("Exporting")
      const hiddenStates = new Map<PhotoStudioRuntimeObject, boolean>()
      const originalViewport = canvas.viewportTransform
      const originalSelectedLayerIds = [...selectedLayerIds]
      const originalActivePageId = currentDocument.activePageId
      let exportDocument = currentDocument
      let shouldRestoreActivePage = false
      const uploadWarnings: string[] = []

      try {
        if (saveStateRef.current === "unsaved") {
          await saveDocumentNow()
        }

        exportDocument = activeDocumentRef.current ?? currentDocument
        const activePage = getActivePage(exportDocument)
        if (!activePage) {
          return
        }

        const shouldExportAllPages =
          !selectedLayerOnly && exportDocument.pages.length > 1
        const pagesToExport = shouldExportAllPages
          ? exportDocument.pages
          : [activePage]
        const baseName = normalizeExportBaseName(fileName)
        const imageDataUrlsForPdf: Array<{
          dataUrl: string
          pointsWidth: number
          pointsHeight: number
        }> = []
        let currentlyRenderedPageId = originalActivePageId

        for (const [index, page] of pagesToExport.entries()) {
          if (!selectedLayerOnly && page.id !== currentlyRenderedPageId) {
            const fabricModule = fabricRef.current
            if (!fabricModule) {
              throw new Error("Export engine is not ready")
            }

            shouldRestoreActivePage = true
            await loadPhotoStudioPageIntoCanvas({
              fabricModule,
              canvas,
              page,
              projectId,
            })
            currentlyRenderedPageId = page.id
          }

          const workspace = findWorkspaceRect(canvas)
          if (selectedLayerOnly && selectedLayerIds[0]) {
            for (const object of canvas.getObjects() as PhotoStudioRuntimeObject[]) {
              if (workspace && object === workspace) {
                continue
              }
              hiddenStates.set(object, object.visible !== false)
              object.visible = object.photoStudioLayerId === selectedLayerIds[0]
            }
          }

          const viewport = canvas.viewportTransform
          canvas.setViewportTransform([1, 0, 0, 1, 0, 0])
          const bounds = getWorkspaceExportBounds(canvas)
          const renderFormat = format === "pdf" ? "png" : format
          const renderMultiplier =
            format === "pdf" ? Math.max(pixelRatio, 4) : pixelRatio
          const dataUrl = canvas.toDataURL(
            renderFormat === "jpeg"
              ? {
                  format: renderFormat,
                  quality: quality / 100,
                  multiplier: renderMultiplier,
                  left: bounds.left,
                  top: bounds.top,
                  width: bounds.width,
                  height: bounds.height,
                }
              : {
                  format: renderFormat,
                  multiplier: renderMultiplier,
                  left: bounds.left,
                  top: bounds.top,
                  width: bounds.width,
                  height: bounds.height,
                }
          )

          if (viewport) {
            canvas.setViewportTransform(viewport)
          }

          if (format === "pdf") {
            const dpi = page.canvas.dpi || 72
            imageDataUrlsForPdf.push({
              dataUrl,
              pointsWidth: (bounds.width * 72) / dpi,
              pointsHeight: (bounds.height * 72) / dpi,
            })
            continue
          }

          const exportFileName = getPagedExportFileName({
            baseName,
            format,
            pageName: page.name,
            pageIndex: index,
            totalPages: pagesToExport.length,
          })

          const response = await fetch(
            `/api/projects/${projectId}/photo-studio/documents/${exportDocument.id}/export`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                format,
                quality,
                pixelRatio,
                selectedLayerId: selectedLayerOnly ? selectedLayerIds[0] : null,
                fileName: exportFileName,
                dataUrl,
              }),
            }
          )

          if (!response.ok) {
            uploadWarnings.push(await getExportFailureMessage(response))
          }

          await downloadDataUrlAsFile(dataUrl, exportFileName)

          // Restore hidden states
          if (selectedLayerOnly && selectedLayerIds[0]) {
            for (const [object, wasVisible] of hiddenStates.entries()) {
              object.visible = wasVisible
            }
            hiddenStates.clear()
          }
        }

        if (format === "pdf") {
          const pdfBlob = await buildPdfBlobFromImages(imageDataUrlsForPdf)
          const exportFileName = getExportFileName(baseName, "pdf")
          await downloadBlobAsFile(pdfBlob, exportFileName)

          const maxPdfUploadBytes = 12 * 1024 * 1024
          if (pdfBlob.size > maxPdfUploadBytes) {
            uploadWarnings.push(
              "PDF is too large to upload in one request. Reduce pixel ratio or export fewer pages."
            )
          } else {
            const pdfDataUrl = await blobToDataUrl(pdfBlob)
            const response = await fetch(
              `/api/projects/${projectId}/photo-studio/documents/${exportDocument.id}/export`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  format: "pdf",
                  quality,
                  pixelRatio: Math.max(pixelRatio, 4),
                  selectedLayerId: selectedLayerOnly
                    ? selectedLayerIds[0]
                    : null,
                  fileName: exportFileName,
                  dataUrl: pdfDataUrl,
                }),
              }
            )

            if (!response.ok) {
              uploadWarnings.push(await getExportFailureMessage(response))
            }
          }
        }

        if (uploadWarnings.length > 0) {
          setLoadError(
            `Export downloaded successfully, but could not be saved to project storage: ${uploadWarnings[0]}`
          )
        }
      } catch (error) {
        console.error(error)
        setLoadError(
          error instanceof Error && error.message
            ? error.message
            : "Export failed"
        )
      } finally {
        if (shouldRestoreActivePage) {
          try {
            const pageToRestore =
              exportDocument.pages.find(
                (page) => page.id === originalActivePageId
              ) ?? getActivePage(exportDocument)
            const fabricModule = fabricRef.current
            if (pageToRestore && fabricModule) {
              await loadPhotoStudioPageIntoCanvas({
                fabricModule,
                canvas,
                page: pageToRestore,
                projectId,
              })
            }

            if (originalViewport) {
              canvas.setViewportTransform(originalViewport)
            }

            if (originalSelectedLayerIds.length === 1) {
              const object = findCanvasObjectByLayerId(
                canvas,
                originalSelectedLayerIds[0]
              )
              if (object) {
                canvas.setActiveObject(object)
              } else {
                canvas.discardActiveObject()
              }
            } else {
              canvas.discardActiveObject()
            }

            syncSelectionFromCanvas()
          } catch (error) {
            console.error(error)
          }
        }

        hiddenStates.forEach((visible, object) => {
          object.visible = visible
        })
        canvas.requestRenderAll()
        setBusyLabel(null)
      }
    },
    [projectId, saveDocumentNow, selectedLayerIds, syncSelectionFromCanvas]
  )

  const loadDocumentById = useCallback(
    async (documentId: string) => {
      setBusyLabel("Loading document")
      setAssetLoadError(null)
      try {
        const response = await fetch(
          `/api/projects/${projectId}/photo-studio/documents/${documentId}`,
          {
            cache: "no-store",
          }
        )

        if (!response.ok) {
          throw new Error("Could not load document")
        }

        const payload = (await response.json()) as {
          document: PhotoStudioDocument
        }
        await openDocument(payload.document, { resetHistory: true })
      } catch (error) {
        console.error(error)
        setLoadError("The document could not be loaded.")
      } finally {
        setBusyLabel(null)
      }
    },
    [openDocument, projectId]
  )

  const selectPage = useCallback(
    async (pageId: string) => {
      if (hydratingRef.current) return
      const currentDocument = activeDocumentRef.current
      if (!currentDocument || currentDocument.activePageId === pageId) {
        return
      }

      const currentPage = getActivePage(currentDocument)
      const currentCanvas = canvasRef.current
      if (currentPage && currentCanvas) {
        const thumbnailDataUrl = currentCanvas.toDataURL({
          format: "png",
          multiplier: Math.max(
            0.18,
            320 /
              Math.max(
                currentPage.canvas.width || 1,
                currentPage.canvas.height || 1
              )
          ),
        })
        setPageThumbnails((currentMap) => ({
          ...currentMap,
          [currentPage.id]: thumbnailDataUrl,
        }))

        void fetch(
          `/api/projects/${projectId}/photo-studio/documents/${currentDocument.id}/thumbnail`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              dataUrl: thumbnailDataUrl,
              pageId: currentPage.id,
            }),
          }
        ).catch(() => undefined)
      }

      const syncedDocument = buildDocumentFromCanvas(currentDocument)
      const nextPage = syncedDocument.pages.find((page) => page.id === pageId)
      if (!nextPage) {
        return
      }

      const nextDocument: PhotoStudioDocument = {
        ...syncedDocument,
        activePageId: nextPage.id,
      }

      activeDocumentRef.current = nextDocument
      setActiveDocument(nextDocument)
      setSelectedLayerIds(nextPage.activeLayerIds)
      setIsAdjustmentsPanelOpen(false)
      await hydrateCanvasFromDocument(nextDocument)
    },
    [buildDocumentFromCanvas, hydrateCanvasFromDocument, projectId]
  )

  const addPage = useCallback(async () => {
    if (hydratingRef.current) return
    const currentDocument = activeDocumentRef.current
    const currentPage = currentDocument ? getActivePage(currentDocument) : null
    if (!currentDocument || !currentPage) {
      return
    }

    const syncedDocument = buildDocumentFromCanvas(currentDocument)
    const freshCurrentPage = getActivePage(syncedDocument) ?? currentPage
    const newPage = createBlankPhotoStudioPage({
      name: getNextPhotoStudioPageName(syncedDocument.pages),
      canvas: {
        width: freshCurrentPage.canvas.width,
        height: freshCurrentPage.canvas.height,
        displayUnit: freshCurrentPage.canvas.displayUnit,
        displayWidth: freshCurrentPage.canvas.displayWidth,
        displayHeight: freshCurrentPage.canvas.displayHeight,
        dpi: freshCurrentPage.canvas.dpi,
        presetId: freshCurrentPage.canvas.presetId,
        pixelRatioBase: freshCurrentPage.canvas.pixelRatioBase,
        background: "#ffffff", // Lienzo en blanco
      },
      smartGuides: {
        ...freshCurrentPage.smartGuides,
      },
      layoutGrid: {
        ...freshCurrentPage.layoutGrid,
      },
    })

    const nextDocument: PhotoStudioDocument = {
      ...syncedDocument,
      pages: [...syncedDocument.pages, newPage],
      activePageId: newPage.id,
    }

    history.push(currentDocument)
    activeDocumentRef.current = nextDocument
    setActiveDocument(nextDocument)
    setSelectedLayerIds([])
    setSaveState("unsaved")
    await hydrateCanvasFromDocument(nextDocument)
  }, [buildDocumentFromCanvas, history, hydrateCanvasFromDocument])

  const duplicateCurrentPage = useCallback(async () => {
    if (hydratingRef.current) return
    const currentDocument = activeDocumentRef.current
    const currentPage = currentDocument ? getActivePage(currentDocument) : null
    if (!currentDocument || !currentPage) {
      return
    }

    const syncedDocument = buildDocumentFromCanvas(currentDocument)
    const freshCurrentPage = getActivePage(syncedDocument) ?? currentPage
    const duplicatedPage = duplicatePhotoStudioPage(freshCurrentPage, {
      name: getNextPhotoStudioPageName(syncedDocument.pages),
    })

    const pageIndex = syncedDocument.pages.findIndex(
      (page) => page.id === freshCurrentPage.id
    )
    const nextPages = [...syncedDocument.pages]
    nextPages.splice(pageIndex + 1, 0, duplicatedPage)

    const nextDocument: PhotoStudioDocument = {
      ...syncedDocument,
      pages: nextPages,
      activePageId: duplicatedPage.id,
    }

    history.push(currentDocument)
    activeDocumentRef.current = nextDocument
    setActiveDocument(nextDocument)
    setSelectedLayerIds(duplicatedPage.activeLayerIds)
    setPageThumbnails((currentMap) => {
      const currentThumb = currentMap[freshCurrentPage.id]
      return currentThumb
        ? { ...currentMap, [duplicatedPage.id]: currentThumb }
        : currentMap
    })
    setSaveState("unsaved")
    await hydrateCanvasFromDocument(nextDocument)
  }, [buildDocumentFromCanvas, history, hydrateCanvasFromDocument])

  const deleteCurrentPage = useCallback(async () => {
    if (hydratingRef.current) return
    const currentDocument = activeDocumentRef.current
    const currentPage = currentDocument ? getActivePage(currentDocument) : null
    if (!currentDocument || !currentPage || currentDocument.pages.length <= 1) {
      return
    }

    const syncedDocument = buildDocumentFromCanvas(currentDocument)
    const pageIndex = syncedDocument.pages.findIndex(
      (page) => page.id === currentPage.id
    )
    if (pageIndex < 0) {
      return
    }

    const nextPages = syncedDocument.pages.filter(
      (page) => page.id !== currentPage.id
    )
    const fallbackPage =
      nextPages[Math.min(pageIndex, nextPages.length - 1)] ?? nextPages[0]
    if (!fallbackPage) {
      return
    }

    const nextDocument: PhotoStudioDocument = {
      ...syncedDocument,
      pages: nextPages,
      activePageId: fallbackPage.id,
      sourcePaths: getDocumentSourcePaths({
        ...syncedDocument,
        pages: nextPages,
      } as PhotoStudioDocument),
    }

    history.push(currentDocument)
    activeDocumentRef.current = nextDocument
    setActiveDocument(nextDocument)
    setSelectedLayerIds(fallbackPage.activeLayerIds)
    setPageThumbnails((currentMap) => {
      const nextMap = { ...currentMap }
      delete nextMap[currentPage.id]
      return nextMap
    })
    setSaveState("unsaved")
    await hydrateCanvasFromDocument(nextDocument)
  }, [buildDocumentFromCanvas, history, hydrateCanvasFromDocument])

  const reorderPages = useCallback(
    (pageIds: string[]) => {
      if (hydratingRef.current) return
      const currentDocument = activeDocumentRef.current
      if (!currentDocument) {
        return
      }

      const syncedDocument = buildDocumentFromCanvas(currentDocument)
      const pageMap = new Map(
        syncedDocument.pages.map((page) => [page.id, page])
      )
      const nextPages = pageIds
        .map((pageId) => pageMap.get(pageId) ?? null)
        .filter(Boolean) as PhotoStudioPage[]

      if (nextPages.length !== syncedDocument.pages.length) {
        return
      }

      const nextDocument: PhotoStudioDocument = {
        ...syncedDocument,
        pages: nextPages,
      }

      history.push(currentDocument)
      activeDocumentRef.current = nextDocument
      setActiveDocument(nextDocument)
      setSaveState("unsaved")
    },
    [buildDocumentFromCanvas, history]
  )

  const closeDocument = useCallback(() => {
    setActiveDocument(null)
    activeDocumentRef.current = null
    setSelectedLayerIds([])
    setBusyLabel(null)
    setLoadError(null)
    setAssetLoadError(null)
    setLastAttemptedAssetPath(null)
    setActiveTool("images")
  }, [])

  const retryLastAssetLoad = useCallback(async () => {
    const attemptedPath = lastAttemptedAssetPath
    if (!attemptedPath) {
      return
    }

    setAssetLoadError(null)

    const currentDocument = activeDocumentRef.current
    const documentUsesAsset = Boolean(
      currentDocument &&
      currentDocument.pages.some((page) =>
        Object.values(page.layers.entities).some((layer) => {
          return (
            (layer.type === "image" || layer.type === "frame") &&
            layer.workspacePath === attemptedPath
          )
        })
      )
    )

    if (currentDocument && documentUsesAsset) {
      await hydrateCanvasFromDocument(currentDocument)
      return
    }

    const file = initialFiles.find((item) => item.path === attemptedPath)
    if (file) {
      await addImageAsset({
        path: file.path,
        name: file.name,
        modifiedAt: file.modifiedAt,
      })
      return
    }

    const assetName = attemptedPath.split("/").pop()
    if (assetName) {
      await addImageAsset({
        path: attemptedPath,
        name: assetName,
        modifiedAt: null,
      })
      return
    }

    setAssetLoadError(
      "The selected asset is no longer available in this project."
    )
  }, [
    addImageAsset,
    hydrateCanvasFromDocument,
    initialFiles,
    lastAttemptedAssetPath,
  ])

  const updateDocumentName = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const current = activeDocumentRef.current
      if (!current) {
        return
      }

      const next = {
        ...current,
        name: event.target.value,
        updatedAt: new Date().toISOString(),
      }
      activeDocumentRef.current = next
      setActiveDocument(next)
      setSaveState("unsaved")
    },
    []
  )

  const undo = useCallback(async () => {
    const current = activeDocumentRef.current
    if (!current) {
      return
    }

    const previous = history.undo(current)
    if (!previous) {
      return
    }

    await openDocument(previous)
    setSaveState("unsaved")
  }, [history, openDocument])

  const redo = useCallback(async () => {
    const current = activeDocumentRef.current
    if (!current) {
      return
    }

    const next = history.redo(current)
    if (!next) {
      return
    }

    await openDocument(next)
    setSaveState("unsaved")
  }, [history, openDocument])

  useEffect(() => {
    activeDocumentRef.current = activeDocument
  }, [activeDocument])

  useEffect(() => {
    saveStateRef.current = saveState
  }, [saveState])

  useEffect(() => {
    canvasRef.current = canvasInstance
    fabricRef.current = fabricModule
  }, [canvasInstance, fabricModule])

  useEffect(() => {
    if (selectedLayers.length === 1 && activeLayer?.type === "image") {
      return
    }

    setIsAdjustmentsPanelOpen(false)
  }, [activeLayer, selectedLayers.length])

  useEffect(() => {
    if (!isEditingFrameImage || activeLayer?.type === "frame" || isCropping) {
      return
    }

    cancelFrameImageEdit()
  }, [activeLayer, cancelFrameImageEdit, isCropping, isEditingFrameImage])

  useEffect(() => {
    syncSelectionFromCanvas()
  }, [syncSelectionFromCanvas, zoom])

  useEffect(() => {
    setIsAdjustmentsPanelOpen(false)
  }, [activeDocument?.id, activePage?.id])

  useEffect(() => {
    if (!isEditingFrameImage) {
      return
    }

    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    const domCanvas =
      canvasElement ??
      (canvas as unknown as { upperCanvasEl?: HTMLCanvasElement })
        ?.upperCanvasEl ??
      null
    if (!canvas || !fabricModule || !domCanvas) {
      return
    }

    const updateDraft = (patch: Partial<PhotoStudioFrameImage>) => {
      const object = getEditingFrameObject()
      if (!object) {
        return
      }

      updateFrameImageOnObject({
        fabricModule,
        object,
        frameImage: patch,
      })
      frameImageDraftRef.current = object.photoStudioFrameImage
        ? { ...object.photoStudioFrameImage }
        : null
      object.setCoords()
      canvas.requestRenderAll()
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (event.button !== 0) {
        return
      }

      const object = getEditingFrameObject()
      if (!object) {
        return
      }

      const bounds = (object as BoundsRuntimeObject).getBoundingRect?.()
      const point = getViewportPointFromClient({
        canvasElement: domCanvas,
        clientX: event.clientX,
        clientY: event.clientY,
      })
      if (!bounds || !isPointInsideBounds(point, bounds)) {
        return
      }

      const scenePoint = getCanvasPointFromClient({
        canvas,
        canvasElement: domCanvas,
        clientX: event.clientX,
        clientY: event.clientY,
      })

      frameImagePointerRef.current = {
        isDragging: true,
        x: scenePoint.x,
        y: scenePoint.y,
      }
      domCanvas.style.cursor = "grabbing"
      event.preventDefault()
    }

    const handlePointerMove = (event: MouseEvent) => {
      const pointerState = frameImagePointerRef.current
      if (!pointerState.isDragging) {
        return
      }

      const scenePoint = getCanvasPointFromClient({
        canvas,
        canvasElement: domCanvas,
        clientX: event.clientX,
        clientY: event.clientY,
      })
      const deltaX = scenePoint.x - pointerState.x
      const deltaY = scenePoint.y - pointerState.y
      pointerState.x = scenePoint.x
      pointerState.y = scenePoint.y

      const currentDraft = frameImageDraftRef.current ?? {
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }
      updateDraft({
        offsetX: currentDraft.offsetX + deltaX,
        offsetY: currentDraft.offsetY + deltaY,
      })
      event.preventDefault()
    }

    const handlePointerUp = () => {
      frameImagePointerRef.current.isDragging = false
      domCanvas.style.cursor = "grab"
    }

    const handleWheel = (event: WheelEvent) => {
      const object = getEditingFrameObject()
      if (!object) {
        return
      }

      const bounds = (object as BoundsRuntimeObject).getBoundingRect?.()
      const point = getViewportPointFromClient({
        canvasElement: domCanvas,
        clientX: event.clientX,
        clientY: event.clientY,
      })
      if (!bounds || !isPointInsideBounds(point, bounds)) {
        return
      }

      const currentDraft = frameImageDraftRef.current ?? {
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }
      const nextZoom = clamp(
        currentDraft.zoom + (event.deltaY < 0 ? 0.12 : -0.12),
        1,
        6
      )

      updateDraft({
        zoom: nextZoom,
      })
      event.preventDefault()
    }

    domCanvas.style.cursor = "grab"
    domCanvas.addEventListener("mousedown", handlePointerDown)
    window.addEventListener("mousemove", handlePointerMove)
    window.addEventListener("mouseup", handlePointerUp)
    domCanvas.addEventListener("wheel", handleWheel, { passive: false })

    return () => {
      domCanvas.style.cursor = ""
      domCanvas.removeEventListener("mousedown", handlePointerDown)
      window.removeEventListener("mousemove", handlePointerMove)
      window.removeEventListener("mouseup", handlePointerUp)
      domCanvas.removeEventListener("wheel", handleWheel)
    }
  }, [canvasElement, getEditingFrameObject, isEditingFrameImage])

  useEffect(() => {
    if (activeTool !== "draw" && drawState.drawTool !== "selection") {
      setDrawState((prev) =>
        prev.drawTool === "selection"
          ? prev
          : { ...prev, drawTool: "selection" }
      )
    }
  }, [activeTool, drawState.drawTool])

  useEffect(() => {
    const canvas = canvasRef.current
    const fabricModule = fabricRef.current
    if (!canvas || !fabricModule) {
      return
    }

    if (
      activeTool === "draw" &&
      (drawState.drawTool === "brush" || drawState.drawTool === "highlighter")
    ) {
      canvas.isDrawingMode = true
      const brush = new fabricModule.PencilBrush(canvas)
      brush.width = drawState.brushWidth

      if (drawState.drawTool === "highlighter") {
        const color = new fabricModule.Color(drawState.brushColor)
        color.setAlpha(0.5)
        brush.color = color.toRgba()
      } else {
        const color = new fabricModule.Color(drawState.brushColor)
        color.setAlpha(1)
        brush.color = color.toRgba()
      }
      canvas.freeDrawingBrush = brush
    } else {
      canvas.isDrawingMode = false
    }
  }, [activeTool, drawState, canvasInstance, fabricModule])

  usePhotoStudioPenTool({
    canvas: canvasInstance,
    fabricModule,
    isActive: activeTool === "draw" && drawState.drawTool === "pen",
    drawState,
    containerElement,
    onCommit: () => {
      if (activeDocumentRef.current) {
        history.push(activeDocumentRef.current)
      }
      syncDocumentFromCanvas(false)
    },
    onFinish: () => {
      setDrawState((prev) => ({ ...prev, drawTool: "selection" }))
    },
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    const onPathCreated = (e: { path?: PhotoStudioRuntimeObject }) => {
      const path = e.path
      if (!path) return

      const currentDocument = activeDocumentRef.current
      if (currentDocument) {
        history.push(currentDocument)
      }

      path.photoStudioLayerId = crypto.randomUUID()
      path.photoStudioLayerType = "shape"
      path.photoStudioLayerName = "Freehand Path"
      path.photoStudioShapeKind = "freehand"

      syncDocumentFromCanvas(false)
    }

    canvas.on("path:created", onPathCreated)
    return () => {
      canvas.off("path:created", onPathCreated)
    }
  }, [canvasInstance, history, syncDocumentFromCanvas])

  usePhotoStudioCanvasEvents({
    canvas: canvasInstance,
    onSelectionChange: syncSelectionFromCanvas,
    onSceneChange: () => {
      if (!hydratingRef.current) {
        syncDocumentFromCanvas()
        syncSelectionFromCanvas()
      }
    },
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    const handleObjectModified = (event: { target?: unknown }) => {
      if (hydratingRef.current || isCropping || isEditingFrameImage) {
        return
      }

      const imageObject = event.target as PhotoStudioRuntimeObject | undefined
      if (!imageObject || imageObject.photoStudioLayerType !== "image") {
        return
      }

      const asset = getAssetRefFromRuntimeObject(imageObject)
      if (!asset) {
        return
      }

      const frameObject = findBestFrameForImageObject(imageObject)

      if (!frameObject) {
        return
      }

      const currentDocument = activeDocumentRef.current
      if (currentDocument) {
        history.push(currentDocument)
      }

      void fillFrameObjectWithAsset(frameObject, asset)
        .then(() => {
          if (hydratingRef.current) return
          clearFrameDropPreview({ restore: false })
          canvas.remove(imageObject)
          canvas.setActiveObject(frameObject)
          frameObject.setCoords()
          canvas.requestRenderAll()
          syncDocumentFromCanvas(false)
        })
        .catch((error) => {
          console.error(error)
          setAssetLoadError(`Could not place "${asset.name}" inside the frame.`)
        })
    }

    const handleObjectMoving = (event: { target?: unknown }) => {
      if (hydratingRef.current || isCropping || isEditingFrameImage) {
        return
      }

      const imageObject = event.target as PhotoStudioRuntimeObject | undefined
      if (!imageObject || imageObject.photoStudioLayerType !== "image") {
        clearFrameDropPreview()
        return
      }

      const asset = getAssetRefFromRuntimeObject(imageObject)
      const targetFrame = findBestFrameForImageObject(imageObject)
      void previewFrameDrop(targetFrame, asset)
    }

    const handleMouseUp = () => {
      if (!isEditingFrameImage) {
        clearFrameDropPreview()
      }
    }

    canvas.on("object:modified", handleObjectModified)
    canvas.on("object:moving", handleObjectMoving)
    canvas.on("mouse:up", handleMouseUp)
    return () => {
      canvas.off("object:modified", handleObjectModified)
      canvas.off("object:moving", handleObjectMoving)
      canvas.off("mouse:up", handleMouseUp)
    }
  }, [
    clearFrameDropPreview,
    findBestFrameForImageObject,
    fillFrameObjectWithAsset,
    history,
    isCropping,
    isEditingFrameImage,
    previewFrameDrop,
    syncDocumentFromCanvas,
  ])

  usePhotoStudioSmartGuides({
    canvas: canvasInstance,
    smartGuides: activePage?.smartGuides,
    layoutGrid: activePage?.layoutGrid,
  })

  usePhotoStudioLoadState({
    ready: surfaceState === "ready",
    onLoad: async () => {
      if (activeDocumentRef.current) {
        await openDocument(activeDocumentRef.current, { resetHistory: true })
        return
      }

      if (initialDocument) {
        await openDocument(initialDocument, { resetHistory: true })
        return
      }

      if (initialSourcePath && !initialSourceHandledRef.current) {
        initialSourceHandledRef.current = true
        await createFromSource(initialSourcePath)
        return
      }

      await createBlankDocument({ name: "Untitled Studio" })
      setLoadError(null)
    },
  })

  usePhotoStudioHotkeys({
    onDelete: deleteSelection,
    onDuplicate: () => void duplicateSelection(),
    onUndo: () => void undo(),
    onRedo: () => void redo(),
    onGroup: groupSelection,
    onUngroup: ungroupSelection,
    onSelectTool: () => setActiveTool("select"),
    onImagesTool: () => setActiveTool("images"),
    onTextTool: () => {
      setActiveTool("text")
      addText()
    },
    onShapesTool: () => setActiveTool("shapes"),
    onLayersTool: () => setActiveTool("layers"),
    onSettingsTool: () => setActiveTool("canvas"),
    onFit: fitToScreen,
    onActualSize: () => setCanvasZoom(1),
    onZoomIn: zoomIn,
    onZoomOut: zoomOut,
    onSendBackward: sendBackward,
    onBringForward: bringForward,
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    canvas.defaultCursor = activeTool === "select" ? "default" : "crosshair"
    canvas.hoverCursor = activeTool === "select" ? "move" : "crosshair"
  }, [activeTool])

  useEffect(() => {
    if (!activeDocument || saveState !== "unsaved") {
      return
    }

    queueAutosave()
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current)
      }
    }
  }, [activeDocument, queueAutosave, saveState])

  useEffect(() => {
    const onWindowBlur = () => {
      if (saveState === "unsaved") {
        void saveDocumentNow()
      }
    }

    const onPageHide = () => {
      if (saveStateRef.current === "unsaved") {
        void saveDocumentNow()
      }
    }

    window.addEventListener("blur", onWindowBlur)
    window.addEventListener("pagehide", onPageHide)
    return () => {
      window.removeEventListener("blur", onWindowBlur)
      window.removeEventListener("pagehide", onPageHide)
    }
  }, [saveDocumentNow, saveState])

  return {
    documents,
    projectPresets,
    canvasPresets: PHOTO_STUDIO_CANVAS_PRESETS,
    blendModes: PHOTO_STUDIO_BLEND_MODES,
    activeDocument,
    activePage,
    activeLayer,
    topLevelLayers,
    selectedLayerIds,
    activeTool,
    activePanel,
    isLeftPanelCollapsed,
    saveState,
    busyLabel,
    loadError,
    assetLoadError,
    lastAttemptedAssetPath,
    surfaceState,
    surfaceError,
    zoom,
    pageThumbnails,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    canDeletePage: (activeDocument?.pages.length ?? 0) > 1,
    isContextToolbarVisible: selectionUi.isContextToolbarVisible,
    isAdjustmentsPanelOpen,
    isCropping,
    isEditingFrameImage,
    startCrop,
    cancelCrop,
    applyCrop,
    startFrameImageEdit,
    cancelFrameImageEdit,
    applyFrameImageEdit,
    contextToolbarAnchor,
    canvasNodeRef: setCanvasNode,
    containerNodeRef: setContainerNode,
    setActiveTool,
    setActivePanel: (panel: PhotoStudioPanel) => {
      if (panel === "workspace") {
        setActiveTool("images")
        return
      }

      setActiveTool(panel)
    },
    toggleLeftPanel: () => setIsLeftPanelCollapsed((current) => !current),
    setLeftPanelCollapsed: setIsLeftPanelCollapsed,
    openAdjustmentsPanel,
    closeAdjustmentsPanel,
    retrySurface,
    retryLastAssetLoad,
    hoverImageAsset,
    clearFrameDropPreview,
    closeDocument,
    createBlankDocument,
    createFromSource,
    loadDocumentById,
    selectPage,
    addPage,
    duplicateCurrentPage,
    deleteCurrentPage,
    reorderPages,
    addImageAsset,
    dropImageAsset,
    addImageFromWorkspace,
    addText,
    addShape,
    convertSelectionToFrame,
    clearSelectedFrame,
    deleteSelection,
    duplicateSelection,
    groupSelection,
    ungroupSelection,
    bringForward,
    sendBackward,
    applyCanvasPreset,
    updateCanvasCustomSize,
    updateSmartGuides,
    updateLayoutGrid,
    changeBlendMode,
    flipSelectionHorizontal,
    flipSelectionVertical,
    changeCanvasSize,
    changeCanvasBackground,
    changeFill,
    changeStroke,
    changeStrokeWidth,
    changeOpacity,
    changeTextStyle,
    changeImageAdjustments,
    changeImageFilter,
    changeImageMask,
    changeImageCrop,
    resetImageCrop,
    applyPresetToSelection,
    toggleVisibility,
    toggleLock,
    renameLayer,
    selectLayer,
    reorderLayers,
    fitToScreen,
    zoomIn,
    zoomOut,
    undo,
    redo,
    saveDocumentNow,
    exportDocument,
    updateDocumentName,
    isTextInputTarget,
    drawState,
    onDrawToolChange,
    onBrushWidthChange,
    onBrushColorChange,
  }
}
