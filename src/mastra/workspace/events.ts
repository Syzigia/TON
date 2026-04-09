import { getProjectByS3Prefix, createWorkspaceEvent } from "@/src/mastra/db"
import { AsyncLocalStorage } from "node:async_hooks"

type EventPayload = {
  paths?: string[]
  folders?: string[]
  source?: string
  [key: string]: unknown
}

const INTERNAL_PATH_PREFIXES = ["_pipeline/"]
const workspaceEventSuppression = new AsyncLocalStorage<boolean>()

function shouldSuppressWorkspaceEvents(): boolean {
  return workspaceEventSuppression.getStore() === true
}

export async function runWithWorkspaceEventsSuppressed<T>(
  runner: () => Promise<T>
): Promise<T> {
  return workspaceEventSuppression.run(true, runner)
}

export function isInternalWorkspacePath(filePath: string): boolean {
  const normalized = filePath.replace(/^\.?\//, "").trim()
  if (!normalized) {
    return false
  }

  return (
    INTERNAL_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix)) ||
    normalized.startsWith(".studio/")
  )
}

export type WorkspaceEventType =
  | "files_added"
  | "files_moved"
  | "folder_created"
  | "files_updated"

export async function emitWorkspaceEventByPrefix(params: {
  s3Prefix: string
  eventType: WorkspaceEventType
  payload?: EventPayload
}) {
  if (!params.s3Prefix) {
    return null
  }

  const project = await getProjectByS3Prefix(params.s3Prefix)
  if (!project) {
    return null
  }

  return createWorkspaceEvent({
    projectId: project.id,
    eventType: params.eventType,
    payload: params.payload,
  })
}

// ─── Automatic write tracking ─────────────────────────────────────────────────
// Accumulates file writes per s3Prefix and emits a single batched event after a
// short debounce window, so rapid writes (e.g. batch processing 50 images)
// collapse into one SSE notification instead of 50.

const DEBOUNCE_MS = 400

type PendingBatch = {
  paths: Set<string>
  timer: ReturnType<typeof setTimeout> | null
}

const pendingWrites = new Map<string, PendingBatch>()
const pendingDeletes = new Map<string, PendingBatch>()

export function deriveFolders(paths: string[]): string[] {
  const folders = new Set<string>()
  for (const p of paths) {
    if (isInternalWorkspacePath(p)) {
      continue
    }
    const idx = p.indexOf("/")
    if (idx > 0) folders.add(p.slice(0, idx))
  }
  return [...folders]
}

function flushBatch(
  map: Map<string, PendingBatch>,
  s3Prefix: string,
  eventType: WorkspaceEventType,
  source: string
) {
  const batch = map.get(s3Prefix)
  if (!batch || batch.paths.size === 0) {
    map.delete(s3Prefix)
    return
  }

  const paths = [...batch.paths]
  batch.paths.clear()
  batch.timer = null
  map.delete(s3Prefix)

  emitWorkspaceEventByPrefix({
    s3Prefix,
    eventType,
    payload: { paths, folders: deriveFolders(paths), source },
  }).catch((err) => {
    console.warn("[workspace-events] Failed to emit event:", err)
  })
}

function scheduleFlush(
  map: Map<string, PendingBatch>,
  s3Prefix: string,
  eventType: WorkspaceEventType,
  source: string
) {
  const batch = map.get(s3Prefix)!
  if (batch.timer) clearTimeout(batch.timer)
  batch.timer = setTimeout(
    () => flushBatch(map, s3Prefix, eventType, source),
    DEBOUNCE_MS
  )
}

/**
 * Track a file write. Events are batched per s3Prefix and emitted after a
 * short debounce so rapid writes produce a single SSE notification.
 */
export function trackFileWrite(s3Prefix: string, filePath: string) {
  if (!s3Prefix || !filePath) return
  if (shouldSuppressWorkspaceEvents()) return
  if (isInternalWorkspacePath(filePath)) return

  let batch = pendingWrites.get(s3Prefix)
  if (!batch) {
    batch = { paths: new Set(), timer: null }
    pendingWrites.set(s3Prefix, batch)
  }
  batch.paths.add(filePath)
  scheduleFlush(pendingWrites, s3Prefix, "files_added", "auto-track")
}

/**
 * Track a file deletion. Same debounce behavior as writes.
 */
export function trackFileDelete(s3Prefix: string, filePath: string) {
  if (!s3Prefix || !filePath) return
  if (shouldSuppressWorkspaceEvents()) return
  if (isInternalWorkspacePath(filePath)) return

  let batch = pendingDeletes.get(s3Prefix)
  if (!batch) {
    batch = { paths: new Set(), timer: null }
    pendingDeletes.set(s3Prefix, batch)
  }
  batch.paths.add(filePath)
  scheduleFlush(pendingDeletes, s3Prefix, "files_updated", "auto-track")
}
