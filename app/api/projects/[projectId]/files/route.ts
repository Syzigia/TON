import path from "node:path"
import sharp from "sharp"
import { NextResponse } from "next/server"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import { getUserId } from "@/lib/auth"
import { createWorkspaceEvent, getProject } from "@/src/mastra/db"
import {
  createProjectWorkspace,
  createS3Client,
  getS3Config,
} from "@/src/mastra/workspace/s3"

type Params = { params: Promise<{ projectId: string }> }

type ProjectFileKind = "pdf" | "image" | "video" | "audio" | "text" | "other"

type ProjectFileItem = {
  path: string
  name: string
  size: number
  mimeType: string
  kind: ProjectFileKind
  modifiedAt: string | null
  imageWidth?: number | null
  imageHeight?: number | null
  imageBlurDataUrl?: string | null
}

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

function detectFileKind(fileName: string, mimeType: string): ProjectFileKind {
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

function inferMimeType(fileName: string): string {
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
    default:
      return "application/octet-stream"
  }
}

function sanitizeRelativePath(input: string): string {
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

async function getImageMeta(
  cacheKey: string,
  objectKey: string,
  mimeType: string,
  s3Client: ReturnType<typeof createS3Client>,
  bucket: string
) {
  const cached = getCachedImageMeta(cacheKey)
  if (cached) return cached

  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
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
          ? `data:${mimeType};base64,${blurBuffer.toString("base64")}`
          : null,
      expiresAt: Date.now() + 60 * 60_000,
    }

    setCachedImageMeta(cacheKey, value)
    return value
  } catch {
    return { width: null, height: null, blurDataUrl: null, expiresAt: 0 }
  }
}

async function listFilesRecursive(
  filesystem: WorkspaceFilesystem,
  s3Client: ReturnType<typeof createS3Client>,
  bucket: string,
  s3Prefix: string,
  currentPath = ""
): Promise<ProjectFileItem[]> {
  const entries = await filesystem.readdir(currentPath)
  const files: ProjectFileItem[] = []

  for (const entry of entries) {
    const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name

    if (entry.type === "directory") {
      const nested = await listFilesRecursive(
        filesystem,
        s3Client,
        bucket,
        s3Prefix,
        entryPath
      )
      files.push(...nested)
      continue
    }

    if (entry.type !== "file") {
      continue
    }

    const stat = await filesystem.stat(entryPath).catch(() => null)
    const mimeType = stat?.mimeType || inferMimeType(entryPath)

    const item: ProjectFileItem = {
      path: entryPath,
      name: entry.name,
      size: stat?.size ?? entry.size ?? 0,
      mimeType,
      kind: detectFileKind(entryPath, mimeType),
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
    }

    if (item.kind === "image") {
      const objectKey = `${s3Prefix}/${entryPath}`
      const imageMeta = await getImageMeta(
        `${objectKey}::${stat?.modifiedAt ?? ""}::${stat?.size ?? 0}`,
        objectKey,
        mimeType,
        s3Client,
        bucket
      )
      item.imageWidth = imageMeta.width
      item.imageHeight = imageMeta.height
      item.imageBlurDataUrl = imageMeta.blurDataUrl
    }

    files.push(item)
  }

  return files
}

function sortFiles(files: ProjectFileItem[]): ProjectFileItem[] {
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

export async function GET(_req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId } = await params
  const project = await getProject(projectId)

  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const s3Client = createS3Client()
  const s3Config = getS3Config()
  const files = sortFiles(
    await listFilesRecursive(
      filesystem,
      s3Client,
      s3Config.bucket,
      project.s3Prefix
    )
  )

  return NextResponse.json({
    projectId,
    count: files.length,
    files,
  })
}

export async function POST(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId } = await params
  const project = await getProject(projectId)

  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { paths?: string[] }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const paths = Array.isArray(body.paths) ? body.paths : []
  if (!paths.length) {
    return NextResponse.json(
      { error: "No file paths provided" },
      { status: 400 }
    )
  }

  if (paths.length > 250) {
    return NextResponse.json(
      { error: "Too many file paths. Max 250 per request." },
      { status: 400 }
    )
  }

  let sanitizedPaths: string[]
  try {
    sanitizedPaths = Array.from(new Set(paths.map(sanitizeRelativePath)))
  } catch {
    return NextResponse.json(
      { error: "Invalid file path provided" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const s3Client = createS3Client()
  const s3Config = getS3Config()

  const missing: string[] = []
  const urls: Array<{
    path: string
    inlineUrl: string
    downloadUrl: string
    expiresInSeconds: number
    mimeType: string
  }> = []

  for (const relativePath of sanitizedPaths) {
    const exists = await filesystem.exists(relativePath)
    if (!exists) {
      missing.push(relativePath)
      continue
    }

    const fileName = path.posix.basename(relativePath)
    const safeFileName = escapeContentDisposition(fileName)
    const mimeType = inferMimeType(relativePath)
    const key = `${project.s3Prefix}/${relativePath}`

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

    urls.push({
      path: relativePath,
      inlineUrl,
      downloadUrl,
      expiresInSeconds: 900,
      mimeType,
    })
  }

  return NextResponse.json({
    projectId,
    count: urls.length,
    urls,
    missing,
  })
}

export async function DELETE(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId } = await params
  const project = await getProject(projectId)

  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { paths?: string[] }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const paths = Array.isArray(body.paths) ? body.paths : []
  if (!paths.length) {
    return NextResponse.json(
      { error: "No file paths provided" },
      { status: 400 }
    )
  }

  if (paths.length > 250) {
    return NextResponse.json(
      { error: "Too many file paths. Max 250 per request." },
      { status: 400 }
    )
  }

  let sanitizedPaths: string[]
  try {
    sanitizedPaths = Array.from(new Set(paths.map(sanitizeRelativePath)))
  } catch {
    return NextResponse.json(
      { error: "Invalid file path provided" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const deleted: string[] = []
  const missing: string[] = []
  const failed: Array<{ path: string; error: string }> = []

  for (const relativePath of sanitizedPaths) {
    try {
      const exists = await filesystem.exists(relativePath)
      if (!exists) {
        missing.push(relativePath)
        continue
      }

      await filesystem.deleteFile(relativePath)
      deleted.push(relativePath)
    } catch (error) {
      failed.push({
        path: relativePath,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (deleted.length > 0) {
    const folderSet = new Set<string>()
    for (const relativePath of deleted) {
      const root = relativePath.split("/")[0]
      if (root) folderSet.add(root)
    }

    await createWorkspaceEvent({
      projectId,
      eventType: "files_updated",
      payload: {
        source: "delete-files",
        paths: deleted,
        folders: Array.from(folderSet),
      },
    })
  }

  return NextResponse.json({
    projectId,
    count: deleted.length,
    deleted,
    missing,
    failed,
  })
}
