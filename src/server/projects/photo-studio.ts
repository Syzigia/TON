import path from "node:path"
import pLimit from "p-limit"

import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import {
  createBasePhotoStudioDocument,
  createDefaultPhotoStudioAdjustments,
  createDefaultPhotoStudioCanvas,
  getActivePage,
  migratePhotoStudioDocument,
} from "@/lib/photo-studio-shared"
import type {
  PhotoStudioDocument,
  PhotoStudioDocumentSummary,
  PhotoStudioGeneratedFileRequest,
  PhotoStudioPresetCollection,
} from "@/types/photo-studio"
import { sanitizeProjectRelativePath } from "@/src/server/projects/files"

export const PHOTO_STUDIO_ROOT = ".studio/photo-studio"
export const PHOTO_STUDIO_DOCUMENTS_DIR = `${PHOTO_STUDIO_ROOT}/documents`
export const PHOTO_STUDIO_THUMBNAILS_DIR = `${PHOTO_STUDIO_ROOT}/thumbnails`
export const PHOTO_STUDIO_PRESETS_DIR = `${PHOTO_STUDIO_ROOT}/presets`
export const PHOTO_STUDIO_ICONS_DIR = `${PHOTO_STUDIO_ROOT}/icons`
export const PHOTO_STUDIO_PRESETS_PATH = `${PHOTO_STUDIO_PRESETS_DIR}/project-presets.json`
export const PHOTO_STUDIO_EXPORTS_DIR = "exports/photo-studio"
const PHOTO_STUDIO_SUMMARY_CONCURRENCY = 8

function toText(content: unknown) {
  if (typeof content === "string") {
    return content
  }

  if (content instanceof Uint8Array || Buffer.isBuffer(content)) {
    return Buffer.from(content).toString("utf8")
  }

  return String(content ?? "")
}

function safeSlug(input: string) {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return normalized || "untitled"
}

function nowIso() {
  return new Date().toISOString()
}

export function isPhotoStudioInternalPath(filePath: string) {
  const normalized = filePath.replace(/^\.?\//, "").trim()
  return normalized.startsWith(".studio/")
}

export const getDefaultPhotoStudioAdjustments =
  createDefaultPhotoStudioAdjustments

export function createBlankPhotoStudioDocument(params?: {
  id?: string
  name?: string
  canvas?: Partial<ReturnType<typeof createDefaultPhotoStudioCanvas>>
  sourcePath?: string
}) {
  return createBasePhotoStudioDocument({
    id: params?.id,
    name: params?.name,
    canvas: params?.canvas,
    sourcePath: params?.sourcePath ?? null,
  })
}

export function getPhotoStudioDocumentPath(documentId: string) {
  return `${PHOTO_STUDIO_DOCUMENTS_DIR}/${documentId}.json`
}

export function getPhotoStudioThumbnailPath(
  documentId: string,
  pageId?: string | null
) {
  if (pageId) {
    return `${PHOTO_STUDIO_THUMBNAILS_DIR}/${documentId}/${pageId}.webp`
  }

  return `${PHOTO_STUDIO_THUMBNAILS_DIR}/${documentId}.webp`
}

export function getPhotoStudioImportedIconPath(prefix: string, name: string) {
  return `${PHOTO_STUDIO_ICONS_DIR}/iconify/${prefix}/${name}.svg`
}

export function getPhotoStudioExportPath(params: {
  documentName: string
  fileName: string
  format: "png" | "jpeg" | "pdf"
}) {
  const folder = safeSlug(params.documentName)
  const baseName = safeSlug(params.fileName.replace(/\.[^.]+$/, ""))
  const ext =
    params.format === "jpeg" ? "jpg" : params.format === "pdf" ? "pdf" : "png"
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace("Z", "")

  return `${PHOTO_STUDIO_EXPORTS_DIR}/${folder}/${stamp}-${baseName}.${ext}`
}

async function ensureDirectory(
  filesystem: WorkspaceFilesystem,
  directoryPath: string
) {
  await filesystem.mkdir?.(directoryPath).catch(() => undefined)
}

export async function ensurePhotoStudioDirectories(
  filesystem: WorkspaceFilesystem
) {
  await Promise.all([
    ensureDirectory(filesystem, PHOTO_STUDIO_DOCUMENTS_DIR),
    ensureDirectory(filesystem, PHOTO_STUDIO_THUMBNAILS_DIR),
    ensureDirectory(filesystem, PHOTO_STUDIO_PRESETS_DIR),
    ensureDirectory(filesystem, PHOTO_STUDIO_ICONS_DIR),
    ensureDirectory(filesystem, PHOTO_STUDIO_EXPORTS_DIR),
  ])
}

export async function readPhotoStudioDocument(
  filesystem: WorkspaceFilesystem,
  documentId: string
) {
  const content = await filesystem.readFile(
    getPhotoStudioDocumentPath(documentId)
  )
  const parsed = JSON.parse(toText(content)) as PhotoStudioDocument
  return migratePhotoStudioDocument(parsed)
}

export async function writePhotoStudioDocument(
  filesystem: WorkspaceFilesystem,
  document: PhotoStudioDocument
) {
  await ensurePhotoStudioDirectories(filesystem)
  const migrated = migratePhotoStudioDocument(document)
  const nextDocument: PhotoStudioDocument = {
    ...migrated,
    version: 7,
    updatedAt: nowIso(),
  }

  await filesystem.writeFile(
    getPhotoStudioDocumentPath(nextDocument.id),
    JSON.stringify(nextDocument, null, 2)
  )

  return nextDocument
}

export async function deletePhotoStudioDocument(
  filesystem: WorkspaceFilesystem,
  documentId: string
) {
  const docPath = getPhotoStudioDocumentPath(documentId)
  const legacyThumbnailPath = getPhotoStudioThumbnailPath(documentId)
  const pageThumbnailDir = `${PHOTO_STUDIO_THUMBNAILS_DIR}/${documentId}`

  await filesystem.deleteFile(docPath).catch(() => undefined)
  await filesystem.deleteFile(legacyThumbnailPath).catch(() => undefined)

  const thumbnailEntries = await filesystem
    .readdir(pageThumbnailDir)
    .catch(() => [] as Array<{ name: string; type?: string }>)

  await Promise.all(
    thumbnailEntries.map((entry) =>
      filesystem
        .deleteFile(`${pageThumbnailDir}/${entry.name}`)
        .catch(() => undefined)
    )
  )
}

export async function listPhotoStudioDocumentSummaries(
  filesystem: WorkspaceFilesystem
) {
  const entries = await filesystem
    .readdir(PHOTO_STUDIO_DOCUMENTS_DIR)
    .catch(() => [] as Array<{ name: string; type?: string }>)

  const limit = pLimit(PHOTO_STUDIO_SUMMARY_CONCURRENCY)

  const summaries = (
    await Promise.all(
      entries
        .filter((entry) => entry.name.endsWith(".json"))
        .map((entry) =>
          limit(async (): Promise<PhotoStudioDocumentSummary | null> => {
            const documentId = entry.name.replace(/\.json$/, "")
            const document = await readPhotoStudioDocument(
              filesystem,
              documentId
            ).catch(() => null)

            if (!document) {
              return null
            }

            const activePage = getActivePage(document)
            if (!activePage) {
              return null
            }

            const activeThumbnailPath = getPhotoStudioThumbnailPath(
              document.id,
              activePage.id
            )
            const legacyThumbnailPath = getPhotoStudioThumbnailPath(document.id)
            const [activeThumbnailExists, legacyThumbnailExists] =
              await Promise.all([
                filesystem.exists(activeThumbnailPath).catch(() => false),
                filesystem.exists(legacyThumbnailPath).catch(() => false),
              ])

            return {
              id: document.id,
              name: document.name,
              createdAt: document.createdAt,
              updatedAt: document.updatedAt,
              sourcePaths: document.sourcePaths,
              canvas: activePage.canvas,
              activePageId: activePage.id,
              pageCount: document.pages.length,
              thumbnailPath: activeThumbnailExists
                ? activeThumbnailPath
                : legacyThumbnailExists
                  ? legacyThumbnailPath
                  : null,
            }
          })
        )
    )
  ).filter((summary): summary is PhotoStudioDocumentSummary => Boolean(summary))

  return summaries.sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  )
}

export async function readPhotoStudioPresets(
  filesystem: WorkspaceFilesystem
): Promise<PhotoStudioPresetCollection> {
  const exists = await filesystem
    .exists(PHOTO_STUDIO_PRESETS_PATH)
    .catch(() => false)
  if (!exists) {
    return {
      version: 1,
      updatedAt: nowIso(),
      presets: [],
    }
  }

  const content = await filesystem.readFile(PHOTO_STUDIO_PRESETS_PATH)
  const parsed = JSON.parse(toText(content)) as PhotoStudioPresetCollection

  return {
    version: 1,
    updatedAt: parsed.updatedAt ?? nowIso(),
    presets: Array.isArray(parsed.presets) ? parsed.presets : [],
  }
}

export async function writePhotoStudioPresets(
  filesystem: WorkspaceFilesystem,
  collection: PhotoStudioPresetCollection
) {
  await ensurePhotoStudioDirectories(filesystem)
  const nextCollection: PhotoStudioPresetCollection = {
    version: 1,
    updatedAt: nowIso(),
    presets: collection.presets,
  }

  await filesystem.writeFile(
    PHOTO_STUDIO_PRESETS_PATH,
    JSON.stringify(nextCollection, null, 2)
  )

  return nextCollection
}

export function parsePhotoStudioDataUrl(input: string) {
  const match = input.match(/^data:([^;]+);base64,(.+)$/)
  if (!match) {
    throw new Error("Invalid data URL payload")
  }

  return {
    contentType: match[1],
    buffer: Buffer.from(match[2], "base64"),
  }
}

export function sanitizePhotoStudioGeneratedPath(input: string) {
  const sanitized = sanitizeProjectRelativePath(input)
  if (
    !sanitized.startsWith(`${PHOTO_STUDIO_ROOT}/`) &&
    !sanitized.startsWith(`${PHOTO_STUDIO_EXPORTS_DIR}/`)
  ) {
    throw new Error("Generated files must stay inside Photo Studio folders")
  }

  return sanitized
}

export async function writePhotoStudioGeneratedFile(
  filesystem: WorkspaceFilesystem,
  payload: PhotoStudioGeneratedFileRequest
) {
  const filePath = sanitizePhotoStudioGeneratedPath(payload.path)
  const { buffer } = parsePhotoStudioDataUrl(payload.dataUrl)
  await ensurePhotoStudioDirectories(filesystem)
  await ensureDirectory(filesystem, path.posix.dirname(filePath))
  await filesystem.writeFile(filePath, buffer)
  return filePath
}
