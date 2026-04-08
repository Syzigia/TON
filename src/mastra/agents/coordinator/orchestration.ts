const WORKSPACE_PATH_REGEX =
  /(?:[a-zA-Z0-9 _.-]+\/)*[a-zA-Z0-9 _.-]+\.[a-zA-Z0-9]{2,8}/g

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
  /saturaci[oó]n/i,
  /temperatura/i,
  /nitidez/i,
  /sombras/i,
  /luces/i,
  /imagen\s+m[aá]s\s+n[ií]tida/i,
  /equilibrad/i,
]

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function normalizePath(path: string): string {
  return path
    .replace(/^\.?\//, "")
    .replace(/^\/+/, "")
    .trim()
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

function collectPathsFromObject(value: unknown, out: Set<string>) {
  if (!value) return

  if (typeof value === "string") {
    const candidate = normalizePath(value)
    if (WORKSPACE_PATH_REGEX.test(candidate)) {
      out.add(candidate)
    }
    WORKSPACE_PATH_REGEX.lastIndex = 0
    return
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectPathsFromObject(item, out)
    }
    return
  }

  if (typeof value !== "object") {
    return
  }

  const record = value as Record<string, unknown>
  for (const [key, child] of Object.entries(record)) {
    const lowered = key.toLowerCase()
    if (
      lowered === "output" ||
      lowered === "outputpath" ||
      lowered === "path" ||
      lowered === "file"
    ) {
      collectPathsFromObject(child, out)
      continue
    }

    collectPathsFromObject(child, out)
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
}

export function registerIntentSignalsFromPrompt(runId: string, prompt: string) {
  const state = getOrCreateRunState(runId)
  const text = normalizeText(prompt)
  if (!text) return

  state.requiredIntents.backgroundRemoval =
    state.requiredIntents.backgroundRemoval ||
    shouldRequireBackgroundRemoval(text)
  state.requiredIntents.photoEnhancement =
    state.requiredIntents.photoEnhancement ||
    shouldRequirePhotoEnhancement(text)
}

export function validateDelegationOrder(params: {
  runId: string
  primitiveId: string
  prompt: string
}): { proceed: boolean; rejectionReason?: string } {
  const { runId, primitiveId, prompt } = params
  const state = getOrCreateRunState(runId)
  const normalizedPrompt = normalizeText(prompt)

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

  return pending
}

export function buildPendingIntentFeedback(runId: string): string | null {
  const pending = getPendingRequiredIntents(runId)
  if (pending.length === 0) {
    return null
  }

  return `Task is not complete yet. Pending required intents: ${pending.join(", ")}. Continue delegating until all are completed before responding with a final completion message.`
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

export function extractWorkspacePathsFromDelegationResult(
  result: unknown,
  max = 4
): string[] {
  const found = new Set<string>()
  collectPathsFromObject(result, found)

  if (found.size === 0) {
    const serialized = JSON.stringify(result ?? "")
    const matches = serialized.match(WORKSPACE_PATH_REGEX) ?? []
    for (const match of matches) {
      const normalized = normalizePath(match)
      if (normalized) {
        found.add(normalized)
      }
    }
  }

  return Array.from(found).slice(0, max)
}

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
