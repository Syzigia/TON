export type PhotoStudioBlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity"

export type PhotoStudioTool =
  | "select"
  | "images"
  | "photos"
  | "text"
  | "shapes"
  | "draw"
  | "ai"
  | "layers"
  | "canvas"
  | "icons"

export type PhotoStudioPanel =
  | "workspace"
  | "photos"
  | "text"
  | "shapes"
  | "draw"
  | "ai"
  | "layers"
  | "canvas"
  | "icons"

export type PhotoStudioSurfaceState = "idle" | "booting" | "ready" | "failed"

export type PhotoStudioUiState = {
  activePanel: PhotoStudioPanel
  surfaceState: PhotoStudioSurfaceState
  surfaceError: string | null
  assetLoadError: string | null
  lastAttemptedAssetPath: string | null
  isLeftPanelCollapsed: boolean
  isContextToolbarVisible: boolean
}

export type PhotoStudioLayerType =
  | "image"
  | "text"
  | "shape"
  | "frame"
  | "group"

export type PhotoStudioShapeKind =
  | "rect"
  | "circle"
  | "ellipse"
  | "triangle"
  | "line"
  | "diamond"
  | "rounded-rect"
  | "inverse-triangle"
  | "freehand"
  | "star"

export type PhotoStudioMaskShape = "rect" | "circle" | "ellipse" | "polygon"

export type PhotoStudioImageMaskShape =
  | PhotoStudioMaskShape
  | "rounded-rect"
  | "triangle"
  | "diamond"
  | "star"

export type PhotoStudioTransform = {
  x: number
  y: number
  width: number
  height: number
  scaleX: number
  scaleY: number
  rotation: number
  flipX: boolean
  flipY: boolean
  skewX?: number
  skewY?: number
}

export type PhotoStudioAdjustmentStack = {
  brightness: number
  contrast: number
  saturation: number
  grayscale: boolean
  sepia: boolean
  invert: boolean
  blur: number
  presetId?: string | null
}

export type PhotoStudioMask = {
  id: string
  name: string
  shape: PhotoStudioMaskShape
  points?: Array<{ x: number; y: number }>
}

export type PhotoStudioImageMask = {
  shape: PhotoStudioImageMaskShape
  cornerRadius?: number
  points?: Array<{ x: number; y: number }>
}

export type PhotoStudioFrameImage = {
  zoom: number
  offsetX: number
  offsetY: number
}

export type PhotoStudioLayerBase = {
  id: string
  name: string
  type: PhotoStudioLayerType
  visible: boolean
  locked: boolean
  opacity: number
  blendMode: PhotoStudioBlendMode
  transform: PhotoStudioTransform
  stroke?: string | null
  strokeWidth?: number
  strokeOpacity?: number
  shadow?: {
    color: string
    blur: number
    offsetX: number
    offsetY: number
    opacity: number
  } | null
}

export type PhotoStudioImageLayer = PhotoStudioLayerBase & {
  type: "image"
  workspacePath: string
  sourceKind?: "workspace" | "unsplash"
  sourceUrl?: string | null
  attribution?: PhotoStudioImageAttribution | null
  tintColor?: string | null
  crop: {
    x: number
    y: number
    width: number
    height: number
  } | null
  mask?: PhotoStudioImageMask | null
  maskId?: string | null
  adjustments: PhotoStudioAdjustmentStack
}

export type PhotoStudioTextLayer = PhotoStudioLayerBase & {
  type: "text"
  text: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fontStyle: string
  textAlign: "left" | "center" | "right" | "justify"
  lineHeight?: number
  letterSpacing?: number
  fill: string
  underline?: boolean
  linethrough?: boolean
}

export type PhotoStudioShapeLayer = PhotoStudioLayerBase & {
  type: "shape"
  shape: PhotoStudioShapeKind
  fill: string
  fillOpacity?: number
  cornerRadius?: number
  path?: string
}

export type PhotoStudioFrameLayer = PhotoStudioLayerBase & {
  type: "frame"
  shape: Exclude<PhotoStudioShapeKind, "line">
  fill: string
  fillOpacity?: number
  cornerRadius?: number
  path?: string
  workspacePath?: string | null
  sourceKind?: "workspace" | "unsplash"
  sourceUrl?: string | null
  attribution?: PhotoStudioImageAttribution | null
  frameImage?: PhotoStudioFrameImage | null
}

export type PhotoStudioGroupLayer = PhotoStudioLayerBase & {
  type: "group"
  childIds: string[]
}

export type PhotoStudioLayer =
  | PhotoStudioImageLayer
  | PhotoStudioTextLayer
  | PhotoStudioShapeLayer
  | PhotoStudioFrameLayer
  | PhotoStudioGroupLayer

export type PhotoStudioPreset = {
  id: string
  name: string
  adjustments: PhotoStudioAdjustmentStack
  createdAt: string
  updatedAt: string
}

export type PhotoStudioCanvasUnit = "px" | "cm" | "in"

export type PhotoStudioCanvas = {
  width: number
  height: number
  background: string
  pixelRatioBase: number
  displayUnit: PhotoStudioCanvasUnit
  displayWidth: number
  displayHeight: number
  dpi: number | null
  presetId: string | null
}

export type PhotoStudioGrid = {
  enabled: boolean
  size: number
  snap: boolean
}

export type PhotoStudioSmartGuides = {
  enabled: boolean
  snapThreshold: number
}

export type PhotoStudioLayoutGridPreset = "none" | "thirds" | "quarters"

export type PhotoStudioLayoutGrid = {
  preset: PhotoStudioLayoutGridPreset
  visible: boolean
  snap: boolean
}

export type PhotoStudioGuide = {
  id: string
  axis: "x" | "y"
  position: number
}

export type PhotoStudioScene = {
  version: number
  objects: unknown[]
  background?: string
}

export type PhotoStudioPage = {
  id: string
  name: string
  canvas: PhotoStudioCanvas
  layers: {
    order: string[]
    entities: Record<string, PhotoStudioLayer>
  }
  activeLayerIds: string[]
  masks: Record<string, PhotoStudioMask>
  grid: PhotoStudioGrid
  smartGuides: PhotoStudioSmartGuides
  layoutGrid: PhotoStudioLayoutGrid
  guides: PhotoStudioGuide[]
  scene?: PhotoStudioScene | null
  updatedAt: string
  createdAt: string
}

export type PhotoStudioDocument = {
  id: string
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7
  name: string
  sourcePaths: string[]
  pages: PhotoStudioPage[]
  activePageId: string
  updatedAt: string
  createdAt: string
}

export type PhotoStudioDocumentSummary = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  sourcePaths: string[]
  canvas: PhotoStudioCanvas
  activePageId: string
  pageCount: number
  thumbnailPath: string | null
}

export type PhotoStudioImageAttribution = {
  provider: "unsplash"
  photographer: string
  photographerUrl: string
  photoUrl: string
  downloadLocation?: string | null
}

export type PhotoStudioCanvasAssetRef = {
  path?: string | null
  name: string
  modifiedAt: string | null
  imageWidth?: number | null
  imageHeight?: number | null
  sourceKind?: "workspace" | "unsplash"
  sourceUrl?: string | null
  attribution?: PhotoStudioImageAttribution | null
}

export type PhotoStudioIconSearchResult = {
  id: string
  prefix: string
  name: string
  collection: string
  license: string | null
  previewUrl: string
}

export type PhotoStudioPhotoSearchResult = {
  id: string
  previewUrl: string
  insertUrl: string
  description: string | null
  photographer: string
  photographerUrl: string
  photoUrl: string
  downloadLocation: string
  color: string | null
  width: number
  height: number
}

export type PhotoStudioPresetCollection = {
  version: 1 | 2
  updatedAt: string
  presets: PhotoStudioPreset[]
}

export type PhotoStudioExportRequest = {
  format: "png" | "jpeg" | "pdf"
  quality?: number
  pixelRatio: number
  selectedLayerId?: string | null
  fileName: string
  dataUrl: string
}

export type PhotoStudioHistoryEntry = {
  id: string
  at: string
  document: PhotoStudioDocument
}

export type PhotoStudioGeneratedFileRequest = {
  path: string
  contentType: string
  dataUrl: string
}

export type PhotoStudioCanvasPreset = {
  id: string
  name: string
  category:
    | "quick"
    | "instagram"
    | "facebook"
    | "youtube"
    | "linkedin"
    | "twitter"
    | "print"
  width: number
  height: number
  displayUnit: PhotoStudioCanvasUnit
  displayWidth: number
  displayHeight: number
  dpi: number | null
}

export type PhotoStudioDrawTool = "selection" | "brush" | "highlighter" | "pen"

export type PhotoStudioDrawState = {
  drawTool: PhotoStudioDrawTool
  brushWidth: number
  brushColor: string
}

export type PhotoStudioAiGenerationState = {
  prompt: string
  isGenerating: boolean
  generationError: string | null
  generatedImageUrl: string | null
}
