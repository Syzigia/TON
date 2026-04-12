import {
  classifyPathKind,
  extractWorkspacePathMatches,
  normalizeText,
} from "./path-analysis"

export type DelegationIntent =
  | "brandManual"
  | "backgroundRemoval"
  | "photoEnhancement"
  | "audioVideoProcessing"
  | "creativeAnalysis"

const BRAND_MANUAL_PATTERNS = [
  /\bbrand\s+manual\b/i,
  /\bbrand\s+guide\b/i,
  /\bbrand\s+book\b/i,
  /\bbrand\s+guidelines?\b/i,
  /\bmanual\s+de\s+marca\b/i,
  /\blineamientos?\s+de\s+marca\b/i,
  /\bgu[ií]a\s+de\s+marca\b/i,
  /\bmanual\s+corporativo\b/i,
]

const BACKGROUND_REMOVAL_PATTERNS = [
  /remove\s+background/i,
  /background\s+remov/i,
  /transparent\s+background/i,
  /sin\s+fondo/i,
  /quitar\s+fondo/i,
  /eliminar\s+fondo/i,
  /fondo\s+transparente/i,
]

const PHOTO_ENHANCE_PATTERNS = [
  /contrast/i,
  /brightness/i,
  /color/i,
  /saturation/i,
  /temperature/i,
  /tint/i,
  /sharpen/i,
  /sharpness/i,
  /clarity/i,
  /vignette/i,
  /grain/i,
  /gamma/i,
  /recover\s+highlights?/i,
  /shadow/i,
  /blur/i,
  /blurry/i,
  /detect\s+blurr?/i,
  /lut/i,
  /photo\s+pipeline/i,
  /contraste/i,
  /brillo/i,
  /saturaci[oó]n/i,
  /temperatura/i,
  /nitidez/i,
  /sombras/i,
  /luces/i,
  /recuperar\s+luces/i,
  /borros[ao]s?/i,
  /desenfoque/i,
  /imagen\s+m[aá]s\s+n[íi]tida/i,
  /equilibrad/i,
]

const AUDIO_VIDEO_OPERATION_PATTERNS = [
  /remove[\s-]?silence/i,
  /silenc(?:e|ios?)/i,
  /normalize-audio/i,
  /transcrib/i,
  /highlight/i,
  /loudness/i,
  /lufs/i,
  /audio\s+pipeline/i,
  /normalizar?\s+audio/i,
]

const CREATIVE_RESEARCH_PATTERNS = [
  /\bmoodboard\b/i,
  /\bresearch\b/i,
  /\btrend(?:s|ing)?\b/i,
  /\breport\b/i,
  /investiga/i,
  /tendencias?/i,
  /referencias?\s+(?:visuales?|de\s+dise[Ãñ]o)/i,
  /inspiraci[Ãó]n\s+visual/i,
]

const SOCIAL_COPY_PATTERNS = [
  /\bsocial\s+(?:media\s+)?copy\b/i,
  /\bsocial\s+caption/i,
  /\b(?:instagram|linkedin|tiktok|reels|facebook|threads|x)\s+(?:caption|post|copy)\b/i,
  /\bcaption(?:s)?\b/i,
  /\bcopywriting\b/i,
  /\bcop(?:y|ies)\s+(?:para|de)\s+redes/i,
  /redes\s+sociales/i,
  /\bpost\s+(?:text|copy|caption)\b/i,
  /texto\s+(?:para|de)\s+(?:post|publicacion(?:es)?|redes)/i,
  /publicaci(?:on|ones).*\bredes/i,
  /humaniz(?:a|ar|ado).*(?:texto|copy|caption|post|copies)/i,
  /copies?\s+(?:para|de)\s+(?:instagram|linkedin|tiktok|reels|facebook|threads|x)/i,
  /gancho\s+(?:para|de)\s+(?:post|redes|instagram|tiktok|reels|linkedin)/i,
]

const COLOR_PALETTE_PATTERNS = [
  /\bpalette\b/i,
  /\bpaleta\b/i,
  /\bpantone\b/i,
  /\bcmyk\b/i,
  /\bhex\b/i,
  /\brgb\b/i,
  /convert(?:ir)?\s+(?:color|colors|colores)/i,
  /extra(?:er|ct)\s+(?:color|colors|colores)/i,
  /separaci[oÃ³]n\s+de\s+colores/i,
  /print\s+separation/i,
]

const TYPOGRAPHY_ANALYSIS_PATTERNS = [
  /\btypography\b/i,
  /\bfont(?:s)?\b/i,
  /\btype\s+pairing\b/i,
  /\bgoogle\s+fonts\b/i,
  /\badobe\s+fonts\b/i,
  /\bfuente(?:s)?\b/i,
  /tipograf/i,
  /identifica(?:r)?\s+(?:la\s+)?(?:tipograf|fuente)/i,
  /identify\s+(?:the\s+)?(?:typography|font)/i,
  /combinaciones?\s+tipograficas?/i,
]

function includesAnyPattern(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text))
}

export function shouldRequireBackgroundRemoval(text: string): boolean {
  return includesAnyPattern(text, BACKGROUND_REMOVAL_PATTERNS)
}

export function shouldRequireBrandManual(text: string): boolean {
  return includesAnyPattern(text, BRAND_MANUAL_PATTERNS)
}

export function shouldRequirePhotoEnhancement(text: string): boolean {
  if (!includesAnyPattern(text, PHOTO_ENHANCE_PATTERNS)) {
    return false
  }

  if (includesAnyPattern(text, COLOR_PALETTE_PATTERNS)) {
    return false
  }

  if (includesAnyPattern(text, SOCIAL_COPY_PATTERNS)) {
    return false
  }

  const pathKinds = extractWorkspacePathMatches(text).map((path) =>
    classifyPathKind(path)
  )
  const containsAudioOrVideoAsset = pathKinds.some(
    (kind) => kind === "audio" || kind === "video"
  )
  const containsImageAsset = pathKinds.some((kind) => kind === "image")

  if (
    !containsImageAsset &&
    !containsAudioOrVideoAsset &&
    includesAnyPattern(text, CREATIVE_RESEARCH_PATTERNS)
  ) {
    return false
  }

  if (!containsAudioOrVideoAsset || containsImageAsset) {
    return true
  }

  return !/extract\s+highlights?/i.test(text)
}

export function shouldRequireAudioVideoProcessing(text: string): boolean {
  if (includesAnyPattern(text, AUDIO_VIDEO_OPERATION_PATTERNS)) {
    return true
  }

  return extractWorkspacePathMatches(text).some((path) => {
    const kind = classifyPathKind(path)
    return kind === "audio" || kind === "video"
  })
}

export function shouldRequireCreativeAnalysis(text: string): boolean {
  return (
    includesAnyPattern(text, CREATIVE_RESEARCH_PATTERNS) ||
    includesAnyPattern(text, SOCIAL_COPY_PATTERNS) ||
    includesAnyPattern(text, COLOR_PALETTE_PATTERNS) ||
    includesAnyPattern(text, TYPOGRAPHY_ANALYSIS_PATTERNS)
  )
}

function extractTextFragmentsFromUnknown(value: unknown, out: string[]) {
  if (!value) return

  if (typeof value === "string") {
    const normalized = normalizeText(value)
    if (normalized) out.push(normalized)
    return
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      extractTextFragmentsFromUnknown(item, out)
    }
    return
  }

  if (typeof value !== "object") {
    return
  }

  const record = value as Record<string, unknown>

  if ("text" in record) {
    extractTextFragmentsFromUnknown(record.text, out)
  }
  if ("content" in record) {
    extractTextFragmentsFromUnknown(record.content, out)
  }
  if ("parts" in record) {
    extractTextFragmentsFromUnknown(record.parts, out)
  }
}

export function getCombinedTextFromMessages(messages: unknown[]): string {
  const chunks: string[] = []
  for (const message of messages) {
    extractTextFragmentsFromUnknown(message, chunks)
  }
  return chunks.join("\n")
}

export function inferDelegationIntentsFromPrompt(
  prompt: string
): DelegationIntent[] {
  const intents: DelegationIntent[] = []

  if (shouldRequireBrandManual(prompt)) {
    intents.push("brandManual")
  }

  if (shouldRequireBackgroundRemoval(prompt)) {
    intents.push("backgroundRemoval")
  }

  if (shouldRequirePhotoEnhancement(prompt)) {
    intents.push("photoEnhancement")
  }

  if (shouldRequireAudioVideoProcessing(prompt)) {
    intents.push("audioVideoProcessing")
  }

  if (shouldRequireCreativeAnalysis(prompt)) {
    intents.push("creativeAnalysis")
  }

  return intents
}
