import path from "node:path"
import sharp from "sharp"
import pLimit from "p-limit"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import type {
  ProjectFileKind,
  ProjectFileLookupRecord,
  ProjectFileRecord,
} from "@/types/workspace"
import { getLatestWorkspaceEventId } from "@/src/server/db"
import {
  createProjectWorkspace,
  createS3Client,
  getS3Config,
} from "@/src/mastra/workspace/s3"
import { LruCache } from "./lru-cache"
import { scanWorkspaceFiles } from "./workspace-scan"

type ImageMetaCacheEntry = {
  width: number | null
  height: number | null
  blurDataUrl: string | null
  expiresAt: number
}

type ProjectFilesSnapshotCacheEntry = {
  eventId: number
  files: ProjectFileRecord[]
  expiresAt: number
}

const LOOKUP_CONCURRENCY = 8
const PROJECT_FILES_SNAPSHOT_CACHE_TTL_MS = 30_000
const imageMetaCache = new LruCache<string, ImageMetaCacheEntry>({
  maxEntries: 500,
})
const projectFilesSnapshotCache = new LruCache<
  string,
  ProjectFilesSnapshotCacheEntry
>({
  maxEntries: 200,
})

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

function toIsoString(value: string | number | Date | null | undefined) {
  return value ? new Date(value).toISOString() : null
}

function getCachedImageMeta(cacheKey: string) {
  const cached = imageMetaCache.get(cacheKey)
  if (!cached) {
    return null
  }

  if (cached.expiresAt <= Date.now()) {
    imageMetaCache.delete(cacheKey)
    return null
  }

  return cached
}

export function detectProjectFileKind(
  fileName: string,
  mimeType: string
): ProjectFileKind {
  const ext = path.posix.extname(fileName).toLowerCase()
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

export function inferProjectFileMimeType(fileName: string): string {
  const ext = path.posix.extname(fileName).toLowerCase()

  switch (ext) {
    case ".pdf":
      return "application/pdf"
    case ".png":
      return "image/png"
    case ".svg":
      return "image/svg+xml"
    case ".jpg":
    case ".jpeg":
      return "image/jpeg"
    case ".webp":
      return "image/webp"
    case ".gif":
      return "image/gif"
    case ".bmp":
      return "image/bmp"
    case ".avif":
      return "image/avif"
    case ".heic":
      return "image/heic"
    case ".mp4":
      return "video/mp4"
    case ".mov":
      return "video/quicktime"
    case ".webm":
      return "video/webm"
    case ".avi":
      return "video/x-msvideo"
    case ".mkv":
      return "video/x-matroska"
    case ".mp3":
      return "audio/mpeg"
    case ".wav":
      return "audio/wav"
    case ".m4a":
      return "audio/mp4"
    case ".aac":
      return "audio/aac"
    case ".ogg":
      return "audio/ogg"
    case ".flac":
      return "audio/flac"
    case ".txt":
      return "text/plain"
    default:
      return "application/octet-stream"
  }
}

export function sanitizeProjectRelativePath(input: string): string {
  const normalized = input.trim().replace(/\\/g, "/").replace(/^\/+/, "")
  if (!normalized || normalized.includes("\0")) {
    throw new Error("Invalid file path")
  }

  const segments = normalized.split("/")
  if (
    segments.some(
      (segment) => segment.length === 0 || segment === "." || segment === ".."
    )
  ) {
    throw new Error("Invalid file path")
  }

  return segments.join("/")
}

function escapeContentDisposition(value: string): string {
  return value.replace(/["\\]/g, "")
}

async function getImageMeta(params: {
  cacheKey: string
  objectKey: string
  mimeType: string
}) {
  const cached = getCachedImageMeta(params.cacheKey)
  if (cached) {
    return cached
  }

  const s3Client = createS3Client()
  const s3Config = getS3Config()

  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: s3Config.bucket,
        Key: params.objectKey,
      })
    )

    if (!response.Body) {
      return { width: null, height: null, blurDataUrl: null, expiresAt: 0 }
    }

    const bytes = await response.Body.transformToByteArray()
    const metadata = await sharp(bytes, { failOn: "none" }).metadata()
    const blurBuffer = await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize({ width: 24, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 40 })
      .toBuffer()

    const value = {
      width: metadata.width ?? null,
      height: metadata.height ?? null,
      blurDataUrl:
        blurBuffer.length > 0
          ? `data:${params.mimeType};base64,${blurBuffer.toString("base64")}`
          : null,
      expiresAt: Date.now() + 60 * 60_000,
    }

    imageMetaCache.set(params.cacheKey, value)
    return value
  } catch {
    return { width: null, height: null, blurDataUrl: null, expiresAt: 0 }
  }
}

export async function listProjectFilesSnapshot(
  filesystem: WorkspaceFilesystem
): Promise<ProjectFileRecord[]> {
  const files = await scanWorkspaceFiles(filesystem)

  return files.map((file) => {
    const mimeType = file.stat?.mimeType || inferProjectFileMimeType(file.path)

    return {
      path: file.path,
      name: file.name,
      size: file.size,
      mimeType,
      kind: detectProjectFileKind(file.path, mimeType),
      modifiedAt: toIsoString(file.stat?.modifiedAt),
    }
  })
}

export async function listCachedProjectFilesSnapshot(project: {
  id: string
  s3Prefix: string
}): Promise<ProjectFileRecord[]> {
  const latestEventId = await getLatestWorkspaceEventId(project.id)
  const cached = projectFilesSnapshotCache.get(project.id)

  if (
    cached &&
    cached.eventId === latestEventId &&
    cached.expiresAt > Date.now()
  ) {
    return cached.files
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const files = await listProjectFilesSnapshot(filesystem)
  projectFilesSnapshotCache.set(project.id, {
    eventId: latestEventId,
    files,
    expiresAt: Date.now() + PROJECT_FILES_SNAPSHOT_CACHE_TTL_MS,
  })

  return files
}

export function sortProjectFiles(
  files: ProjectFileRecord[]
): ProjectFileRecord[] {
  const order: Record<ProjectFileKind, number> = {
    video: 0,
    image: 1,
    pdf: 2,
    audio: 3,
    text: 4,
    other: 5,
  }

  return [...files].sort((left, right) => {
    const orderDiff = order[left.kind] - order[right.kind]
    if (orderDiff !== 0) return orderDiff

    const leftTime = left.modifiedAt ? new Date(left.modifiedAt).getTime() : 0
    const rightTime = right.modifiedAt
      ? new Date(right.modifiedAt).getTime()
      : 0
    if (leftTime !== rightTime) return rightTime - leftTime

    return left.name.localeCompare(right.name)
  })
}

export async function lookupProjectFiles(params: {
  filesystem: WorkspaceFilesystem
  s3Prefix: string
  paths: string[]
  includeUrls?: boolean
  includeImageMeta?: boolean
}): Promise<{ files: ProjectFileLookupRecord[]; missing: string[] }> {
  const s3Client = params.includeUrls ? createS3Client() : null
  const s3Config = params.includeUrls ? getS3Config() : null
  const limit = pLimit(LOOKUP_CONCURRENCY)

  const results = await Promise.all(
    params.paths.map((relativePath) =>
      limit(async () => {
        const exists = await params.filesystem.exists(relativePath)
        if (!exists) {
          return { missing: relativePath } as const
        }

        const stat = await params.filesystem
          .stat(relativePath)
          .catch(() => null)
        const mimeType =
          stat?.mimeType || inferProjectFileMimeType(relativePath)
        const fileName = path.posix.basename(relativePath)

        const record: ProjectFileLookupRecord = {
          path: relativePath,
          name: fileName,
          size: stat?.size ?? 0,
          mimeType,
          kind: detectProjectFileKind(relativePath, mimeType),
          modifiedAt: toIsoString(stat?.modifiedAt),
        }

        if (params.includeImageMeta && record.kind === "image") {
          const objectKey = `${params.s3Prefix}/${relativePath}`
          const imageMeta = await getImageMeta({
            cacheKey: `${objectKey}::${stat?.modifiedAt ?? ""}::${stat?.size ?? 0}`,
            objectKey,
            mimeType,
          })
          record.imageWidth = imageMeta.width
          record.imageHeight = imageMeta.height
          record.imageBlurDataUrl = imageMeta.blurDataUrl
        }

        if (params.includeUrls && s3Client && s3Config) {
          const key = `${params.s3Prefix}/${relativePath}`
          const safeFileName = escapeContentDisposition(fileName)

          const inlineCommand = new GetObjectCommand({
            Bucket: s3Config.bucket,
            Key: key,
            ResponseContentType: mimeType,
            ResponseContentDisposition: `inline; filename="${safeFileName}"`,
          })

          const downloadCommand = new GetObjectCommand({
            Bucket: s3Config.bucket,
            Key: key,
            ResponseContentType: mimeType,
            ResponseContentDisposition: `attachment; filename="${safeFileName}"`,
          })

          const [inlineUrl, downloadUrl] = await Promise.all([
            getSignedUrl(s3Client, inlineCommand, { expiresIn: 900 }),
            getSignedUrl(s3Client, downloadCommand, { expiresIn: 900 }),
          ])

          record.inlineUrl = inlineUrl
          record.downloadUrl = downloadUrl
          record.expiresInSeconds = 900
        }

        return { record } as const
      })
    )
  )

  const files: ProjectFileLookupRecord[] = []
  const missing: string[] = []

  for (const result of results) {
    if ("missing" in result) {
      if (result.missing) {
        missing.push(result.missing)
      }
      continue
    }

    files.push(result.record)
  }

  return { files, missing }
}
