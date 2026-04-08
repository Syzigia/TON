"use client"

import { useEffect, useRef } from "react"

import type { LoadProjectFilesOptions, WorkspaceRealtimeEvent } from "@/types/workspace"
import { MAX_INCREMENTAL_REFRESH_PATHS } from "@/hooks/project-workspace-utils"

type UseProjectRealtimeParams = {
  projectId: string
  onHighlightPaths: (paths: string[], eventType?: WorkspaceRealtimeEvent["eventType"]) => void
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

  useEffect(() => {
    if (!projectId) return

    const source = new EventSource(`/api/projects/${projectId}/events`)

    const onWorkspaceEvent = (event: MessageEvent) => {
      let parsed: WorkspaceRealtimeEvent | null = null
      try {
        parsed = JSON.parse(event.data) as WorkspaceRealtimeEvent
      } catch {
        parsed = null
      }

      if (!parsed) return

      const payload = parsed.payload ?? {}
      const eventPaths = Array.isArray(payload.paths)
        ? payload.paths.filter((path): path is string => typeof path === "string")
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

      refreshDebounceRef.current = setTimeout(() => {
        const refreshOptions: LoadProjectFilesOptions = {
          autoSelectNew: parsed?.eventType !== "files_updated",
          eventFolders,
          eventPaths,
          eventType: parsed?.eventType,
          background: true,
        }

        const shouldIncrementallyRefresh =
          eventPaths.length > 0 &&
          eventPaths.length <= MAX_INCREMENTAL_REFRESH_PATHS &&
          parsed?.eventType !== "files_updated"

        if (shouldIncrementallyRefresh) {
          void refreshProjectFilesIncrementally(refreshOptions)
          return
        }

        void loadProjectFiles(refreshOptions)
      }, 250)
    }

    source.addEventListener("workspace_event", onWorkspaceEvent)
    source.onerror = () => {
      // EventSource retries automatically.
    }

    return () => {
      source.removeEventListener("workspace_event", onWorkspaceEvent)
      source.close()
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current)
        refreshDebounceRef.current = null
      }
    }
  }, [
    loadProjectFiles,
    onHighlightPaths,
    projectId,
    refreshProjectFilesIncrementally,
  ])
}
