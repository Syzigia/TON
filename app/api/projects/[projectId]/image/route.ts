import path from "node:path"
import sharp from "sharp"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import { createS3Client, getS3Config } from "@/src/mastra/workspace/s3"

type Params = { params: Promise<{ projectId: string }> }

export const runtime = "nodejs"

type CachedImageResponse = {
  body: ArrayBuffer
  contentType: string
  contentDisposition: string
  expiresAt: number
}

const transformedImageCache = new Map<string, CachedImageResponse>()
const MAX_TRANSFORMED_IMAGE_CACHE_ENTRIES = 200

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

function inferMimeType(fileName: string): string {
  const ext = path.posix.extname(fileName).toLowerCase()

  switch (ext) {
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
    case ".tif":
    case ".tiff":
      return "image/tiff"
    default:
      return "application/octet-stream"
  }
}

function escapeContentDisposition(value: string): string {
  return value.replace(/["\\]/g, "")
}

function clampNumber(
  value: string | null,
  fallback: number,
  min: number,
  max: number
) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.round(parsed)))
}

function getCachedImage(cacheKey: string) {
  const cached = transformedImageCache.get(cacheKey)
  if (!cached) return null

  if (cached.expiresAt <= Date.now()) {
    transformedImageCache.delete(cacheKey)
    return null
  }

  return cached
}

function setCachedImage(cacheKey: string, value: CachedImageResponse) {
  transformedImageCache.set(cacheKey, value)

  if (transformedImageCache.size <= MAX_TRANSFORMED_IMAGE_CACHE_ENTRIES) {
    return
  }

  const oldestKey = transformedImageCache.keys().next().value
  if (oldestKey) {
    transformedImageCache.delete(oldestKey)
  }
}

export async function GET(req: Request, { params }: Params) {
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

  const { searchParams } = new URL(req.url)
  const rawPath = searchParams.get("path")
  if (!rawPath) {
    return NextResponse.json({ error: "path is required" }, { status: 400 })
  }

  let relativePath: string
  try {
    relativePath = sanitizeRelativePath(rawPath)
  } catch {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 })
  }

  const ext = path.posix.extname(relativePath).toLowerCase()
  if (!IMAGE_EXTENSIONS.has(ext)) {
    return NextResponse.json({ error: "File is not an image" }, { status: 400 })
  }

  const download = searchParams.get("download") === "1"
  const width = clampNumber(searchParams.get("w"), 1200, 24, 2400)
  const quality = clampNumber(searchParams.get("q"), 72, 40, 90)
  const version = searchParams.get("v")
  const cacheKey = [
    project.id,
    relativePath,
    width,
    quality,
    download ? 1 : 0,
    version ?? "",
  ].join("::")

  const cached = getCachedImage(cacheKey)
  if (cached) {
    return new NextResponse(cached.body, {
      headers: {
        "Content-Type": cached.contentType,
        "Content-Disposition": cached.contentDisposition,
        "Cache-Control": version
          ? "private, max-age=31536000, immutable"
          : "private, max-age=300, stale-while-revalidate=86400",
      },
    })
  }

  const s3Client = createS3Client()
  const s3Config = getS3Config()
  const key = `${project.s3Prefix}/${relativePath}`

  let objectBody: Uint8Array
  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
      })
    )

    if (!response.Body) {
      return NextResponse.json({ error: "File not found" }, { status: 404 })
    }

    objectBody = await response.Body.transformToByteArray()
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 })
  }

  const fileName = path.posix.basename(relativePath)
  const safeFileName = escapeContentDisposition(fileName)
  const cacheControl = version
    ? "private, max-age=31536000, immutable"
    : "private, max-age=300, stale-while-revalidate=86400"

  if (download) {
    const body = new Uint8Array(objectBody).buffer
    const contentDisposition = `attachment; filename="${safeFileName}"`

    setCachedImage(cacheKey, {
      body,
      contentType: inferMimeType(relativePath),
      contentDisposition,
      expiresAt: Date.now() + (version ? 60 * 60_000 : 5 * 60_000),
    })

    return new NextResponse(body, {
      headers: {
        "Content-Type": inferMimeType(relativePath),
        "Content-Disposition": contentDisposition,
        "Cache-Control": cacheControl,
      },
    })
  }

  try {
    const optimized = await sharp(objectBody, { failOn: "none" })
      .rotate()
      .resize({
        width,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer()

    const body = new Uint8Array(optimized).buffer
    const contentDisposition = `inline; filename="${safeFileName}.webp"`

    setCachedImage(cacheKey, {
      body,
      contentType: "image/webp",
      contentDisposition,
      expiresAt: Date.now() + (version ? 60 * 60_000 : 5 * 60_000),
    })

    return new NextResponse(body, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": contentDisposition,
        "Cache-Control": cacheControl,
      },
    })
  } catch {
    const body = new Uint8Array(objectBody).buffer
    const contentDisposition = `inline; filename="${safeFileName}"`

    setCachedImage(cacheKey, {
      body,
      contentType: inferMimeType(relativePath),
      contentDisposition,
      expiresAt: Date.now() + (version ? 60 * 60_000 : 5 * 60_000),
    })

    return new NextResponse(body, {
      headers: {
        "Content-Type": inferMimeType(relativePath),
        "Content-Disposition": contentDisposition,
        "Cache-Control": cacheControl,
      },
    })
  }
}
