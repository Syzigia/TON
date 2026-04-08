"use client"

import { useCallback, useMemo, useState } from "react"

import type { ProjectFileWithUrls, WorkspaceCardItem } from "@/types/workspace"
import { prettifyFolderName } from "@/hooks/project-workspace-utils"

type UseWorkspaceSelectionParams = {
  projectFiles: ProjectFileWithUrls[]
  filesByPath: Map<string, ProjectFileWithUrls>
  onFirstFileSelected?: () => void
}

export function useWorkspaceSelection({
  projectFiles,
  filesByPath,
  onFirstFileSelected,
}: UseWorkspaceSelectionParams) {
  const [selectedFilePaths, setSelectedFilePaths] = useState<string[]>([])
  const [selectedFolderKeys, setSelectedFolderKeys] = useState<string[]>([])
  const [activeWorkspacePath, setActiveWorkspacePath] = useState<string | null>(
    null
  )

  const effectiveSelectedFilePaths = useMemo(() => {
    const paths = selectedFilePaths.filter((path) => filesByPath.has(path))

    if (!activeWorkspacePath) {
      return paths
    }

    return paths.filter((path) => path.startsWith(`${activeWorkspacePath}/`))
  }, [activeWorkspacePath, filesByPath, selectedFilePaths])

  const selectedPrimaryPath = useMemo(
    () =>
      effectiveSelectedFilePaths[effectiveSelectedFilePaths.length - 1] ?? null,
    [effectiveSelectedFilePaths]
  )

  const selectedFile = useMemo(
    () =>
      selectedPrimaryPath ? (filesByPath.get(selectedPrimaryPath) ?? null) : null,
    [filesByPath, selectedPrimaryPath]
  )

  const selectedFiles = useMemo(
    () =>
      effectiveSelectedFilePaths
        .map((path) => filesByPath.get(path))
        .filter((file): file is ProjectFileWithUrls => file != null),
    [effectiveSelectedFilePaths, filesByPath]
  )

  const visibleWorkspaceItems = useMemo<WorkspaceCardItem[]>(() => {
    const prefix = activeWorkspacePath ? `${activeWorkspacePath}/` : ""
    const folderCounts = new Map<string, number>()
    const directFiles: ProjectFileWithUrls[] = []

    for (const file of projectFiles) {
      if (prefix && !file.path.startsWith(prefix)) continue

      const relativePath = prefix ? file.path.slice(prefix.length) : file.path
      const slashIndex = relativePath.indexOf("/")

      if (slashIndex === -1) {
        directFiles.push(file)
        continue
      }

      const folderName = relativePath.slice(0, slashIndex)
      folderCounts.set(folderName, (folderCounts.get(folderName) ?? 0) + 1)
    }

    const folders: WorkspaceCardItem[] = Array.from(folderCounts.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([folderName, count]) => ({
        type: "folder",
        key: prefix ? `${prefix}${folderName}` : folderName,
        label: prettifyFolderName(folderName),
        count,
      }))

    const files: WorkspaceCardItem[] = directFiles.map((file) => ({
      type: "file",
      file,
    }))

    return [...folders, ...files]
  }, [activeWorkspacePath, projectFiles])

  const breadcrumbs = useMemo(() => {
    if (!activeWorkspacePath) return []

    const segments = activeWorkspacePath.split("/")
    return segments.map((segment, index) => ({
      label: prettifyFolderName(segment),
      path: segments.slice(0, index + 1).join("/"),
    }))
  }, [activeWorkspacePath])

  const visibleFolderKeys = useMemo(
    () =>
      new Set(
        visibleWorkspaceItems
          .filter(
            (item): item is Extract<WorkspaceCardItem, { type: "folder" }> =>
              item.type === "folder"
          )
          .map((item) => item.key)
      ),
    [visibleWorkspaceItems]
  )

  const effectiveSelectedFolderKeys = useMemo(() => {
    if (activeWorkspacePath) {
      return selectedFolderKeys.filter((key) =>
        key.startsWith(`${activeWorkspacePath}/`)
      )
    }

    return selectedFolderKeys.filter((key) => visibleFolderKeys.has(key))
  }, [activeWorkspacePath, selectedFolderKeys, visibleFolderKeys])

  const selectedWorkspaceCount =
    effectiveSelectedFilePaths.length + effectiveSelectedFolderKeys.length

  const selectedWorkspaceLabel = useMemo(() => {
    if (selectedWorkspaceCount === 0) return ""

    if (selectedWorkspaceCount === 1 && effectiveSelectedFilePaths.length === 1) {
      return selectedFile?.name ?? "1 file selected"
    }

    if (selectedWorkspaceCount === 1 && effectiveSelectedFolderKeys.length === 1) {
      const key = effectiveSelectedFolderKeys[0]
      const label = prettifyFolderName(key ?? "")
      return label ? `${label} (folder)` : "1 folder selected"
    }

    return `${selectedWorkspaceCount} items selected`
  }, [
    effectiveSelectedFilePaths.length,
    effectiveSelectedFolderKeys,
    selectedFile,
    selectedWorkspaceCount,
  ])

  const clearSelection = useCallback(() => {
    setSelectedFilePaths([])
    setSelectedFolderKeys([])
  }, [])

  const toggleFileSelection = useCallback(
    (filePath: string, event: React.MouseEvent<HTMLElement>) => {
      const isMulti = event.shiftKey || event.metaKey || event.ctrlKey
      if (isMulti) {
        event.preventDefault()
      }

      setSelectedFilePaths((prev) => {
        if (!isMulti) {
          return [filePath]
        }

        if (prev.includes(filePath)) {
          return prev.filter((path) => path !== filePath)
        }

        return [...prev, filePath]
      })

      onFirstFileSelected?.()
    },
    [onFirstFileSelected]
  )

  const clearSelectionIfWorkspaceBackground = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return
      clearSelection()
    },
    [clearSelection]
  )

  const toggleFolderSelection = useCallback(
    (folderKey: string, event: React.MouseEvent<HTMLElement>) => {
      event.stopPropagation()
      const isMulti = event.shiftKey || event.metaKey || event.ctrlKey

      if (!isMulti) {
        setSelectedFolderKeys([folderKey])
        setSelectedFilePaths([])
        return
      }

      setSelectedFolderKeys((prev) => {
        if (prev.includes(folderKey)) {
          return prev.filter((key) => key !== folderKey)
        }

        return [...prev, folderKey]
      })
    },
    []
  )

  const navigateUp = useCallback(() => {
    if (!activeWorkspacePath) return

    const lastSlash = activeWorkspacePath.lastIndexOf("/")
    if (lastSlash === -1) {
      setActiveWorkspacePath(null)
      return
    }

    setActiveWorkspacePath(activeWorkspacePath.slice(0, lastSlash))
  }, [activeWorkspacePath])

  const navigateToFolder = useCallback((folderKey: string) => {
    setActiveWorkspacePath(folderKey)
  }, [])

  const selectSingleFile = useCallback((path: string) => {
    setSelectedFilePaths([path])
  }, [])

  return {
    activeWorkspacePath,
    breadcrumbs,
    clearSelection,
    clearSelectionIfWorkspaceBackground,
    navigateToFolder,
    navigateUp,
    selectedFile,
    selectedFilePaths: effectiveSelectedFilePaths,
    selectedFiles,
    selectedFolderKeys: effectiveSelectedFolderKeys,
    selectedWorkspaceCount,
    selectedWorkspaceLabel,
    setActiveWorkspacePath,
    setSelectedFilePaths,
    setSelectedFolderKeys,
    selectSingleFile,
    toggleFileSelection,
    toggleFolderSelection,
    visibleWorkspaceItems,
  }
}
