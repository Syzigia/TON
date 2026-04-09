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
  | "text"
  | "shapes"
  | "draw"
  | "ai"
  | "layers"
  | "canvas"
  | "templates"
  | "icons"
  | "upload"

export type PhotoStudioPanel =
  | "workspace"
  | "text"
  | "shapes"
  | "draw"
  | "ai"
  | "layers"
  | "canvas"
  | "templates"
  | "icons"
  | "upload"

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

export type PhotoStudioLayerType = "image" | "text" | "shape" | "group"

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
  crop: {
    x: number
    y: number
    width: number
    height: number
  } | null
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

export type PhotoStudioGroupLayer = PhotoStudioLayerBase & {
  type: "group"
  childIds: string[]
}

export type PhotoStudioLayer =
  | PhotoStudioImageLayer
  | PhotoStudioTextLayer
  | PhotoStudioShapeLayer
  | PhotoStudioGroupLayer

export type PhotoStudioPreset = {
  id: string
  name: string
  adjustments: PhotoStudioAdjustmentStack
  createdAt: string
  updatedAt: string
}

export type PhotoStudioCanvas = {
  width: number
  height: number
  background: string
  pixelRatioBase: number
}

export type PhotoStudioGrid = {
  enabled: boolean
  size: number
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

export type PhotoStudioDocument = {
  id: string
  version: 1 | 2
  name: string
  canvas: PhotoStudioCanvas
  sourcePaths: string[]
  layers: {
    order: string[]
    entities: Record<string, PhotoStudioLayer>
  }
  activeLayerIds: string[]
  masks: Record<string, PhotoStudioMask>
  grid: PhotoStudioGrid
  guides: PhotoStudioGuide[]
  scene?: PhotoStudioScene | null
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
  thumbnailPath: string | null
}

export type PhotoStudioPresetCollection = {
  version: 1 | 2
  updatedAt: string
  presets: PhotoStudioPreset[]
}

export type PhotoStudioExportRequest = {
  format: "png" | "jpeg"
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

export type PhotoStudioDrawTool = "selection" | "brush" | "highlighter"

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
