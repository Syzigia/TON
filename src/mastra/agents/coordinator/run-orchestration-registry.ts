type RunOrchestrationState = {
  updatedAt: number
  recentOutputPaths: string[]
  recentFinalOutputPaths: string[]
  requiredIntents: {
    backgroundRemoval: boolean
    photoEnhancement: boolean
  }
  completedIntents: {
    backgroundRemoval: boolean
    photoEnhancement: boolean
  }
}

const RUN_TTL_MS = 30 * 60_000
const MAX_RUNS = 200
const MAX_PATHS_PER_RUN = 12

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
  /color/i,
  /saturaci[oó]n/i,
  /temperatura/i,
  /nitidez/i,
  /sombras/i,
  /luces/i,
  /foto/i,
  /imagen\s+m[aá]s\s+n[ií]tida/i,
  /equilibrad/i,
]

function includesAnyPattern(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text))
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function extractTextFragmentsFromUnknown(value: unknown, out: string[]) {
  if (!value) {
    return
  }

  if (typeof value === "string") {
    const normalized = normalizeText(value)
    if (normalized) {
      out.push(normalized)
    }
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

function shouldRequireBackgroundRemoval(text: string): boolean {
  return includesAnyPattern(text, BACKGROUND_REMOVAL_PATTERNS)
}

function shouldRequirePhotoEnhancement(text: string): boolean {
  return includesAnyPattern(text, PHOTO_ENHANCE_PATTERNS)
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

export function touchRun(runId: string) {
  const now = Date.now()
  pruneExpiredRuns(now)

  const state = runState.get(runId)
  if (state) {
    state.updatedAt = now
    return
  }

  runState.set(runId, {
    updatedAt: now,
    recentOutputPaths: [],
    recentFinalOutputPaths: [],
    requiredIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
    },
    completedIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
    },
  })
  pruneOverflow()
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
    requiredIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
    },
    completedIntents: {
      backgroundRemoval: false,
      photoEnhancement: false,
    },
  }
  runState.set(runId, created)
  pruneOverflow()
  return created
}

export function registerIntentSignalsFromMessages(
  runId: string,
  messages: unknown[]
) {
  const state = getOrCreateRunState(runId)
  const text = getCombinedTextFromMessages(messages)
  if (!text) {
    return
  }

  state.requiredIntents.backgroundRemoval =
    state.requiredIntents.backgroundRemoval ||
    shouldRequireBackgroundRemoval(text)
  state.requiredIntents.photoEnhancement =
    state.requiredIntents.photoEnhancement ||
    shouldRequirePhotoEnhancement(text)
}

export function registerIntentSignalsFromPrompt(runId: string, prompt: string) {
  const state = getOrCreateRunState(runId)
  const text = normalizeText(prompt)
  if (!text) {
    return
  }

  state.requiredIntents.backgroundRemoval =
    state.requiredIntents.backgroundRemoval ||
    shouldRequireBackgroundRemoval(text)
  state.requiredIntents.photoEnhancement =
    state.requiredIntents.photoEnhancement ||
    shouldRequirePhotoEnhancement(text)
}

function promptMentionsBackgroundRemoval(prompt: string): boolean {
  return shouldRequireBackgroundRemoval(prompt)
}

function promptMentionsPhotoEnhancement(prompt: string): boolean {
  return shouldRequirePhotoEnhancement(prompt)
}

export function validateDelegationOrder(params: {
  runId: string
  primitiveId: string
  prompt: string
}): { proceed: boolean; rejectionReason?: string } {
  const { runId, primitiveId, prompt } = params
  const state = getOrCreateRunState(runId)

  const needsBackgroundFirst =
    state.requiredIntents.backgroundRemoval &&
    !state.completedIntents.backgroundRemoval

  if (needsBackgroundFirst && primitiveId === "photos-agent") {
    return {
      proceed: false,
      rejectionReason:
        "Background removal is still pending and must be delegated to production-agent first. Then continue photo enhancements using the generated output path.",
    }
  }

  if (
    primitiveId !== "production-agent" &&
    promptMentionsBackgroundRemoval(prompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Background removal capability belongs to production-agent. Delegate this step to production-agent first.",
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
  const combinedText = `${prompt}\n${resultText ?? ""}`

  if (
    primitiveId === "production-agent" &&
    (promptMentionsBackgroundRemoval(combinedText) ||
      outputPaths.some((path) =>
        path.toLowerCase().startsWith("backgroundremoved/")
      ))
  ) {
    state.completedIntents.backgroundRemoval = true
  }

  if (
    primitiveId === "photos-agent" &&
    (promptMentionsPhotoEnhancement(combinedText) ||
      outputPaths.some((path) => {
        const normalized = path.toLowerCase()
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
}

export function getPendingRequiredIntents(runId: string): string[] {
  const state = runState.get(runId)
  if (!state) {
    return []
  }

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

  return pending
}

export function buildPendingIntentFeedback(runId: string): string | null {
  const pending = getPendingRequiredIntents(runId)
  if (pending.length === 0) {
    return null
  }

  return `Task is not complete yet. Pending required intents: ${pending.join(", ")}. Continue delegating until all are completed before responding with a final completion message.`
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

export function registerDelegationOutputs(
  runId: string,
  outputPaths: string[]
) {
  const cleaned = outputPaths.map((p) => p.trim()).filter(Boolean)
  if (!cleaned.length) {
    touchRun(runId)
    return
  }

  const now = Date.now()
  pruneExpiredRuns(now)

  const base = getOrCreateRunState(runId)
  base.updatedAt = now

  const merged = Array.from(new Set([...base.recentOutputPaths, ...cleaned]))
  base.recentOutputPaths = merged.slice(-MAX_PATHS_PER_RUN)

  const finalCandidates = cleaned.filter(classifyAsFinalOutput)
  if (finalCandidates.length > 0) {
    const mergedFinal = Array.from(
      new Set([...base.recentFinalOutputPaths, ...finalCandidates])
    )
    base.recentFinalOutputPaths = mergedFinal.slice(-MAX_PATHS_PER_RUN)
  }

  base.updatedAt = now

  runState.set(runId, base)
  pruneOverflow()
}

export function buildSequentialInputHint(runId: string): string | null {
  const state = runState.get(runId)
  if (!state || !state.recentOutputPaths.length) {
    return null
  }

  const recent = state.recentOutputPaths.slice(-4)
  return `Upstream generated file paths for this same run: ${recent.join(", ")}. If the user request is sequential (transform mode), prefer these generated paths as inputs for the next step instead of the original files.`
}

export function getRecentFinalOutputPaths(runId: string, max = 6): string[] {
  const state = runState.get(runId)
  if (!state || state.recentFinalOutputPaths.length === 0) {
    return []
  }

  return state.recentFinalOutputPaths.slice(-max)
}
