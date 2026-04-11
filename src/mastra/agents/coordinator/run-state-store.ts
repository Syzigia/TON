import { classifyAsFinalOutput, normalizePath } from "./path-analysis"

export type DelegationFingerprint = {
  primitiveId: string
  intents: Array<
    | "brandManual"
    | "backgroundRemoval"
    | "photoEnhancement"
    | "audioVideoProcessing"
  >
  paths: string[]
}

export type RunOrchestrationState = {
  updatedAt: number
  recentOutputPaths: string[]
  recentFinalOutputPaths: string[]
  recentSuccessfulDelegations: DelegationFingerprint[]
  consecutiveStalledDelegations: number
}

const RUN_TTL_MS = 30 * 60_000
const MAX_RUNS = 200
const MAX_PATHS_PER_RUN = 12
const MAX_SUCCESSFUL_DELEGATIONS = 24

const runState = new Map<string, RunOrchestrationState>()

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

export function getOrCreateRunState(runId: string): RunOrchestrationState {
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
    consecutiveStalledDelegations: 0,
  }

  runState.set(runId, created)
  pruneOverflow()
  return created
}

export function getRunState(runId: string) {
  return runState.get(runId) ?? null
}

export function touchRun(runId: string) {
  const now = Date.now()
  pruneExpiredRuns(now)
  getOrCreateRunState(runId)
}

export function registerDelegationOutputs(
  runId: string,
  outputPaths: string[]
) {
  const cleaned = outputPaths.map((p) => normalizePath(p)).filter(Boolean)
  if (!cleaned.length) {
    touchRun(runId)
    return false
  }

  const now = Date.now()
  pruneExpiredRuns(now)

  const state = getOrCreateRunState(runId)
  state.updatedAt = now

  const previousOutputs = new Set(state.recentOutputPaths)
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

  return cleaned.some((path) => !previousOutputs.has(path))
}

export function getRecentFinalOutputPaths(runId: string, max = 6): string[] {
  const state = runState.get(runId)
  if (!state || state.recentFinalOutputPaths.length === 0) {
    return []
  }

  return state.recentFinalOutputPaths.slice(-max)
}

export function getRecentOutputPaths(runId: string, max = 12): string[] {
  const state = runState.get(runId)
  if (!state || state.recentOutputPaths.length === 0) {
    return []
  }

  return state.recentOutputPaths.slice(-max)
}

export function updateRecentSuccessfulDelegations(
  runId: string,
  fingerprint: DelegationFingerprint
) {
  const state = getOrCreateRunState(runId)
  const withoutDuplicate = state.recentSuccessfulDelegations.filter(
    (existing) =>
      !(
        existing.primitiveId === fingerprint.primitiveId &&
        existing.intents.length === fingerprint.intents.length &&
        existing.intents.every(
          (intent, index) => intent === fingerprint.intents[index]
        ) &&
        existing.paths.length === fingerprint.paths.length &&
        existing.paths.every((path, index) => path === fingerprint.paths[index])
      )
  )

  state.recentSuccessfulDelegations = [...withoutDuplicate, fingerprint].slice(
    -MAX_SUCCESSFUL_DELEGATIONS
  )
}

export function getRecentSuccessfulDelegations(runId: string) {
  return runState.get(runId)?.recentSuccessfulDelegations ?? []
}

export function setConsecutiveStalledDelegations(
  runId: string,
  stalled: boolean
) {
  const state = getOrCreateRunState(runId)
  state.consecutiveStalledDelegations = stalled
    ? state.consecutiveStalledDelegations + 1
    : 0
}

export function getConsecutiveStalledDelegations(runId: string) {
  return runState.get(runId)?.consecutiveStalledDelegations ?? 0
}
