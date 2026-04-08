import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { writerAgent } from "../agent"
import { exa } from "../../trending-research/agent"
import { searchUnsplashImagesTool } from "../../../tools/search-unsplash-images"

const imageForPdfSchema = z.object({
  id: z.string(),
  url: z.string(),
  caption: z.string(),
  photographer: z.string(),
  photographerUrl: z.string(),
  color: z.string(),
  placement: z.string(),
  source: z.enum(["unsplash", "exa"]),
})

type ImageData = {
  id: string
  url: string
  description: string | null
  altDescription: string | null
  photographer: string
  photographerUrl: string
  color: string
  source: "unsplash" | "exa"
}

type ExaSearchResult = {
  title: string | null
  url: string
  image?: string | null
  extras?: {
    imageLinks?: string[]
  }
}

type ExaSearchResponse = {
  results: ExaSearchResult[]
}

function isValidImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.toLowerCase()
    if (
      path.endsWith(".svg") ||
      path.endsWith(".ico") ||
      path.endsWith(".webp")
    ) {
      return false
    }
    if (url.startsWith("data:")) {
      return false
    }
    if (/favicon|icon|logo.*16|logo.*32|sprite/i.test(url)) {
      return false
    }
    return true
  } catch {
    return false
  }
}

function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "")
  } catch {
    return "unknown"
  }
}

async function searchExaImages(
  topic: string,
  projectType?: string,
  industry?: string
): Promise<ImageData[]> {
  const queries: string[] = []
  const base = `${topic} ${projectType || ""} ${industry || ""}`.trim()
  queries.push(`${base} design examples`)
  queries.push(`${base} branding inspiration`)
  if (industry) {
    queries.push(`${industry} design portfolio`)
  }

  const results = await Promise.all(
    queries.slice(0, 3).map((query) =>
      exa
        .search(query, {
          numResults: 4,
          contents: {
            text: { maxCharacters: 100 },
            extras: { imageLinks: 3 },
          },
        })
        .catch((error) => {
          console.warn(
            `[trending-report] Exa image search failed for "${query}":`,
            error instanceof Error ? error.message : String(error)
          )
          return { results: [] } as ExaSearchResponse
        })
    )
  )

  const images: ImageData[] = []
  const seenUrls = new Set<string>()

  for (const response of results as ExaSearchResponse[]) {
    for (const result of response.results) {
      if (result.image && !seenUrls.has(result.image)) {
        seenUrls.add(result.image)
        images.push({
          id: `exa-${seenUrls.size}`,
          url: result.image,
          description: result.title ?? null,
          altDescription: null,
          photographer: getHostnameLabel(result.url),
          photographerUrl: result.url,
          color: "#000000",
          source: "exa",
        })
      }

      const imageLinks = result.extras?.imageLinks ?? []
      for (const imageUrl of imageLinks) {
        if (
          imageUrl &&
          !seenUrls.has(imageUrl) &&
          isValidImageUrl(imageUrl)
        ) {
          seenUrls.add(imageUrl)
          images.push({
            id: `exa-link-${seenUrls.size}`,
            url: imageUrl,
            description: result.title ?? null,
            altDescription: null,
            photographer: getHostnameLabel(result.url),
            photographerUrl: result.url,
            color: "#000000",
            source: "exa",
          })
        }
      }
    }
  }

  return images
}

function buildFallbackQueries(params: {
  topic: string
  projectType?: string
  industry?: string
}): string[] {
  const queries = [params.topic.split(" ").slice(0, 3).join(" ")]
  if (params.industry) {
    queries.push(params.industry)
  }
  if (params.projectType) {
    queries.push(params.projectType)
  }
  return queries
}

async function buildUnsplashQueries(params: {
  topic: string
  projectType?: string
  industry?: string
  projects: string
  visual: string
}): Promise<string[]> {
  try {
    const queryGenResult = await writerAgent.generate(
      `Based on this design research context, generate exactly 3 short English image search queries (2-3 words each) for finding relevant stock photos on Unsplash.

Topic: ${params.topic}
${params.projectType ? `Project type: ${params.projectType}` : ""}
${params.industry ? `Industry: ${params.industry}` : ""}

Research summary (use this to make queries specific):
- ${params.projects.slice(0, 200)}
- ${params.visual.slice(0, 200)}

Rules:
- Each query must be 2-3 words maximum
- Focus on visual/photographic subjects, not abstract concepts
- Make them specific to THIS project, not generic
- Respond ONLY with a JSON array of strings, nothing else

Example response: ["organic coffee shop", "artisan bakery interior", "minimalist cafe branding"]`
    )

    const match = queryGenResult.text.match(/\[[\s\S]*?\]/)
    if (!match) {
      return buildFallbackQueries(params)
    }

    const parsed = JSON.parse(match[0]) as unknown
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return buildFallbackQueries(params)
    }

    return parsed.slice(0, 3).map(String)
  } catch (error) {
    console.warn(
      "[trending-report] LLM query generation failed, using topic fallback:",
      error
    )
    return buildFallbackQueries(params)
  }
}

function toImagesForPdf(images: ImageData[]): z.infer<typeof imageForPdfSchema>[] {
  return images.slice(0, Math.min(images.length, 10)).map((image) => {
    const isUnsplash =
      image.source === "unsplash" || image.url.includes("unsplash.com")

    return {
      id: image.id,
      url: isUnsplash
        ? `${image.url}${image.url.includes("?") ? "&" : "?"}fm=png&w=800`
        : image.url,
      caption: image.description || image.altDescription || "",
      photographer: image.photographer,
      photographerUrl: image.photographerUrl,
      color: image.color,
      placement: "",
      source: image.source,
    }
  })
}

export const searchImageCandidatesStep = createStep({
  id: "search-image-candidates",
  inputSchema: z.object({
    topic: z.string(),
    projectType: z.string().optional(),
    industry: z.string().optional(),
    projects: z.string(),
    visual: z.string(),
  }),
  outputSchema: z.object({
    images: z.array(imageForPdfSchema),
  }),
  execute: async ({ inputData }) => {
    const exaImages = await searchExaImages(
      inputData.topic,
      inputData.projectType,
      inputData.industry
    )

    const availableImages: ImageData[] = [...exaImages]
    const unsplashQueries = await buildUnsplashQueries({
      topic: inputData.topic,
      projectType: inputData.projectType,
      industry: inputData.industry,
      projects: inputData.projects,
      visual: inputData.visual,
    })

    const orientation = inputData.projectType?.toLowerCase().includes("mobile")
      ? "portrait"
      : "landscape"
    const randomPage = Math.floor(Math.random() * 5) + 1

    const executeSearch = searchUnsplashImagesTool.execute
    const searchResults = executeSearch
      ? await Promise.all(
          unsplashQueries.map((query) =>
            executeSearch(
              {
                query,
                perPage: 4,
                orientation,
                page: randomPage,
              },
              undefined as never
            ).catch(() => ({ success: false, images: [] }))
          )
        )
      : []

    const seenIds = new Set<string>(availableImages.map((image) => image.id))
    const seenUrls = new Set<string>(availableImages.map((image) => image.url))

    for (const result of searchResults) {
      if (!("success" in result) || !result.success) {
        continue
      }

      for (const image of result.images) {
        if (seenIds.has(image.id) || seenUrls.has(image.url)) {
          continue
        }

        seenIds.add(image.id)
        seenUrls.add(image.url)
        availableImages.push({
          ...image,
          source: "unsplash",
        })
      }
    }

    return {
      images: toImagesForPdf(availableImages),
    }
  },
})
