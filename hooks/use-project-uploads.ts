"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { ProjectFileWithUrls } from "@/types/workspace"
import {
  getRootFolderFromPath,
  inferProjectFileKind,
  mergeProjectFiles,
  uploadFileWithProgress,
} from "@/hooks/project-workspace-utils"

type UseProjectUploadsParams = {
  projectId: string
  projectFiles: ProjectFileWithUrls[]
  selectedFilePaths: string[]
  selectedFolderKeys: string[]
  deletingFilesBlocked?: boolean
  onFilesMerged: (files: ProjectFileWithUrls[]) => void
  onFilesDeleted: () => void
  onSelectUploadedPath: (path: string) => void
  onSetActiveWorkspacePath: (path: string | null) => void
  onHighlightPaths: (paths: string[]) => void
  onUploadCompleted?: () => void
}

export function useProjectUploads({
  projectId,
  projectFiles,
  selectedFilePaths,
  selectedFolderKeys,
  deletingFilesBlocked = false,
  onFilesMerged,
  onFilesDeleted,
  onSelectUploadedPath,
  onSetActiveWorkspacePath,
  onHighlightPaths,
  onUploadCompleted,
}: UseProjectUploadsParams) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [deletingFiles, setDeletingFiles] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadedBytes, setUploadedBytes] = useState(0)
  const [totalUploadBytes, setTotalUploadBytes] = useState(0)
  const [completedUploads, setCompletedUploads] = useState(0)
  const [totalUploads, setTotalUploads] = useState(0)
  const progressFrameRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (progressFrameRef.current !== null) {
        window.cancelAnimationFrame(progressFrameRef.current)
        progressFrameRef.current = null
      }
    },
    []
  )

  const handleUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files
      if (!files?.length) return

      const selectedFiles = Array.from(files)
      const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0)

      setUploadProgress(0)
      setUploadedBytes(0)
      setTotalUploadBytes(totalBytes)
      setCompletedUploads(0)
      setTotalUploads(selectedFiles.length)
      setUploading(true)

      try {
        const presignRes = await fetch(`/api/projects/${projectId}/upload/presign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            files: selectedFiles.map((file) => ({
              name: file.name,
              type: file.type,
              size: file.size,
            })),
          }),
        })

        if (!presignRes.ok) {
          let details = ""
          try {
            const data = await presignRes.json()
            details = data?.details || data?.error || ""
          } catch {
            details = await presignRes.text()
          }

          alert(
            `Failed to prepare upload (HTTP ${presignRes.status}).${
              details ? `\n${details}` : ""
            }`
          )
          return
        }

        const presignResult = await presignRes.json()
        const uploads = presignResult.uploads as Array<{
          path: string
          contentType: string
          url: string
        }>
        const optimisticModifiedAt = new Date(
          Math.floor(Date.now() / 1000) * 1000
        ).toISOString()

        let uploadedCount = 0
        const errors: string[] = []
        const loadedPerFile = new Array(selectedFiles.length).fill(0)
        const uploadedRecords: ProjectFileWithUrls[] = []

        const commitGlobalProgress = () => {
          const totalLoaded = loadedPerFile.reduce((sum, value) => sum + value, 0)
          setUploadedBytes(totalLoaded)
          const progress =
            totalBytes > 0 ? Math.round((totalLoaded / totalBytes) * 100) : 0
          setUploadProgress(Math.min(100, progress))
        }

        const updateGlobalProgress = () => {
          if (progressFrameRef.current !== null) return
          progressFrameRef.current = window.requestAnimationFrame(() => {
            progressFrameRef.current = null
            commitGlobalProgress()
          })
        }

        await Promise.all(
          uploads.map(async (upload, index) => {
            const file = selectedFiles[index]
            if (!file) {
              errors.push(`Missing local file for ${upload.path}`)
              return
            }

            let putRes: Response

            try {
              const result = await uploadFileWithProgress({
                url: upload.url,
                file,
                contentType:
                  upload.contentType || file.type || "application/octet-stream",
                onProgress: (loaded, total) => {
                  const normalizedLoaded = Math.min(loaded, total || file.size)
                  loadedPerFile[index] = normalizedLoaded
                  updateGlobalProgress()
                },
              })

              putRes = new Response(result.responseText, {
                status: result.status,
              })
            } catch (error) {
              const message =
                error instanceof Error
                  ? error.message
                  : "Network/CORS error during direct upload"
              errors.push(`${file.name}: ${message}`)
              return
            }

            if (!putRes.ok) {
              let bodyPreview = ""
              try {
                bodyPreview = (await putRes.text()).slice(0, 280)
              } catch {
                bodyPreview = ""
              }

              const message = bodyPreview
                ? `${file.name}: upload failed (${putRes.status}) ${bodyPreview}`
                : `${file.name}: upload failed (${putRes.status})`
              errors.push(message)
              return
            }

            uploadedCount += 1
            setCompletedUploads((value) => value + 1)
            loadedPerFile[index] = file.size
            commitGlobalProgress()

            uploadedRecords.push({
              path: upload.path,
              name: upload.path.split("/").pop() || upload.path,
              size: file.size,
              mimeType:
                upload.contentType || file.type || "application/octet-stream",
              kind: inferProjectFileKind(
                upload.path,
                upload.contentType || file.type || "application/octet-stream"
              ),
              modifiedAt: optimisticModifiedAt,
              inlineUrl: null,
              downloadUrl: null,
              urlExpiresAt: null,
            })
          })
        )

        if (uploadedCount > 0) {
          const uploadedPaths = uploads
            .filter(
              (_, index) =>
                loadedPerFile[index] >= (selectedFiles[index]?.size ?? 0)
            )
            .map((upload) => upload.path)

          onFilesMerged(mergeProjectFiles(projectFiles, uploadedRecords))

          const latestPath = uploadedPaths[uploadedPaths.length - 1]
          if (latestPath) {
            onSelectUploadedPath(latestPath)
            const rootFolder = getRootFolderFromPath(latestPath)
            if (rootFolder) {
              onSetActiveWorkspacePath(rootFolder)
            }
          }

          onHighlightPaths(uploadedPaths)

          void fetch(`/api/projects/${projectId}/upload/complete`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ paths: uploadedPaths }),
          }).catch(() => undefined)
        }

        if (errors.length > 0) {
          alert(
            `Uploaded ${uploadedCount}/${selectedFiles.length} file(s). Errors:\n${errors
              .slice(0, 5)
              .join("\n")}`
          )
        }

        if (uploadedCount > 0) {
          onUploadCompleted?.()
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        alert(`Upload failed.\n${message}`)
      } finally {
        if (progressFrameRef.current !== null) {
          window.cancelAnimationFrame(progressFrameRef.current)
          progressFrameRef.current = null
        }
        setUploading(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ""
        }
      }
    },
    [
      onFilesMerged,
      onHighlightPaths,
      onSelectUploadedPath,
      onSetActiveWorkspacePath,
      onUploadCompleted,
      projectFiles,
      projectId,
    ]
  )

  const deleteSelectedFiles = useCallback(async () => {
    if (
      deletingFilesBlocked ||
      deletingFiles ||
      (!selectedFilePaths.length && !selectedFolderKeys.length)
    ) {
      return
    }

    const folderPaths = selectedFolderKeys.flatMap((folderKey) =>
      projectFiles
        .filter((file) => file.path.startsWith(`${folderKey}/`))
        .map((file) => file.path)
    )

    const targetPaths = Array.from(new Set([...selectedFilePaths, ...folderPaths]))
    if (!targetPaths.length) return

    setDeletingFiles(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/files`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: targetPaths }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        const message =
          typeof data?.error === "string" ? data.error : "Could not delete"
        alert(message)
        return
      }

      onFilesDeleted()
    } finally {
      setDeletingFiles(false)
    }
  }, [
    deletingFiles,
    deletingFilesBlocked,
    onFilesDeleted,
    projectFiles,
    projectId,
    selectedFilePaths,
    selectedFolderKeys,
  ])

  return {
    completedUploads,
    deleteSelectedFiles,
    deletingFiles,
    fileInputRef,
    handleUpload,
    totalUploadBytes,
    totalUploads,
    uploadProgress,
    uploadedBytes,
    uploading,
  }
}
