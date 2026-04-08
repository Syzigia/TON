import * as path from "path"
import { getFilesystem } from "./request-context"

const MEDIA_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".mkv",
  ".avi",
  ".webm",
  ".flv",
  ".mp3",
  ".wav",
  ".m4a",
  ".flac",
  ".ogg",
])

const MEDIA_LIST_CACHE_TTL_MS = 30_000

type MediaListCacheEntry = {
  expiresAt: number
  files: string[]
}

const mediaListCache = new WeakMap<
  ReturnType<typeof getFilesystem>,
  Map<string, MediaListCacheEntry>
>()

function getFilesystemCache(
  filesystem: ReturnType<typeof getFilesystem>
): Map<string, MediaListCacheEntry> {
  let cache = mediaListCache.get(filesystem)

  if (!cache) {
    cache = new Map<string, MediaListCacheEntry>()
    mediaListCache.set(filesystem, cache)
  }

  return cache
}

async function collectMediaFiles(
  filesystem: ReturnType<typeof getFilesystem>,
  prefix: string
): Promise<string[]> {
  const entries = await filesystem.readdir(prefix)
  const files: string[] = []

  for (const entry of entries) {
    if (entry.type === "file") {
      const ext = path.extname(entry.name).toLowerCase()
      if (MEDIA_EXTENSIONS.has(ext)) {
        files.push(prefix ? `${prefix}/${entry.name}` : entry.name)
      }
      continue
    }

    if (entry.type === "directory") {
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name
      files.push(...(await collectMediaFiles(filesystem, nextPrefix)))
    }
  }

  return files
}

export function invalidateMediaResolutionCache(
  filesystem: ReturnType<typeof getFilesystem>,
  prefix?: string
) {
  const cache = mediaListCache.get(filesystem)
  if (!cache) return

  if (!prefix) {
    cache.clear()
    return
  }

  const normalizedPrefix = prefix.replace(/\\/g, "/").replace(/^\.?\//, "")
  for (const key of cache.keys()) {
    if (key === normalizedPrefix || key.startsWith(`${normalizedPrefix}/`)) {
      cache.delete(key)
    }
  }
}

export async function listS3MediaFiles(
  filesystem: ReturnType<typeof getFilesystem>,
  prefix: string = ""
): Promise<string[]> {
  const normalizedPrefix = prefix.replace(/\\/g, "/").replace(/^\.?\//, "")
  const cache = getFilesystemCache(filesystem)
  const cached = cache.get(normalizedPrefix)

  if (cached && cached.expiresAt > Date.now()) {
    return cached.files
  }

  const files = await collectMediaFiles(filesystem, normalizedPrefix)
  cache.set(normalizedPrefix, {
    expiresAt: Date.now() + MEDIA_LIST_CACHE_TTL_MS,
    files,
  })

  return files
}

export async function resolveS3MediaPath(
  filesystem: ReturnType<typeof getFilesystem>,
  filePath: string
): Promise<{ resolvedPath: string; candidates: string[] }> {
  const exists = await filesystem.exists(filePath)
  if (exists) {
    return { resolvedPath: filePath, candidates: [filePath] }
  }

  const mediaFiles = await listS3MediaFiles(filesystem)
  const normalizedInput = filePath.toLowerCase()
  const inputBase = path
    .basename(filePath, path.extname(filePath))
    .toLowerCase()
  const inputFileName = path.basename(filePath).toLowerCase()

  const exactFileNameMatches = mediaFiles.filter(
    (file) => path.basename(file).toLowerCase() === inputFileName
  )
  if (exactFileNameMatches.length === 1) {
    return {
      resolvedPath: exactFileNameMatches[0]!,
      candidates: exactFileNameMatches,
    }
  }

  const basenameMatches = mediaFiles.filter(
    (file) =>
      path.basename(file, path.extname(file)).toLowerCase() === inputBase
  )
  if (basenameMatches.length === 1) {
    return {
      resolvedPath: basenameMatches[0]!,
      candidates: basenameMatches,
    }
  }

  const prefixMatches = mediaFiles.filter((file) =>
    file.toLowerCase().startsWith(normalizedInput)
  )
  if (prefixMatches.length === 1) {
    return {
      resolvedPath: prefixMatches[0]!,
      candidates: prefixMatches,
    }
  }

  const candidates = exactFileNameMatches.length
    ? exactFileNameMatches
    : basenameMatches.length
      ? basenameMatches
      : prefixMatches

  if (candidates.length > 1) {
    throw new Error(
      `Media file path is ambiguous: "${filePath}". Possible matches: ${candidates.join(", ")}`
    )
  }

  throw new Error(`Media file not found in workspace: "${filePath}".`)
}
