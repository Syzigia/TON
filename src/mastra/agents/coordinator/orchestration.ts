const WORKSPACE_PATH_REGEX =
  /(?:[a-zA-Z0-9 _.-]+\/)*[a-zA-Z0-9 _.-]+\.[a-zA-Z0-9]{2,8}/g

type RunOrchestrationState = {
  updatedAt: number
  recentOutputPaths: string[]
  recentFinalOutputPaths: string[]
  recentSuccessfulDelegations: DelegationFingerprint[]
  requiredIntents: {
    backgroundRemoval: boolean
    photoEnhancement: boolean
    audioVideoProcessing: boolean
  }
  completedIntents: {
    backgroundRemoval: boolean
    photoEnhancement: boolean
    audioVideoProcessing: boolean
  }
}

type PathKind = "image" | "audio" | "video" | "pdf" | "text" | "other"
type DelegationIntent =
  | "backgroundRemoval"
  | "photoEnhancement"
  | "audioVideoProcessing"
type DelegationFingerprint = {
  primitiveId: string
  intents: DelegationIntent[]
  paths: string[]
}

const RUN_TTL_MS = 30 * 60_000
const MAX_RUNS = 200
const MAX_PATHS_PER_RUN = 12
const MAX_SUCCESSFUL_DELEGATIONS = 24

const runState = new Map<string, RunOrchestrationState>()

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
  /highlight/i,
  /shadow/i,
  /photo\s+pipeline/i,
  /contraste/i,
  /brillo/i,
  /saturaci[oó]n/i,
  /temperatura/i,
  /nitidez/i,
  /sombras/i,
  /luces/i,
  /imagen\s+m[aá]s\s+n[ií]tida/i,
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

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function normalizePath(path: string): string {
  return path
    .replace(/^\.?\//, "")
    .replace(/^\/+/, "")
    .trim()
}

function normalizePromptForMatching(prompt: string): string {
  return prompt.replace(/\\/g, "/")
}

function extractWorkspacePathMatches(value: string): string[] {
  const matches = value.match(WORKSPACE_PATH_REGEX) ?? []
  WORKSPACE_PATH_REGEX.lastIndex = 0
  return Array.from(new Set(matches.map((match) => normalizePath(match)).filter(Boolean)))
}

function classifyPathKind(path: string): PathKind {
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

function pathsAreRelated(left: string, right: string): boolean {
  const leftTokens = new Set(getPathStemTokens(left))
  const rightTokens = getPathStemTokens(right)

  if (leftTokens.size === 0 || rightTokens.length === 0) {
    return false
  }

  return rightTokens.some((token) => leftTokens.has(token))
}

function includesAnyPattern(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text))
}

function shouldRequireBackgroundRemoval(text: string): boolean {
  return includesAnyPattern(text, BACKGROUND_REMOVAL_PATTERNS)
}

function shouldRequirePhotoEnhancement(text: string): boolean {
  return includesAnyPattern(text, PHOTO_ENHANCE_PATTERNS)
}

function shouldRequireAudioVideoProcessing(text: string): boolean {
  if (includesAnyPattern(text, AUDIO_VIDEO_OPERATION_PATTERNS)) {
    return true
  }

  return extractWorkspacePathMatches(text).some((path) => {
    const kind = classifyPathKind(path)
    return kind === "audio" || kind === "video"
  })
}

function inferTargetKindsFromPrompt(prompt: string): Set<PathKind> {
  const kinds = new Set<PathKind>()

  for (const path of extractWorkspacePathMatches(prompt)) {
    kinds.add(classifyPathKind(path))
  }

  if (shouldRequireBackgroundRemoval(prompt) || shouldRequirePhotoEnhancement(prompt)) {
    kinds.add("image")
  }

  if (shouldRequireAudioVideoProcessing(prompt)) {
    kinds.add("audio")
    kinds.add("video")
  }

  return kinds
}

function summarizeDelegationErrorMessage(message: string): string {
  const normalized = message.replace(/\s+/g, " ").trim()
  if (!normalized) {
    return "tool or validation error"
  }

  if (/tool input validation failed/i.test(normalized)) {
    return "tool input validation error"
  }

  if (/file not found/i.test(normalized)) {
    return "file not found"
  }

  if (/timed out|timeout/i.test(normalized)) {
    return "timeout"
  }

  return normalized.length > 180
    ? `${normalized.slice(0, 177).trim()}...`
    : normalized
}

function pruneExpiredRuns(now: number) {
  for (const [runId, state] of runState.entries()) {
    if (now - state.updatedAt > RUN_TTL_MS) {
      runState.delete(runId)
    }
  }
}

function pruneOverflow() {
  if (runState.size <= MAX_RUNS) {
    return
  }

  const sorted = Array.from(runState.entries()).sort(
    (a, b) => a[1].updatedAt - b[1].updatedAt
  )

  const overflow = runState.size - MAX_RUNS
  for (let i = 0; i < overflow; i++) {
    const item = sorted[i]
    if (item) {
      runState.delete(item[0])
    }
  }
}

function getOrCreateRunState(runId: string): RunOrchestrationState {
  const existing = runState.get(runId)
  if (existing) {
    existing.updatedAt = Date.now()
    return existing
  }

  const created: RunOrchestrationState = {
    updatedAt: Date.now(),
    recentOutputPaths: [],
    recentFinalOutputPaths: [],
    recentSuccessfulDelegations: [],
    requiredIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
      audioVideoProcessing: false,
    },
    completedIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
      audioVideoProcessing: false,
    },
  }

  runState.set(runId, created)
  pruneOverflow()
  return created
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

function getCombinedTextFromMessages(messages: unknown[]): string {
  const chunks: string[] = []
  for (const message of messages) {
    extractTextFragmentsFromUnknown(message, chunks)
  }
  return chunks.join("\n")
}

function inferDelegationIntentsFromPrompt(prompt: string): DelegationIntent[] {
  const intents: DelegationIntent[] = []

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

function buildDelegationFingerprint(params: {
  primitiveId: string
  prompt: string
  outputPaths?: string[]
}): DelegationFingerprint | null {
  const normalizedPrompt = normalizeText(normalizePromptForMatching(params.prompt))
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const outputPaths = (params.outputPaths ?? []).map(normalizePath).filter(Boolean)
  const paths = Array.from(new Set([...promptPaths, ...outputPaths])).sort()
  const intents = Array.from(new Set(inferDelegationIntentsFromPrompt(normalizedPrompt))).sort()

  if (paths.length === 0 || intents.length === 0) {
    return null
  }

  return {
    primitiveId: params.primitiveId,
    intents,
    paths,
  }
}

function sameFingerprint(
  left: DelegationFingerprint,
  right: DelegationFingerprint
): boolean {
  return (
    left.primitiveId === right.primitiveId &&
    left.intents.length === right.intents.length &&
    left.intents.every((intent, index) => intent === right.intents[index]) &&
    left.paths.length === right.paths.length &&
    left.paths.every((path, index) => path === right.paths[index])
  )
}

function registerSuccessfulDelegation(params: {
  runId: string
  primitiveId: string
  prompt: string
  outputPaths: string[]
}) {
  const fingerprint = buildDelegationFingerprint(params)
  if (!fingerprint) {
    return
  }

  const state = getOrCreateRunState(params.runId)
  const withoutDuplicate = state.recentSuccessfulDelegations.filter(
    (existing) => !sameFingerprint(existing, fingerprint)
  )

  state.recentSuccessfulDelegations = [...withoutDuplicate, fingerprint].slice(
    -MAX_SUCCESSFUL_DELEGATIONS
  )
}

function findRepeatedSuccessfulDelegation(params: {
  runId: string
  primitiveId: string
  prompt: string
}): DelegationFingerprint | null {
  const state = runState.get(params.runId)
  if (!state || state.recentSuccessfulDelegations.length === 0) {
    return null
  }

  const fingerprint = buildDelegationFingerprint(params)
  if (!fingerprint) {
    return null
  }

  return (
    state.recentSuccessfulDelegations.find((existing) =>
      sameFingerprint(existing, fingerprint)
    ) ?? null
  )
}

function collectPathsFromObject(
  value: unknown,
  out: Set<string>,
  keyHint?: string
) {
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

function classifyAsFinalOutput(path: string): boolean {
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

export function touchRun(runId: string) {
  const now = Date.now()
  pruneExpiredRuns(now)
  getOrCreateRunState(runId)
}

export function registerIntentSignalsFromMessages(
  runId: string,
  messages: unknown[]
) {
  const state = getOrCreateRunState(runId)
  const text = getCombinedTextFromMessages(messages)
  if (!text) return

  state.requiredIntents.backgroundRemoval =
    state.requiredIntents.backgroundRemoval ||
    shouldRequireBackgroundRemoval(text)
  state.requiredIntents.photoEnhancement =
    state.requiredIntents.photoEnhancement ||
    shouldRequirePhotoEnhancement(text)
  state.requiredIntents.audioVideoProcessing =
    state.requiredIntents.audioVideoProcessing ||
    shouldRequireAudioVideoProcessing(text)
}

export function registerIntentSignalsFromPrompt(runId: string, prompt: string) {
  const state = getOrCreateRunState(runId)
  const text = normalizeText(normalizePromptForMatching(prompt))
  if (!text) return

  state.requiredIntents.backgroundRemoval =
    state.requiredIntents.backgroundRemoval ||
    shouldRequireBackgroundRemoval(text)
  state.requiredIntents.photoEnhancement =
    state.requiredIntents.photoEnhancement ||
    shouldRequirePhotoEnhancement(text)
  state.requiredIntents.audioVideoProcessing =
    state.requiredIntents.audioVideoProcessing ||
    shouldRequireAudioVideoProcessing(text)
}

export function validateDelegationOrder(params: {
  runId: string
  primitiveId: string
  prompt: string
}): { proceed: boolean; rejectionReason?: string } {
  const { runId, primitiveId, prompt } = params
  const state = getOrCreateRunState(runId)
  const normalizedPrompt = normalizeText(normalizePromptForMatching(prompt))
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const promptKinds = new Set(promptPaths.map(classifyPathKind))

  if (
    primitiveId !== "production-agent" &&
    shouldRequireBackgroundRemoval(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Background removal capability belongs to production-agent. Delegate this step to production-agent.",
    }
  }

  if (
    primitiveId !== "audio-video-agent" &&
    shouldRequireAudioVideoProcessing(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Audio/video processing capability belongs to audio-video-agent. Delegate silence removal, normalization, transcription, and highlight extraction to audio-video-agent.",
    }
  }

  if (
    primitiveId !== "photos-agent" &&
    shouldRequirePhotoEnhancement(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Photo enhancement capability belongs to photos-agent. Delegate enhancement steps to photos-agent.",
    }
  }

  if (
    primitiveId === "photos-agent" &&
    Array.from(promptKinds).some((kind) => kind === "audio" || kind === "video" || kind === "pdf")
  ) {
    return {
      proceed: false,
      rejectionReason:
        "photos-agent only handles image files. This prompt references non-image media and must be delegated to the appropriate specialist.",
    }
  }

  if (
    primitiveId === "photos-agent" &&
    state.requiredIntents.backgroundRemoval &&
    !state.completedIntents.backgroundRemoval &&
    shouldRequireBackgroundRemoval(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "This delegation still includes background removal, which must be executed by production-agent.",
    }
  }

  const repeatedDelegation = findRepeatedSuccessfulDelegation({
    runId,
    primitiveId,
    prompt,
  })

  if (repeatedDelegation) {
    return {
      proceed: false,
      rejectionReason:
        `This exact ${primitiveId} delegation was already completed for ` +
        `${repeatedDelegation.paths.join(", ")}. Do not repeat completed intents in the same run.`,
    }
  }

  return { proceed: true }
}

export function registerDelegationIntentProgress(params: {
  runId: string
  primitiveId: string
  prompt: string
  outputPaths: string[]
  resultText?: string
}) {
  const { runId, primitiveId, prompt, outputPaths, resultText } = params
  const state = getOrCreateRunState(runId)
  const combinedText = normalizeText(`${prompt}\n${resultText ?? ""}`)

  if (
    primitiveId === "production-agent" &&
    (shouldRequireBackgroundRemoval(combinedText) ||
      outputPaths.some((path) =>
        normalizePath(path).toLowerCase().startsWith("backgroundremoved/")
      ))
  ) {
    state.completedIntents.backgroundRemoval = true
  }

  if (
    primitiveId === "photos-agent" &&
    (shouldRequirePhotoEnhancement(combinedText) ||
      outputPaths.some((path) => {
        const normalized = normalizePath(path).toLowerCase()
        return (
          normalized.includes("__final") ||
          normalized.startsWith("contrast_adjustment/") ||
          normalized.startsWith("brightness_adjustment/") ||
          normalized.startsWith("saturation_adjustment/") ||
          normalized.startsWith("temperature_adjustment/") ||
          normalized.startsWith("sharpen/")
        )
      }))
  ) {
    state.completedIntents.photoEnhancement = true
  }

  if (
    primitiveId === "audio-video-agent" &&
    (shouldRequireAudioVideoProcessing(combinedText) ||
      outputPaths.some((path) => {
        const kind = classifyPathKind(path)
        return kind === "audio" || kind === "video" || kind === "text"
      }))
  ) {
    state.completedIntents.audioVideoProcessing = true
  }

  registerSuccessfulDelegation({
    runId,
    primitiveId,
    prompt,
    outputPaths,
  })
}

function getPendingRequiredIntents(runId: string): string[] {
  const state = runState.get(runId)
  if (!state) return []

  const pending: string[] = []
  if (
    state.requiredIntents.backgroundRemoval &&
    !state.completedIntents.backgroundRemoval
  ) {
    pending.push("background removal")
  }

  if (
    state.requiredIntents.photoEnhancement &&
    !state.completedIntents.photoEnhancement
  ) {
    pending.push("photo enhancement (color/contrast/sharpness)")
  }

  if (
    state.requiredIntents.audioVideoProcessing &&
    !state.completedIntents.audioVideoProcessing
  ) {
    pending.push("audio/video processing")
  }

  return pending
}

function getCompletedRequiredIntents(runId: string): string[] {
  const state = runState.get(runId)
  if (!state) return []

  const completed: string[] = []

  if (
    state.requiredIntents.backgroundRemoval &&
    state.completedIntents.backgroundRemoval
  ) {
    completed.push("background removal")
  }

  if (
    state.requiredIntents.photoEnhancement &&
    state.completedIntents.photoEnhancement
  ) {
    completed.push("photo enhancement")
  }

  if (
    state.requiredIntents.audioVideoProcessing &&
    state.completedIntents.audioVideoProcessing
  ) {
    completed.push("audio/video processing")
  }

  return completed
}

export function buildPendingIntentFeedback(runId: string): string | null {
  const pending = getPendingRequiredIntents(runId)
  if (pending.length === 0) {
    return null
  }

  const completed = getCompletedRequiredIntents(runId)
  const completedHint =
    completed.length > 0
      ? ` Completed intents for this run: ${completed.join(
          ", "
        )}. Do NOT repeat those completed intents.`
      : ""

  return `Task is not complete yet. Pending required intents: ${pending.join(", ")}.${completedHint} Continue delegating only the remaining pending intents before responding with a final completion message.`
}

export function registerDelegationOutputs(
  runId: string,
  outputPaths: string[]
) {
  const cleaned = outputPaths.map((p) => normalizePath(p)).filter(Boolean)
  if (!cleaned.length) {
    touchRun(runId)
    return
  }

  const now = Date.now()
  pruneExpiredRuns(now)

  const state = getOrCreateRunState(runId)
  state.updatedAt = now

  const merged = Array.from(new Set([...state.recentOutputPaths, ...cleaned]))
  state.recentOutputPaths = merged.slice(-MAX_PATHS_PER_RUN)

  const finalCandidates = cleaned.filter(classifyAsFinalOutput)
  if (finalCandidates.length > 0) {
    const mergedFinal = Array.from(
      new Set([...state.recentFinalOutputPaths, ...finalCandidates])
    )
    state.recentFinalOutputPaths = mergedFinal.slice(-MAX_PATHS_PER_RUN)
  }

  runState.set(runId, state)
  pruneOverflow()
}

export function buildSequentialInputHint(
  runId: string,
  prompt: string
): string | null {
  const state = runState.get(runId)
  if (!state || !state.recentOutputPaths.length) {
    return null
  }

  const normalizedPrompt = normalizePromptForMatching(prompt)
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const promptKinds = inferTargetKindsFromPrompt(normalizedPrompt)

  let recent = state.recentOutputPaths

  if (promptPaths.length > 0) {
    const related = recent.filter((outputPath) =>
      promptPaths.some(
        (promptPath) =>
          normalizePath(outputPath) === normalizePath(promptPath) ||
          pathsAreRelated(outputPath, promptPath)
      )
    )

    if (related.length > 0) {
      recent = related
    }
  }

  if (promptKinds.size > 0) {
    const sameKind = recent.filter((outputPath) =>
      promptKinds.has(classifyPathKind(outputPath))
    )

    if (sameKind.length > 0) {
      recent = sameKind
    }
  }

  recent = recent.slice(-4)
  if (recent.length === 0) {
    return null
  }

  return `Upstream generated file paths for this same run: ${recent.join(", ")}. If the user request is sequential (transform mode), prefer these generated paths as inputs for the next step instead of the original files.`
}

export function getRecentFinalOutputPaths(runId: string, max = 6): string[] {
  const state = runState.get(runId)
  if (!state || state.recentFinalOutputPaths.length === 0) {
    return []
  }

  return state.recentFinalOutputPaths.slice(-max)
}

export function extractWorkspacePathsFromDelegationResult(
  result: unknown,
  max = 4
): string[] {
  const found = new Set<string>()
  collectPathsFromObject(result, found)

  return Array.from(found).slice(0, max)
}

export { summarizeDelegationErrorMessage }

export const coordinatorOrchestrationInstructions = `
## Orchestration protocol (all domains)

You are a SUPERVISOR agent. For multi-step requests, build and execute an internal plan across specialists.

### Execution modes
- transform (default): apply multiple operations in sequence and return ONE final result per source file.
- variants: create multiple alternatives from the same original file ONLY when explicitly requested.

Use variants ONLY if the user clearly asks for versions ("versiones", "variantes", "opciones", "A/B", "3 propuestas").
Otherwise use transform mode.

### Plan and execution rules
1. Build a short internal plan before delegating.
2. Execute steps in dependency order.
3. Apply capability-accurate delegation: each operation must go to the specialist that supports it.
4. Use dynamic ordering based on dependencies and user constraints; do NOT enforce one global fixed order across all tasks.
5. When a step returns an output path, use that exact output path as input for the next dependent step.
6. Never restart the next step from the original file unless the user asked for variants.
7. If the request has independent branches (for example image + audio tasks), you may run branches independently, then provide one consolidated final response.
8. Prefer domain pipeline tools when available for sequential edits over the same file (for example photo-pipeline, audio-pipeline).

### Result shaping rules
- For transform mode, avoid creating separate final outputs for each intermediate operation.
- Surface only final deliverables in your final response.
- Intermediates may exist during processing, but they are not the requested result unless the user asks to keep them.
- Do not respond with completion while explicit user intents remain pending.

### Output location rules
- If user specifies destination folder, pass it exactly.
- If user does not specify destination folder, default to workspace root-level destination naming (do NOT force an "output/" folder).
- Never invent absolute paths.

### Event visibility rules
- For intermediate steps in a transform pipeline, prefer emitWorkspaceEvent=false when the tool supports it.
- Emit workspace events for final outputs with emitWorkspaceEvent=true so the user sees only requested final artifacts.
`
