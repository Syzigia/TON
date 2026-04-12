import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import type {
  PhotoStudioCanvasAssetRef,
  PhotoStudioIconSearchResult,
} from "@/types/photo-studio"
import {
  ensurePhotoStudioDirectories,
  getPhotoStudioImportedIconPath,
  PHOTO_STUDIO_ICONS_DIR,
} from "@/src/server/projects/photo-studio"
import { LruCache } from "./lru-cache"

const ICONIFY_API_BASE = "https://api.iconify.design"
const MAX_ICON_SEARCH_LIMIT = 64
const ICON_SEARCH_CACHE_TTL_MS = 10 * 60_000
const DEFAULT_ICONIFY_ICON_IDS = [
  "tabler:arrow-up",
  "tabler:arrow-right",
  "tabler:star",
  "tabler:heart",
  "tabler:bolt",
  "tabler:message-circle",
  "lucide:sparkles",
  "lucide:badge-check",
  "lucide:plane",
  "lucide:camera",
  "mdi-light:home",
  "mdi-light:account",
  "mdi-light:bell",
  "mdi-light:calendar",
  "ph:globe",
  "ph:chat-circle",
  "ph:shopping-bag",
  "ph:music-note",
  "material-symbols:favorite",
  "material-symbols:bolt",
  "material-symbols:palette",
  "material-symbols:rocket-launch",
  "material-symbols:shield",
  "material-symbols:lightbulb",
] as const

export const DEFAULT_ICONIFY_PREFIXES = [
  "tabler",
  "lucide",
  "mdi-light",
  "ph",
  "material-symbols",
] as const

type IconifyCollectionInfo = {
  name?: string
  license?: {
    title?: string
    spdx?: string
  }
}

type IconifySearchResponse = {
  icons?: string[]
  collections?: Record<string, IconifyCollectionInfo>
}

type IconifyCollectionsResponse = Record<string, IconifyCollectionInfo>
type IconSearchCacheEntry = {
  expiresAt: number
  results: PhotoStudioIconSearchResult[]
}

const iconSearchCache = new LruCache<string, IconSearchCacheEntry>({
  maxEntries: 250,
})

function getCachedIconSearch(cacheKey: string) {
  const cached = iconSearchCache.get(cacheKey)
  if (!cached) return null

  if (cached.expiresAt <= Date.now()) {
    iconSearchCache.delete(cacheKey)
    return null
  }

  return cached.results
}

function setCachedIconSearch(
  cacheKey: string,
  results: PhotoStudioIconSearchResult[]
) {
  iconSearchCache.set(cacheKey, {
    expiresAt: Date.now() + ICON_SEARCH_CACHE_TTL_MS,
    results,
  })
}

function sanitizeIconToken(value: string) {
  return /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i.test(value)
}

export function parseIconifyIconId(iconId: string) {
  const [prefix, name, ...rest] = iconId.trim().split(":")
  if (!prefix || !name || rest.length > 0) {
    return null
  }

  if (!sanitizeIconToken(prefix) || !sanitizeIconToken(name)) {
    return null
  }

  return { prefix, name }
}

export function buildIconifyIconUrl(prefix: string, name: string) {
  return `${ICONIFY_API_BASE}/${prefix}/${name}.svg?height=auto`
}

function mapIconifyResults(params: {
  iconIds: string[]
  collections: Record<string, IconifyCollectionInfo>
}) {
  return params.iconIds
    .map((iconId) => {
      const parsed = parseIconifyIconId(iconId)
      if (!parsed) {
        return null
      }

      const collection = params.collections[parsed.prefix]
      return {
        id: iconId,
        prefix: parsed.prefix,
        name: parsed.name,
        collection: collection?.name ?? parsed.prefix,
        license:
          collection?.license?.title ?? collection?.license?.spdx ?? null,
        previewUrl: buildIconifyIconUrl(parsed.prefix, parsed.name),
      } satisfies PhotoStudioIconSearchResult
    })
    .filter((icon): icon is PhotoStudioIconSearchResult => icon !== null)
}

async function fetchIconifyCollections(prefixes: string[]) {
  const response = await fetch(
    `${ICONIFY_API_BASE}/collections?prefixes=${encodeURIComponent(prefixes.join(","))}`,
    {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    }
  )

  if (!response.ok) {
    throw new Error(`Icon collections failed with HTTP ${response.status}`)
  }

  return (await response.json()) as IconifyCollectionsResponse
}

export async function getDefaultPhotoStudioIcons(params?: {
  limit?: number
}): Promise<PhotoStudioIconSearchResult[]> {
  const limit = Math.min(
    DEFAULT_ICONIFY_ICON_IDS.length,
    Math.max(1, Math.round(params?.limit ?? 24))
  )
  const cacheKey = `default:${limit}`
  const cached = getCachedIconSearch(cacheKey)
  if (cached) return cached

  const iconIds = DEFAULT_ICONIFY_ICON_IDS.slice(0, limit)
  const collections = await fetchIconifyCollections([
    ...DEFAULT_ICONIFY_PREFIXES,
  ])

  const results = mapIconifyResults({
    iconIds: [...iconIds],
    collections,
  })
  setCachedIconSearch(cacheKey, results)
  return results
}

export async function searchPhotoStudioIcons(params: {
  query: string
  limit?: number
}): Promise<PhotoStudioIconSearchResult[]> {
  const query = params.query.trim()
  if (query.length < 2) {
    return []
  }

  const limit = Math.min(
    MAX_ICON_SEARCH_LIMIT,
    Math.max(1, Math.round(params.limit ?? MAX_ICON_SEARCH_LIMIT))
  )
  const cacheKey = `search:${query.toLowerCase()}:${limit}`
  const cached = getCachedIconSearch(cacheKey)
  if (cached) return cached

  const searchParams = new URLSearchParams({
    query,
    limit: String(limit),
    prefixes: DEFAULT_ICONIFY_PREFIXES.join(","),
  })
  const response = await fetch(`${ICONIFY_API_BASE}/search?${searchParams}`, {
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(`Icon search failed with HTTP ${response.status}`)
  }

  const payload = (await response.json()) as IconifySearchResponse
  const icons = Array.isArray(payload.icons) ? payload.icons : []
  const collections = payload.collections ?? {}

  const results = mapIconifyResults({
    iconIds: icons,
    collections,
  })
  setCachedIconSearch(cacheKey, results)
  return results
}

export async function importIconifyIconToProject(
  filesystem: WorkspaceFilesystem,
  iconId: string
): Promise<PhotoStudioCanvasAssetRef> {
  const parsed = parseIconifyIconId(iconId)
  if (!parsed) {
    throw new Error("Invalid icon identifier")
  }

  const path = getPhotoStudioImportedIconPath(parsed.prefix, parsed.name)
  const name = `${parsed.name}.svg`
  const exists = await filesystem.exists(path).catch(() => false)
  if (exists) {
    const stat = await filesystem.stat(path).catch(() => null)
    return {
      path,
      name,
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
    }
  }

  const response = await fetch(
    buildIconifyIconUrl(parsed.prefix, parsed.name),
    {
      headers: {
        Accept: "image/svg+xml,text/plain;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    }
  )

  if (!response.ok) {
    throw new Error(`Icon download failed with HTTP ${response.status}`)
  }

  const svg = await response.text()
  if (!svg.includes("<svg")) {
    throw new Error("Invalid SVG payload returned by Iconify")
  }

  await ensurePhotoStudioDirectories(filesystem)
  await filesystem
    .mkdir?.(`${PHOTO_STUDIO_ICONS_DIR}/iconify/${parsed.prefix}`)
    .catch(() => undefined)
  await filesystem.writeFile(path, Buffer.from(svg, "utf8"))

  return {
    path,
    name,
    modifiedAt: new Date().toISOString(),
  }
}
