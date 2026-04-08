const WORKSPACE_PATH_REGEX =
  /(?:[a-zA-Z0-9 _.-]+\/)*[a-zA-Z0-9 _.-]+\.[a-zA-Z0-9]{2,8}/g

export type PathKind = "image" | "audio" | "video" | "pdf" | "text" | "other"

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
  "tif",
  "tiff",
  "avif",
  "heic",
  "svg",
])

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "flac",
  "opus",
  "aiff",
  "wma",
])

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "mov",
  "m4v",
  "webm",
  "avi",
  "mkv",
  "flv",
  "wmv",
])

const PDF_EXTENSIONS = new Set(["pdf"])
const TEXT_EXTENSIONS = new Set(["txt", "md", "rtf"])

const OUTPUT_PATH_KEYS = new Set([
  "output",
  "outputpath",
  "outputs",
  "outputfiles",
  "finaloutputs",
  "finaloutput",
  "finalpaths",
  "displaypaths",
  "pdfpath",
  "webp",
  "resultpath",
])

export function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizePath(path: string): string {
  return path
    .replace(/^\.?\//, "")
    .replace(/^\/+/, "")
    .trim()
}

export function normalizePromptForMatching(prompt: string): string {
  return prompt.replace(/\\/g, "/")
}

export function extractWorkspacePathMatches(value: string): string[] {
  const matches = value.match(WORKSPACE_PATH_REGEX) ?? []
  WORKSPACE_PATH_REGEX.lastIndex = 0
  return Array.from(
    new Set(matches.map((match) => normalizePath(match)).filter(Boolean))
  )
}

export function classifyPathKind(path: string): PathKind {
  const normalized = normalizePath(path).toLowerCase()
  const ext = normalized.includes(".") ? normalized.split(".").pop() ?? "" : ""

  if (IMAGE_EXTENSIONS.has(ext)) return "image"
  if (AUDIO_EXTENSIONS.has(ext)) return "audio"
  if (VIDEO_EXTENSIONS.has(ext)) return "video"
  if (PDF_EXTENSIONS.has(ext)) return "pdf"
  if (TEXT_EXTENSIONS.has(ext)) return "text"
  return "other"
}

function getPathStemTokens(path: string): string[] {
  const normalized = normalizePath(path).toLowerCase()
  const fileName = normalized.split("/").pop() ?? normalized
  const stem = fileName.replace(/\.[^.]+$/, "")

  return Array.from(
    new Set(
      stem
        .split(/[^a-z0-9]+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 3)
    )
  )
}

export function pathsAreRelated(left: string, right: string): boolean {
  const leftTokens = new Set(getPathStemTokens(left))
  const rightTokens = getPathStemTokens(right)

  if (leftTokens.size === 0 || rightTokens.length === 0) {
    return false
  }

  return rightTokens.some((token) => leftTokens.has(token))
}

export function inferTargetKindsFromPrompt(prompt: string): Set<PathKind> {
  const kinds = new Set<PathKind>()

  for (const path of extractWorkspacePathMatches(prompt)) {
    kinds.add(classifyPathKind(path))
  }

  return kinds
}

function collectPathsFromObject(value: unknown, out: Set<string>, keyHint?: string) {
  if (!value) return

  if (typeof value === "string") {
    const matches = extractWorkspacePathMatches(value)
    const isPathBearingField = keyHint ? OUTPUT_PATH_KEYS.has(keyHint) : false

    if (isPathBearingField) {
      for (const match of matches) {
        out.add(match)
      }
      return
    }

    const normalized = normalizePath(value)
    if (matches.length === 1 && matches[0] === normalized && !/[\r\n,]/.test(value)) {
      out.add(normalized)
    }
    return
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectPathsFromObject(item, out, keyHint)
    }
    return
  }

  if (typeof value !== "object") {
    return
  }

  const record = value as Record<string, unknown>
  for (const [key, child] of Object.entries(record)) {
    const lowered = key.toLowerCase()
    collectPathsFromObject(
      child,
      out,
      OUTPUT_PATH_KEYS.has(lowered) ? lowered : undefined
    )
  }
}

export function classifyAsFinalOutput(path: string): boolean {
  const normalized = path.toLowerCase()
  if (normalized.includes("__final")) return true

  const finalFolders = [
    "final",
    "finals",
    "backgroundremoved",
    "highlights",
    "transcription",
    "normalized",
    "silence-removed",
    "enhanced",
    "vectorized",
  ]

  const root = normalized.split("/")[0] ?? ""
  return finalFolders.includes(root)
}

export function extractWorkspacePathsFromDelegationResult(
  result: unknown,
  max = 4
): string[] {
  const found = new Set<string>()
  collectPathsFromObject(result, found)

  return Array.from(found).slice(0, max)
}
