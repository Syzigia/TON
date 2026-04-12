import type { PhotoStudioPhotoSearchResult } from "@/types/photo-studio"
import { LruCache } from "./lru-cache"

const UNSPLASH_API_BASE = "https://api.unsplash.com"
const MAX_UNSPLASH_RESULTS = 24
const UNSPLASH_UTM_SOURCE = "test_mastra"
const UNSPLASH_UTM_MEDIUM = "referral"
const UNSPLASH_SEARCH_CACHE_TTL_MS = 2 * 60_000

type UnsplashPhoto = {
  id: string
  description?: string | null
  alt_description?: string | null
  color?: string | null
  width?: number
  height?: number
  urls?: {
    regular?: string
    small?: string
    thumb?: string
  }
  user?: {
    name?: string
    links?: {
      html?: string
    }
  }
  links?: {
    html?: string
    download_location?: string
  }
}

type UnsplashSearchResponse = {
  results?: UnsplashPhoto[]
}
type UnsplashSearchCacheEntry = {
  expiresAt: number
  results: PhotoStudioPhotoSearchResult[]
}

const unsplashSearchCache = new LruCache<string, UnsplashSearchCacheEntry>({
  maxEntries: 200,
})

function getCachedUnsplashSearch(cacheKey: string) {
  const cached = unsplashSearchCache.get(cacheKey)
  if (!cached) return null

  if (cached.expiresAt <= Date.now()) {
    unsplashSearchCache.delete(cacheKey)
    return null
  }

  return cached.results
}

function setCachedUnsplashSearch(
  cacheKey: string,
  results: PhotoStudioPhotoSearchResult[]
) {
  unsplashSearchCache.set(cacheKey, {
    expiresAt: Date.now() + UNSPLASH_SEARCH_CACHE_TTL_MS,
    results,
  })
}

function getUnsplashAccessKey() {
  const key = process.env.UNSPLASH_API_KEY?.trim()
  if (!key) {
    throw new Error("Unsplash API key not configured")
  }

  return key
}

function withUtm(url: string) {
  const next = new URL(url)
  next.searchParams.set("utm_source", UNSPLASH_UTM_SOURCE)
  next.searchParams.set("utm_medium", UNSPLASH_UTM_MEDIUM)
  return next.toString()
}

function mapUnsplashPhoto(
  photo: UnsplashPhoto
): PhotoStudioPhotoSearchResult | null {
  const insertUrl = photo.urls?.regular
  const previewUrl = photo.urls?.small ?? photo.urls?.thumb ?? insertUrl
  const photographer = photo.user?.name?.trim()
  const photographerUrl = photo.user?.links?.html
  const photoUrl = photo.links?.html
  const downloadLocation = photo.links?.download_location

  if (
    !photo.id ||
    !insertUrl ||
    !previewUrl ||
    !photographer ||
    !photographerUrl ||
    !photoUrl ||
    !downloadLocation
  ) {
    return null
  }

  return {
    id: photo.id,
    previewUrl,
    insertUrl,
    description: photo.description ?? photo.alt_description ?? null,
    photographer,
    photographerUrl: withUtm(photographerUrl),
    photoUrl: withUtm(photoUrl),
    downloadLocation,
    color: photo.color ?? null,
    width: Math.max(1, photo.width ?? 1),
    height: Math.max(1, photo.height ?? 1),
  }
}

async function unsplashFetch(path: string, searchParams?: URLSearchParams) {
  const key = getUnsplashAccessKey()
  const url = new URL(`${UNSPLASH_API_BASE}${path}`)
  if (searchParams) {
    url.search = searchParams.toString()
  }

  const response = await fetch(url, {
    headers: {
      Authorization: `Client-ID ${key}`,
      "Accept-Version": "v1",
    },
    cache: "no-store",
  })

  if (!response.ok) {
    let details = response.statusText
    try {
      const payload = (await response.json()) as { errors?: string[] }
      if (Array.isArray(payload.errors) && payload.errors[0]) {
        details = payload.errors[0]
      }
    } catch {
      // Ignore invalid error payloads.
    }

    throw new Error(`Unsplash API error: ${response.status} - ${details}`)
  }

  return response
}

export async function searchPhotoStudioUnsplashPhotos(params: {
  query: string
  limit?: number
}): Promise<PhotoStudioPhotoSearchResult[]> {
  const query = params.query.trim()
  const limit = Math.min(
    MAX_UNSPLASH_RESULTS,
    Math.max(1, Math.round(params.limit ?? MAX_UNSPLASH_RESULTS))
  )

  if (!query) {
    return getDefaultPhotoStudioUnsplashPhotos({ limit })
  }

  const cacheKey = `search:${query.toLowerCase()}:${limit}`
  const cached = getCachedUnsplashSearch(cacheKey)
  if (cached) return cached

  const searchParams = new URLSearchParams({
    query,
    per_page: String(limit),
    orientation: "landscape",
    content_filter: "low",
  })

  const response = await unsplashFetch("/search/photos", searchParams)
  const payload = (await response.json()) as UnsplashSearchResponse
  const results = Array.isArray(payload.results) ? payload.results : []

  const mappedResults = results
    .map(mapUnsplashPhoto)
    .filter((photo): photo is PhotoStudioPhotoSearchResult => photo !== null)
  setCachedUnsplashSearch(cacheKey, mappedResults)
  return mappedResults
}

export async function getDefaultPhotoStudioUnsplashPhotos(params?: {
  limit?: number
}): Promise<PhotoStudioPhotoSearchResult[]> {
  const limit = Math.min(
    MAX_UNSPLASH_RESULTS,
    Math.max(1, Math.round(params?.limit ?? 12))
  )
  const cacheKey = `default:${limit}`
  const cached = getCachedUnsplashSearch(cacheKey)
  if (cached) return cached

  const searchParams = new URLSearchParams({
    per_page: String(limit),
    order_by: "popular",
  })

  const response = await unsplashFetch("/photos", searchParams)
  const payload = (await response.json()) as UnsplashPhoto[]

  const results = (Array.isArray(payload) ? payload : [])
    .map(mapUnsplashPhoto)
    .filter((photo): photo is PhotoStudioPhotoSearchResult => photo !== null)
  setCachedUnsplashSearch(cacheKey, results)
  return results
}

export async function trackPhotoStudioUnsplashDownload(
  downloadLocation: string
) {
  const location = downloadLocation.trim()
  if (!location.startsWith(`${UNSPLASH_API_BASE}/photos/`)) {
    throw new Error("Invalid Unsplash download location")
  }

  const url = new URL(location)
  await unsplashFetch(url.pathname, url.searchParams)
}
