"use client"

import { useEffect, useRef } from "react"

import type {
  LoadProjectFilesOptions,
  WorkspaceRealtimeEvent,
} from "@/types/workspace"
import { MAX_INCREMENTAL_REFRESH_PATHS } from "@/hooks/project-workspace-utils"

type UseProjectRealtimeParams = {
  projectId: string
  onHighlightPaths: (
    paths: string[],
    eventType?: WorkspaceRealtimeEvent["eventType"]
  ) => void
  loadProjectFiles: (options?: LoadProjectFilesOptions) => Promise<void>
  refreshProjectFilesIncrementally: (
    options: LoadProjectFilesOptions
  ) => Promise<void>
}

export function useProjectRealtime({
  projectId,
  onHighlightPaths,
  loadProjectFiles,
  refreshProjectFilesIncrementally,
}: UseProjectRealtimeParams) {
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestEventIdRef = useRef<number>(0)
  const pendingRefreshRef = useRef<{
    eventPaths: Set<string>
    eventFolders: Set<string>
    eventType: WorkspaceRealtimeEvent["eventType"] | null
  }>({
    eventPaths: new Set(),
    eventFolders: new Set(),
    eventType: null,
  })

  useEffect(() => {
    if (!projectId) return

    const eventsUrl = new URL(
      `/api/projects/${projectId}/events`,
      window.location.origin
    )
    if (latestEventIdRef.current > 0) {
      eventsUrl.searchParams.set("cursor", String(latestEventIdRef.current))
    }

    const source = new EventSource(eventsUrl.toString())
    const pendingRefresh = pendingRefreshRef.current

    const rememberCursor = (value: unknown) => {
      const eventId =
        typeof value === "number"
          ? value
          : typeof value === "string"
            ? Number(value)
            : 0

      if (Number.isFinite(eventId) && eventId > latestEventIdRef.current) {
        latestEventIdRef.current = eventId
      }
    }

    const onReady = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as { cursor?: unknown }
        rememberCursor(parsed.cursor)
      } catch {
        // Ignore malformed ready frames; the next workspace event updates it.
      }
    }

    const onWorkspaceEvent = (event: MessageEvent) => {
      let parsed: WorkspaceRealtimeEvent | null = null
      try {
        parsed = JSON.parse(event.data) as WorkspaceRealtimeEvent
      } catch {
        parsed = null
      }

      if (!parsed) return
      rememberCursor(parsed.id)

      const payload = parsed.payload ?? {}
      const eventPaths = Array.isArray(payload.paths)
        ? payload.paths.filter(
            (path): path is string => typeof path === "string"
          )
        : []
      const eventFolders = Array.isArray(payload.folders)
        ? payload.folders.filter(
            (folder): folder is string => typeof folder === "string"
          )
        : []

      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current)
      }

      if (parsed.eventType === "files_added" && eventPaths.length > 0) {
        onHighlightPaths(eventPaths, parsed.eventType)
      }

      for (const path of eventPaths) {
        pendingRefresh.eventPaths.add(path)
      }
      for (const folder of eventFolders) {
        pendingRefresh.eventFolders.add(folder)
      }

      if (parsed.eventType === "files_updated") {
        pendingRefresh.eventType = "files_updated"
      } else if (!pendingRefresh.eventType) {
        pendingRefresh.eventType = parsed.eventType
      }

      refreshDebounceRef.current = setTimeout(() => {
        const pendingPaths = Array.from(pendingRefresh.eventPaths)
        const pendingFolders = Array.from(pendingRefresh.eventFolders)
        const pendingEventType = pendingRefresh.eventType

        pendingRefresh.eventPaths.clear()
        pendingRefresh.eventFolders.clear()
        pendingRefresh.eventType = null

        const refreshOptions: LoadProjectFilesOptions = {
          autoSelectNew: pendingEventType !== "files_updated",
          eventFolders: pendingFolders,
          eventPaths: pendingPaths,
          eventType: pendingEventType ?? parsed?.eventType,
          background: true,
        }

        const shouldIncrementallyRefresh =
          pendingPaths.length > 0 &&
          pendingPaths.length <= MAX_INCREMENTAL_REFRESH_PATHS &&
          pendingEventType !== "files_updated"

        if (shouldIncrementallyRefresh) {
          void refreshProjectFilesIncrementally(refreshOptions)
          return
        }

        void loadProjectFiles(refreshOptions)
      }, 250)
    }

    source.addEventListener("ready", onReady)
    source.addEventListener("workspace_event", onWorkspaceEvent)
    source.onerror = () => {
      // EventSource retries automatically.
    }

    return () => {
      source.removeEventListener("ready", onReady)
      source.removeEventListener("workspace_event", onWorkspaceEvent)
      source.close()
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current)
        refreshDebounceRef.current = null
      }
      pendingRefresh.eventPaths.clear()
      pendingRefresh.eventFolders.clear()
      pendingRefresh.eventType = null
    }
  }, [
    loadProjectFiles,
    onHighlightPaths,
    projectId,
    refreshProjectFilesIncrementally,
  ])
}
