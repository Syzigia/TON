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

  const pathKinds = extractWorkspacePathMatches(text).map((path) =>
    classifyPathKind(path)
  )
  const containsAudioOrVideoAsset = pathKinds.some(
    (kind) => kind === "audio" || kind === "video"
  )
  const containsImageAsset = pathKinds.some((kind) => kind === "image")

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

  return intents
}
