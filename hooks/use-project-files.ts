"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import type {
  LoadProjectFilesOptions,
  ProjectFileLookupRecord,
  ProjectFileLookupResponse,
  ProjectFileWithUrls,
  ProjectFilesResponse,
} from "@/types/workspace"
import {
  applyLookupRecordsToFiles,
  URL_EXPIRY_GUARD_MS,
} from "@/hooks/project-workspace-utils"

type UseProjectFilesParams = {
  projectId: string
  initialFiles: ProjectFileWithUrls[]
}

export function useProjectFiles({
  projectId,
  initialFiles,
}: UseProjectFilesParams) {
  const [projectFiles, setProjectFiles] =
    useState<ProjectFileWithUrls[]>(initialFiles)
  const [filesLoading, setFilesLoading] = useState(false)
  const [previewPath, setPreviewPath] = useState<string | null>(null)
  const [videoFullscreenPath, setVideoFullscreenPath] = useState<string | null>(
    null
  )
  const [playingAudioPath, setPlayingAudioPath] = useState<string | null>(null)
  const [playingCardVideoPath, setPlayingCardVideoPath] = useState<
    string | null
  >(null)
  const [mediaDurations, setMediaDurations] = useState<Record<string, number>>(
    {}
  )
  const [imageMetadata, setImageMetadata] = useState<
    Record<string, { width: number; height: number }>
  >({})

  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({})
  const cardVideoRefs = useRef<Record<string, HTMLVideoElement | null>>({})
  const filesByPathRef = useRef<Map<string, ProjectFileWithUrls>>(new Map())
  const inFlightUrlPathsRef = useRef<Set<string>>(new Set())
  const inFlightImageMetaPathsRef = useRef<Set<string>>(new Set())
  const reconcileTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const filesByPath = useMemo(() => {
    const map = new Map<string, ProjectFileWithUrls>()
    for (const file of projectFiles) {
      map.set(file.path, file)
    }
    return map
  }, [projectFiles])

  useEffect(() => {
    filesByPathRef.current = filesByPath
  }, [filesByPath])

  const ensureFileUrls = useCallback(
    async (candidatePaths: string[]) => {
      const uniquePaths = Array.from(
        new Set(
          candidatePaths.map((candidate) => candidate.trim()).filter(Boolean)
        )
      )

      const now = Date.now()
      const pathsToFetch = uniquePaths.filter((candidate) => {
        const file = filesByPathRef.current.get(candidate)
        const stale = file
          ? !file.inlineUrl ||
            !file.downloadUrl ||
            !file.urlExpiresAt ||
            file.urlExpiresAt - URL_EXPIRY_GUARD_MS <= now
          : true

        if (!stale) return false
        if (inFlightUrlPathsRef.current.has(candidate)) return false

        return true
      })

      if (!pathsToFetch.length) return

      for (const candidate of pathsToFetch) {
        inFlightUrlPathsRef.current.add(candidate)
      }

      try {
        const res = await fetch(`/api/projects/${projectId}/files`, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths: pathsToFetch }),
        })

        if (!res.ok) return

        const data = (await res.json()) as ProjectFileLookupResponse
        const files = Array.isArray(data.files)
          ? data.files
          : Array.isArray((data as { urls?: ProjectFileLookupRecord[] }).urls)
            ? ((data as { urls?: ProjectFileLookupRecord[] }).urls ?? [])
            : []

        if (!files.length) return

        const baseTime = Date.now()
        setProjectFiles((prev) =>
          applyLookupRecordsToFiles(prev, files, baseTime)
        )
      } finally {
        for (const candidate of pathsToFetch) {
          inFlightUrlPathsRef.current.delete(candidate)
        }
      }
    },
    [projectId]
  )

  const ensureImageMetadata = useCallback(
    async (candidatePaths: string[]) => {
      const uniquePaths = Array.from(
        new Set(
          candidatePaths.map((candidate) => candidate.trim()).filter(Boolean)
        )
      )

      const pathsToFetch = uniquePaths.filter((candidate) => {
        const file = filesByPathRef.current.get(candidate)
        if (!file || file.kind !== "image") return false
        if (file.imageWidth && file.imageHeight) return false
        if (inFlightImageMetaPathsRef.current.has(candidate)) return false
        return true
      })

      if (!pathsToFetch.length) return

      for (const candidate of pathsToFetch) {
        inFlightImageMetaPathsRef.current.add(candidate)
      }

      try {
        const res = await fetch(`/api/projects/${projectId}/files/lookup`, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paths: pathsToFetch,
            includeImageMeta: true,
          }),
        })

        if (!res.ok) return

        const data = (await res.json()) as ProjectFileLookupResponse
        const files = Array.isArray(data.files) ? data.files : []
        if (!files.length) return

        const baseTime = Date.now()
        setProjectFiles((prev) =>
          applyLookupRecordsToFiles(prev, files, baseTime)
        )
        setImageMetadata((prev) => {
          let changed = false
          const next = { ...prev }

          for (const file of files) {
            if (
              file.kind !== "image" ||
              typeof file.imageWidth !== "number" ||
              typeof file.imageHeight !== "number"
            ) {
              continue
            }

            next[file.path] = {
              width: file.imageWidth,
              height: file.imageHeight,
            }
            changed = true
          }

          return changed ? next : prev
        })
      } finally {
        for (const candidate of pathsToFetch) {
          inFlightImageMetaPathsRef.current.delete(candidate)
        }
      }
    },
    [projectId]
  )

  const loadProjectFiles = useCallback(
    async (options?: LoadProjectFilesOptions) => {
      if (!options?.background) {
        setFilesLoading(true)
      }

      try {
        const res = await fetch(`/api/projects/${projectId}/files`, {
          cache: "no-store",
        })
        if (!res.ok) {
          setProjectFiles([])
          return
        }

        const data = (await res.json()) as ProjectFilesResponse
        const incomingFiles = Array.isArray(data.files) ? data.files : []

        setProjectFiles((prev) => {
          const previousMap = new Map(prev.map((file) => [file.path, file]))
          return incomingFiles.map((file) => {
            const previous = previousMap.get(file.path)

            return {
              ...file,
              imageWidth: previous?.imageWidth,
              imageHeight: previous?.imageHeight,
              imageBlurDataUrl: previous?.imageBlurDataUrl,
              inlineUrl: previous?.inlineUrl ?? null,
              downloadUrl: previous?.downloadUrl ?? null,
              urlExpiresAt: previous?.urlExpiresAt ?? null,
            }
          })
        })

        const incomingPathSet = new Set(incomingFiles.map((file) => file.path))
        setImageMetadata((prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(([filePath]) =>
              incomingPathSet.has(filePath)
            )
          )
        )
      } finally {
        if (!options?.background) {
          setFilesLoading(false)
        }
      }
    },
    [projectId]
  )

  const refreshProjectFilesIncrementally = useCallback(
    async (options: LoadProjectFilesOptions) => {
      const eventPaths = options.eventPaths ?? []
      if (!eventPaths.length) {
        await loadProjectFiles(options)
        return
      }

      const res = await fetch(`/api/projects/${projectId}/files/lookup`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: eventPaths }),
      })

      if (!res.ok) {
        await loadProjectFiles(options)
        return
      }

      const data = (await res.json()) as ProjectFileLookupResponse
      const incomingFiles = Array.isArray(data.files) ? data.files : []
      const missing = Array.isArray(data.missing) ? data.missing : []

      setProjectFiles((prev) => {
        const withoutMissing =
          missing.length > 0
            ? prev.filter((file) => !missing.includes(file.path))
            : prev

        return applyLookupRecordsToFiles(
          withoutMissing,
          incomingFiles,
          Date.now()
        )
      })

      if (
        options.eventType === "files_added" &&
        missing.length > 0 &&
        reconcileTimeoutRef.current === null
      ) {
        reconcileTimeoutRef.current = setTimeout(() => {
          reconcileTimeoutRef.current = null
          void loadProjectFiles({
            ...options,
            background: true,
          })
        }, 900)
      }
    },
    [loadProjectFiles, projectId]
  )

  useEffect(
    () => () => {
      if (reconcileTimeoutRef.current) {
        clearTimeout(reconcileTimeoutRef.current)
        reconcileTimeoutRef.current = null
      }
    },
    []
  )

  const openFilePreview = useCallback(
    async (file: ProjectFileWithUrls) => {
      if (file.kind === "image") {
        await ensureImageMetadata([file.path])
      } else {
        await ensureFileUrls([file.path])
      }

      setPreviewPath(file.path)
    },
    [ensureFileUrls, ensureImageMetadata]
  )

  const openVideoFullscreen = useCallback(
    async (file: ProjectFileWithUrls) => {
      await ensureFileUrls([file.path])
      setVideoFullscreenPath(file.path)
    },
    [ensureFileUrls]
  )

  const toggleAudioPlayback = useCallback(
    async (file: ProjectFileWithUrls) => {
      await ensureFileUrls([file.path])

      const target = audioRefs.current[file.path]
      if (!target) return

      if (playingAudioPath && playingAudioPath !== file.path) {
        audioRefs.current[playingAudioPath]?.pause()
      }

      if (target.paused || playingAudioPath !== file.path) {
        await target.play().catch(() => undefined)
        setPlayingAudioPath(file.path)
        return
      }

      target.pause()
      setPlayingAudioPath(null)
    },
    [ensureFileUrls, playingAudioPath]
  )

  const toggleCardVideoPlayback = useCallback(
    async (file: ProjectFileWithUrls) => {
      await ensureFileUrls([file.path])

      const target = cardVideoRefs.current[file.path]
      if (!target) return

      if (playingCardVideoPath && playingCardVideoPath !== file.path) {
        cardVideoRefs.current[playingCardVideoPath]?.pause()
      }

      if (target.paused || playingCardVideoPath !== file.path) {
        await target.play().catch(() => undefined)
        setPlayingCardVideoPath(file.path)
        return
      }

      target.pause()
      setPlayingCardVideoPath(null)
    },
    [ensureFileUrls, playingCardVideoPath]
  )

  const registerDuration = useCallback((path: string, duration: number) => {
    if (!Number.isFinite(duration) || duration <= 0) return

    setMediaDurations((prev) => {
      if (prev[path] === duration) return prev
      return { ...prev, [path]: duration }
    })
  }, [])

  const registerImageMetadata = useCallback(
    (path: string, width: number, height: number) => {
      if (!Number.isFinite(width) || !Number.isFinite(height)) return

      setImageMetadata((prev) => {
        const current = prev[path]
        if (current && current.width === width && current.height === height) {
          return prev
        }

        return {
          ...prev,
          [path]: { width, height },
        }
      })
    },
    []
  )

  const handleVideoPlayStateChange = useCallback(
    (path: string, playing: boolean) => {
      setPlayingCardVideoPath(
        playing ? path : (prev) => (prev === path ? null : prev)
      )
    },
    []
  )

  const handleAudioPlayStateChange = useCallback(
    (path: string, playing: boolean) => {
      setPlayingAudioPath(
        playing ? path : (prev) => (prev === path ? null : prev)
      )
    },
    []
  )

  const setCardVideoRef = useCallback(
    (path: string, element: HTMLVideoElement | null) => {
      if (element) {
        cardVideoRefs.current[path] = element
      } else {
        delete cardVideoRefs.current[path]
      }
    },
    []
  )

  const setAudioRef = useCallback(
    (path: string, element: HTMLAudioElement | null) => {
      if (element) {
        audioRefs.current[path] = element
      } else {
        delete audioRefs.current[path]
      }
    },
    []
  )

  const previewFile = useMemo(
    () => (previewPath ? (filesByPath.get(previewPath) ?? null) : null),
    [filesByPath, previewPath]
  )

  const fullscreenVideoFile = useMemo(
    () =>
      videoFullscreenPath
        ? (filesByPath.get(videoFullscreenPath) ?? null)
        : null,
    [filesByPath, videoFullscreenPath]
  )

  return {
    ensureFileUrls,
    ensureImageMetadata,
    filesByPath,
    filesLoading,
    fullscreenVideoFile,
    imageMetadata,
    loadProjectFiles,
    mediaDurations,
    openFilePreview,
    openVideoFullscreen,
    playingAudioPath,
    playingCardVideoPath,
    previewFile,
    previewPath,
    projectFiles,
    refreshProjectFilesIncrementally,
    registerDuration,
    registerImageMetadata,
    setAudioRef,
    setCardVideoRef,
    setImageMetadata,
    setPlayingAudioPath,
    setPlayingCardVideoPath,
    setPreviewPath,
    setProjectFiles,
    setVideoFullscreenPath,
    toggleAudioPlayback,
    toggleCardVideoPlayback,
    videoFullscreenPath,
    handleAudioPlayStateChange,
    handleVideoPlayStateChange,
  }
}
