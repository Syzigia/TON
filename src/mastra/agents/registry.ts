import type { Agent } from "@mastra/core/agent"
import { productionAgent } from "./production"
import { photosAgent } from "./photos"
import { pdfAgent } from "./pdf"
import { audioVideoAgent } from "./audio-video"
import { creativeAgent } from "./creative"
import { brandManualAgent } from "./brand-manual"

export type RegisteredAgentDomain =
  | "production"
  | "photos"
  | "pdf"
  | "audio-video"
  | "creative"

export type AgentCapabilityEntry = {
  id: string
  primitiveId: string
  displayName: string
  description: string
  domain: RegisteredAgentDomain
  capabilityKeywords: string[]
  supportedToolIds: string[]
  agent: Agent
}

const agentCapabilityRegistry: AgentCapabilityEntry[] = [
  {
    id: "productionAgent",
    primitiveId: "production-agent",
    displayName: "production-agent",
    description:
      "Asset processing and conversion specialist for background removal, format conversion, resizing, vectorization, batch variants, watermarking, and enhancement.",
    domain: "production",
    capabilityKeywords: [
      "background removal",
      "format conversion",
      "webp conversion",
      "image resizing",
      "vectorization",
      "batch asset resizing",
      "watermarking",
      "image enhancement",
      "audio conversion",
      "preflight",
    ],
    supportedToolIds: [
      "convert-to-webp",
      "background-remover",
      "format-converter",
      "image-resizer",
      "image-vectorizer",
      "audio-converter",
      "batch-asset-resizer",
      "preflight-checker",
      "watermark-proofer",
      "image-enhancer",
    ],
    agent: productionAgent,
  },
  {
    id: "photosAgent",
    primitiveId: "photos-agent",
    displayName: "photos-agent",
    description:
      "Photo editing specialist for color grading, LUTs, exposure, contrast, tone recovery, sharpness, blur, filters, and sequential photo pipelines.",
    domain: "photos",
    capabilityKeywords: [
      "photo enhancement",
      "color grading",
      "contrast",
      "brightness",
      "temperature",
      "tint",
      "saturation",
      "sharpen",
      "blur",
      "lut",
      "photo pipeline",
    ],
    supportedToolIds: [
      "blurred-photos-detector",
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
    ],
    agent: photosAgent,
  },
  {
    id: "pdfAgent",
    primitiveId: "pdf-agent",
    displayName: "pdf-agent",
    description:
      "PDF specialist for merging, splitting, compressing, metadata edits, image conversion, and text extraction.",
    domain: "pdf",
    capabilityKeywords: [
      "merge pdf",
      "split pdf",
      "compress pdf",
      "pdf metadata",
      "pdf to images",
      "images to pdf",
      "text extraction",
    ],
    supportedToolIds: [
      "pdf-merger",
      "pdf-splitter",
      "pdf-to-images",
      "images-to-pdf",
      "pdf-compressor",
      "pdf-metadata-editor",
      "pdf-text-extractor",
    ],
    agent: pdfAgent,
  },
  {
    id: "audioVideoAgent",
    primitiveId: "audio-video-agent",
    displayName: "audio-video-agent",
    description:
      "Audio/video specialist for transcription, highlights, loudness normalization, silence removal, and sequential audio pipelines.",
    domain: "audio-video",
    capabilityKeywords: [
      "transcription",
      "highlights",
      "normalize audio",
      "remove silence",
      "audio pipeline",
    ],
    supportedToolIds: [
      "transcribe",
      "extract-highlights",
      "normalize-audio",
      "remove-silence",
      "audio-pipeline",
    ],
    agent: audioVideoAgent,
  },
  {
    id: "creativeAgent",
    primitiveId: "creative-agent",
    displayName: "creative-agent",
    description:
      "Research, report, moodboard, social media copy, color palette, and typography specialist for trend analysis, topic investigation, visual inspiration, copywriting, palette conversion, palette extraction, font identification, type pairing, and PDF generation.",
    domain: "creative",
    capabilityKeywords: [
      "research",
      "trends",
      "topic investigation",
      "report generation",
      "moodboard",
      "visual moodboard",
      "visual references",
      "design inspiration",
      "referencias visuales",
      "social media copy",
      "social copy",
      "copywriting",
      "caption",
      "captions",
      "hooks",
      "post text",
      "redes sociales",
      "copy para redes",
      "copies para redes",
      "caption instagram",
      "instagram caption",
      "linkedin post",
      "tiktok caption",
      "reels caption",
      "humanize copy",
      "humanizar copy",
      "humanizar texto",
      "social copy pdf",
      "pdf de copies",
      "color palette",
      "paleta de color",
      "palette conversion",
      "convert colors",
      "extract colors",
      "extraer colores",
      "font identification",
      "identify font",
      "typography",
      "tipografia",
      "tipografía",
      "font pairing",
      "type pairing",
      "google fonts",
      "pantone",
      "cmyk",
      "print separation",
      "separacion de colores",
    ],
    supportedToolIds: [
      "color-palette-converter",
      "extract-color-palette",
      "generate-social-copy-pdf",
      "generate-trending-report",
      "generate-visual-moodboard",
      "identify-typography-from-image",
    ],
    agent: creativeAgent,
  },
  {
    id: "brandManualAgent",
    primitiveId: "brand-manual-agent",
    displayName: "brand-manual-agent",
    description:
      "Brand manual specialist for turning a logo, palette, and brand brief into an editable multi-page Photo Studio document.",
    domain: "creative",
    capabilityKeywords: [
      "brand manual",
      "brand guide",
      "brand book",
      "manual de marca",
      "lineamientos de marca",
      "logo guidelines",
    ],
    supportedToolIds: ["generate-brand-manual"],
    agent: brandManualAgent,
  },
]

export function getAgentCapabilityRegistry(): AgentCapabilityEntry[] {
  return [...agentCapabilityRegistry]
}

export function buildCoordinatorRoutingGuidance(): string {
  return getAgentCapabilityRegistry()
    .map((entry) => {
      const capabilities = entry.capabilityKeywords.join(", ")
      const tools = entry.supportedToolIds.join(", ")
      return `### ${entry.displayName}
- ${entry.description}
- Keywords: ${capabilities}
- Tools: ${tools}`
    })
    .join("\n\n")
}
