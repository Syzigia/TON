import path from "node:path"
import sharp from "sharp"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import type {
  ProjectFileKind,
  ProjectFileLookupRecord,
  ProjectFileRecord,
} from "@/types/workspace"
import {
  createS3Client,
  getS3Config,
} from "@/src/mastra/workspace/s3"

type ImageMetaCacheEntry = {
  width: number | null
  height: number | null
  blurDataUrl: string | null
  expiresAt: number
}

const imageMetaCache = new Map<string, ImageMetaCacheEntry>()
const MAX_IMAGE_META_CACHE_ENTRIES = 500

const IMAGE_EXTENSIONS = new Set([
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

function getCachedImageMeta(cacheKey: string) {
  const cached = imageMetaCache.get(cacheKey)
  if (!cached) return null

  if (cached.expiresAt <= Date.now()) {
    imageMetaCache.delete(cacheKey)
    return null
  }

  return cached
}

function setCachedImageMeta(cacheKey: string, value: ImageMetaCacheEntry) {
  imageMetaCache.set(cacheKey, value)

  if (imageMetaCache.size <= MAX_IMAGE_META_CACHE_ENTRIES) {
    return
  }

  const oldestKey = imageMetaCache.keys().next().value
  if (oldestKey) {
    imageMetaCache.delete(oldestKey)
  }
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

    setCachedImageMeta(params.cacheKey, value)
    return value
  } catch {
    return { width: null, height: null, blurDataUrl: null, expiresAt: 0 }
  }
}

export async function listProjectFilesSnapshot(
  filesystem: WorkspaceFilesystem,
  currentPath = ""
): Promise<ProjectFileRecord[]> {
  const entries = await filesystem.readdir(currentPath)
  const files: ProjectFileRecord[] = []

  for (const entry of entries) {
    const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name

    if (entry.type === "directory") {
      files.push(...(await listProjectFilesSnapshot(filesystem, entryPath)))
      continue
    }

    if (entry.type !== "file") {
      continue
    }

    const stat = await filesystem.stat(entryPath).catch(() => null)
    const mimeType = stat?.mimeType || inferProjectFileMimeType(entryPath)

    files.push({
      path: entryPath,
      name: entry.name,
      size: stat?.size ?? entry.size ?? 0,
      mimeType,
      kind: detectProjectFileKind(entryPath, mimeType),
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
    })
  }

  return files
}

export function sortProjectFiles(files: ProjectFileRecord[]): ProjectFileRecord[] {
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

  const files: ProjectFileLookupRecord[] = []
  const missing: string[] = []

  for (const relativePath of params.paths) {
    const exists = await params.filesystem.exists(relativePath)
    if (!exists) {
      missing.push(relativePath)
      continue
    }

    const stat = await params.filesystem.stat(relativePath).catch(() => null)
    const mimeType = stat?.mimeType || inferProjectFileMimeType(relativePath)
    const fileName = path.posix.basename(relativePath)

    const record: ProjectFileLookupRecord = {
      path: relativePath,
      name: fileName,
      size: stat?.size ?? 0,
      mimeType,
      kind: detectProjectFileKind(relativePath, mimeType),
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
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

    files.push(record)
  }

  return { files, missing }
}
