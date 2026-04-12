import {
  createGenericArtifactExtractor,
  createNestedOutputArtifactExtractor,
  createSinglePathArtifactExtractor,
} from "./tool-artifact-adapters"

export type ToolExecutionMode =
  | "transform"
  | "variants"
  | "analysis"
  | "research"

export type ToolOperationType =
  | "transform"
  | "variant-generator"
  | "analysis"
  | "conversion"
  | "research"

export type ToolRiskLevel = "low" | "moderate" | "high" | "critical"

export type ToolRuntimeProfile =
  | "light"
  | "standard"
  | "heavy-cpu"
  | "heavy-network"
  | "workflow"

export type NormalizedArtifactResult = {
  producedPaths: string[]
  finalPaths: string[]
  intermediatePaths: string[]
  displayPaths: string[]
  success: boolean
}

export type ToolSemantics = {
  toolId: string
  domain: "production" | "photos" | "audio-video" | "pdf" | "creative"
  operationType: ToolOperationType
  mutatesWorkspace: boolean
  producesArtifacts: boolean
  defaultMode: ToolExecutionMode
  supportsSuppressIntermediateEvents: boolean
  riskLevel: ToolRiskLevel
  approvalByDefault: boolean
  runtimeProfile: ToolRuntimeProfile
  extractArtifacts: (rawResult: unknown) => NormalizedArtifactResult
}

function createSemantics(
  params: Omit<ToolSemantics, "extractArtifacts"> & {
    extractArtifacts?: ToolSemantics["extractArtifacts"]
  }
): ToolSemantics {
  return {
    ...params,
    extractArtifacts:
      params.extractArtifacts ?? createGenericArtifactExtractor(),
  }
}

const singlePathExtractor = createSinglePathArtifactExtractor()
const nestedOutputExtractor = createNestedOutputArtifactExtractor()

const catalogEntries: ToolSemantics[] = [
  createSemantics({
    toolId: "convert-to-webp",
    domain: "production",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: false,
    runtimeProfile: "standard",
  }),
  createSemantics({
    toolId: "background-remover",
    domain: "production",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-network",
  }),
  createSemantics({
    toolId: "format-converter",
    domain: "production",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: false,
    runtimeProfile: "standard",
  }),
  createSemantics({
    toolId: "image-resizer",
    domain: "production",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: false,
    runtimeProfile: "standard",
  }),
  createSemantics({
    toolId: "image-vectorizer",
    domain: "production",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
  }),
  createSemantics({
    toolId: "audio-converter",
    domain: "production",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "standard",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "batch-asset-resizer",
    domain: "production",
    operationType: "variant-generator",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "variants",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: false,
    runtimeProfile: "standard",
  }),
  createSemantics({
    toolId: "preflight-checker",
    domain: "production",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: false,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
  }),
  createSemantics({
    toolId: "watermark-proofer",
    domain: "production",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: false,
    runtimeProfile: "standard",
  }),
  createSemantics({
    toolId: "image-enhancer",
    domain: "production",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: true,
    runtimeProfile: "heavy-network",
  }),
  createSemantics({
    toolId: "blurred-photos-detector",
    domain: "photos",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: false,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
  }),
  ...[
    "change-brightness",
    "change-contrast",
    "change-temperature",
    "change-tint",
    "change-saturation",
    "adjust-vignette",
    "adjust-grain",
    "apply-grayscale",
    "apply-sepia",
    "apply-negative",
    "apply-threshold",
    "change-gamma",
    "recover-highlights",
    "recover-shadows",
    "apply-sharpen",
    "apply-blur",
    "detect-edges",
    "apply-lut",
    "photo-pipeline",
  ].map((toolId) =>
    createSemantics({
      toolId,
      domain: "photos",
      operationType: "transform",
      mutatesWorkspace: true,
      producesArtifacts: true,
      defaultMode: "transform",
      supportsSuppressIntermediateEvents: toolId === "photo-pipeline",
      riskLevel: "moderate",
      approvalByDefault: false,
      runtimeProfile: toolId === "photo-pipeline" ? "heavy-cpu" : "standard",
    })
  ),
  createSemantics({
    toolId: "transcribe",
    domain: "audio-video",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: true,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-network",
    extractArtifacts: nestedOutputExtractor,
  }),
  createSemantics({
    toolId: "extract-highlights",
    domain: "audio-video",
    operationType: "variant-generator",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "variants",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: true,
    runtimeProfile: "heavy-network",
    extractArtifacts: nestedOutputExtractor,
  }),
  createSemantics({
    toolId: "normalize-audio",
    domain: "audio-video",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
    extractArtifacts: nestedOutputExtractor,
  }),
  createSemantics({
    toolId: "remove-silence",
    domain: "audio-video",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
    extractArtifacts: nestedOutputExtractor,
  }),
  createSemantics({
    toolId: "audio-pipeline",
    domain: "audio-video",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
  }),
  createSemantics({
    toolId: "pdf-merger",
    domain: "pdf",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "pdf-splitter",
    domain: "pdf",
    operationType: "variant-generator",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "variants",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
  }),
  createSemantics({
    toolId: "pdf-to-images",
    domain: "pdf",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
  }),
  createSemantics({
    toolId: "images-to-pdf",
    domain: "pdf",
    operationType: "conversion",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "pdf-compressor",
    domain: "pdf",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "heavy-cpu",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "pdf-metadata-editor",
    domain: "pdf",
    operationType: "analysis",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "moderate",
    approvalByDefault: true,
    runtimeProfile: "light",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "pdf-text-extractor",
    domain: "pdf",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: true,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "color-palette-converter",
    domain: "creative",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: false,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
  }),
  createSemantics({
    toolId: "extract-color-palette",
    domain: "creative",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: false,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
  }),
  createSemantics({
    toolId: "identify-typography-from-image",
    domain: "creative",
    operationType: "analysis",
    mutatesWorkspace: false,
    producesArtifacts: false,
    defaultMode: "analysis",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
  }),
  createSemantics({
    toolId: "generate-social-copy-pdf",
    domain: "creative",
    operationType: "variant-generator",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "variants",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "low",
    approvalByDefault: false,
    runtimeProfile: "light",
    extractArtifacts: singlePathExtractor,
  }),
  createSemantics({
    toolId: "generate-trending-report",
    domain: "creative",
    operationType: "research",
    mutatesWorkspace: false,
    producesArtifacts: true,
    defaultMode: "research",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: true,
    runtimeProfile: "workflow",
  }),
  createSemantics({
    toolId: "generate-visual-moodboard",
    domain: "creative",
    operationType: "research",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "research",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: true,
    runtimeProfile: "workflow",
  }),
  createSemantics({
    toolId: "generate-brand-manual",
    domain: "creative",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: false,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "workflow",
  }),
  createSemantics({
    toolId: "background-remove-enhance",
    domain: "production",
    operationType: "transform",
    mutatesWorkspace: true,
    producesArtifacts: true,
    defaultMode: "transform",
    supportsSuppressIntermediateEvents: true,
    riskLevel: "high",
    approvalByDefault: false,
    runtimeProfile: "workflow",
  }),
]

export const toolSemanticsCatalog = Object.fromEntries(
  catalogEntries.map((entry) => [entry.toolId, entry])
) as Record<string, ToolSemantics>

export function getToolSemantics(toolId: string): ToolSemantics | null {
  return toolSemanticsCatalog[toolId] ?? null
}

export function getMutableToolIds(): string[] {
  return catalogEntries
    .filter((entry) => entry.mutatesWorkspace || entry.producesArtifacts)
    .map((entry) => entry.toolId)
}

export function getAllToolSemantics(): ToolSemantics[] {
  return [...catalogEntries]
}
