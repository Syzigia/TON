import path from "node:path"
import { NextResponse } from "next/server"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import { getUserId } from "@/lib/auth"
import { getLatestWorkspaceEventId, getProjectsByUser } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"

type ProjectFileKind = "pdf" | "image" | "video" | "audio" | "other"

type ProjectFileItem = {
  path: string
  name: string
  size: number
  mimeType: string
  kind: ProjectFileKind
  modifiedAt: string | null
}

type ProjectPreviewRecord = {
  projectId: string
  preview: Pick<ProjectFileItem, "path" | "name" | "kind" | "modifiedAt"> | null
}

type PreviewCacheEntry = {
  eventId: number
  preview: ProjectPreviewRecord["preview"]
}

const previewCache = new Map<string, PreviewCacheEntry>()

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

function detectFileKind(fileName: string, mimeType: string): ProjectFileKind {
  const ext = path.posix.extname(fileName).toLowerCase()
  const mime = mimeType.toLowerCase()

  if (ext === ".pdf" || mime === "application/pdf") return "pdf"
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith("image/")) return "image"
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith("video/")) return "video"
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith("audio/")) return "audio"
  return "other"
}

async function listFilesRecursive(
  filesystem: WorkspaceFilesystem,
  currentPath = ""
): Promise<ProjectFileItem[]> {
  const entries = await filesystem.readdir(currentPath)
  const files: ProjectFileItem[] = []

  for (const entry of entries) {
    const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name

    if (entry.type === "directory") {
      const nested = await listFilesRecursive(filesystem, entryPath)
      files.push(...nested)
      continue
    }

    if (entry.type !== "file") continue

    const stat = await filesystem.stat(entryPath).catch(() => null)
    const mimeType = stat?.mimeType || inferMimeType(entryPath)

    files.push({
      path: entryPath,
      name: entry.name,
      size: stat?.size ?? entry.size ?? 0,
      mimeType,
      kind: detectFileKind(entryPath, mimeType),
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
    })
  }

  return files
}

function pickPreviewFile(files: ProjectFileItem[]) {
  if (files.length === 0) return null

  const image = files.find((file) => file.kind === "image")
  if (image) return image

  const video = files.find((file) => file.kind === "video")
  if (video) return video

  const pdf = files.find((file) => file.kind === "pdf")
  if (pdf) return pdf

  return files[0] ?? null
}

async function getPreviewForProject(project: {
  id: string
  s3Prefix: string
}): Promise<ProjectPreviewRecord> {
  const latestEventId = await getLatestWorkspaceEventId(project.id)
  const cached = previewCache.get(project.id)

  if (cached && cached.eventId === latestEventId) {
    return { projectId: project.id, preview: cached.preview }
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const files = await listFilesRecursive(filesystem)
  const picked = pickPreviewFile(files)
  const preview = picked
    ? {
        path: picked.path,
        name: picked.name,
        kind: picked.kind,
        modifiedAt: picked.modifiedAt,
      }
    : null

  previewCache.set(project.id, {
    eventId: latestEventId,
    preview,
  })

  return { projectId: project.id, preview }
}

export async function GET() {
  const userId = await getUserId()
  const projects = await getProjectsByUser(userId)

  const previews = await Promise.all(
    projects.map((project) =>
      getPreviewForProject({ id: project.id, s3Prefix: project.s3Prefix })
    )
  )

  return NextResponse.json(
    { previews },
    {
      headers: {
        "Cache-Control": "private, max-age=30, stale-while-revalidate=300",
      },
    }
  )
}
