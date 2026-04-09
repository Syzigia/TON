"use client"

import type {
  ProjectFileKind,
  ProjectFileLookupRecord,
  ProjectFileWithUrls,
  WorkspaceCardItem,
} from "@/types/workspace"

export const URL_EXPIRY_GUARD_MS = 25_000
export const MAX_INCREMENTAL_REFRESH_PATHS = 50

const IMAGE_EXTENSIONS = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".avif",
  ".heic",
])

const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".avi",
  ".mkv",
  ".flv",
  ".wmv",
])

const AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
  ".flac",
  ".opus",
  ".aiff",
  ".wma",
])

export function makeTitleFromMessage(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim()
  const maxLength = 64

  if (!normalized) return "Chat"

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 3)}...`
    : normalized
}

export function inferProjectFileKind(
  fileName: string,
  mimeType: string
): ProjectFileKind {
  const extIndex = fileName.lastIndexOf(".")
  const ext = extIndex >= 0 ? fileName.slice(extIndex).toLowerCase() : ""
  const mime = mimeType.toLowerCase()

  if (ext === ".pdf" || mime === "application/pdf") {
    return "pdf"
  }
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith("image/")) {
    return "image"
  }
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith("video/")) {
    return "video"
  }
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith("audio/")) {
    return "audio"
  }
  if (ext === ".txt" || mime === "text/plain") {
    return "text"
  }

  return "other"
}

export function estimateItemHeight(
  item: WorkspaceCardItem,
  columnWidth: number,
  imageMeta: Record<string, { width: number; height: number }>
): number {
  if (item.type === "folder") return 180

  const file = item.file
  switch (file.kind) {
    case "image": {
      const meta = imageMeta[file.path]
      if (meta && meta.width > 0) {
        const minWidthRatio = 3 / 4
        const naturalRatio = meta.width / meta.height
        const clampedRatio = Math.max(naturalRatio, minWidthRatio)
        return Math.min((1 / clampedRatio) * columnWidth, 420)
      }
      return Math.min(columnWidth, 420)
    }
    case "video":
      return columnWidth * 0.5625 + 56
    case "audio":
      return 96
    case "pdf":
      return Math.min(columnWidth * 1.2, 360)
    case "text":
      return 336
    default:
      return 120
  }
}

export function distributeToColumns<T>(
  items: T[],
  columnCount: number,
  getHeight: (item: T) => number
): T[][] {
  if (columnCount <= 0) return []
  if (columnCount === 1) return [items]

  const columns: T[][] = Array.from({ length: columnCount }, () => [])
  const heights = new Array(columnCount).fill(0)

  for (const item of items) {
    let minIdx = 0
    for (let index = 1; index < columnCount; index += 1) {
      if (heights[index] < heights[minIdx]) {
        minIdx = index
      }
    }

    columns[minIdx].push(item)
    heights[minIdx] += getHeight(item)
  }

  return columns
}

export function prettifyFolderName(folder: string): string {
  return folder.replace(/[_-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
}

export function getRootFolderFromPath(path: string): string | null {
  const normalized = path.trim().replace(/\\/g, "/")
  const segments = normalized.split("/")

  if (segments.length > 1 && segments[0]) {
    return segments[0]
  }

  return null
}

export function mergeProjectFiles(
  current: ProjectFileWithUrls[],
  incoming: ProjectFileWithUrls[]
) {
  const map = new Map(current.map((file) => [file.path, file]))

  for (const next of incoming) {
    const previous = map.get(next.path)
    map.set(next.path, previous ? { ...previous, ...next } : next)
  }

  return Array.from(map.values()).sort((left, right) => {
    const order: Record<ProjectFileKind, number> = {
      video: 0,
      image: 1,
      pdf: 2,
      audio: 3,
      text: 4,
      other: 5,
    }

    const orderDiff = order[left.kind] - order[right.kind]
    if (orderDiff !== 0) return orderDiff

    const leftTime = left.modifiedAt ? new Date(left.modifiedAt).getTime() : 0
    const rightTime = right.modifiedAt ? new Date(right.modifiedAt).getTime() : 0
    if (leftTime !== rightTime) return rightTime - leftTime

    return left.name.localeCompare(right.name)
  })
}

export function applyLookupRecordsToFiles(
  current: ProjectFileWithUrls[],
  incoming: ProjectFileLookupRecord[],
  baseTime: number
) {
  const currentMap = new Map(current.map((file) => [file.path, file]))

  const normalizedIncoming: ProjectFileWithUrls[] = incoming.map((record) => {
    const previous = currentMap.get(record.path)
    return {
      ...previous,
      ...record,
      inlineUrl: record.inlineUrl ?? previous?.inlineUrl ?? null,
      downloadUrl: record.downloadUrl ?? previous?.downloadUrl ?? null,
      urlExpiresAt:
        typeof record.expiresInSeconds === "number"
          ? baseTime + record.expiresInSeconds * 1000
          : previous?.urlExpiresAt ?? null,
    }
  })

  return mergeProjectFiles(current, normalizedIncoming)
}

export function uploadFileWithProgress({
  url,
  file,
  contentType,
  onProgress,
}: {
  url: string
  file: File
  contentType: string
  onProgress: (loaded: number, total: number) => void
}): Promise<{ ok: boolean; status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    xhr.setRequestHeader(
      "Content-Type",
      contentType || file.type || "application/octet-stream"
    )

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded, event.total)
        return
      }

      onProgress(event.loaded, file.size)
    }

    xhr.onerror = () => {
      reject(new Error("Network/CORS error during direct upload"))
    }

    xhr.onabort = () => {
      reject(new Error("Upload aborted"))
    }

    xhr.onload = () => {
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        responseText: xhr.responseText || "",
      })
    }

    xhr.send(file)
  })
}
