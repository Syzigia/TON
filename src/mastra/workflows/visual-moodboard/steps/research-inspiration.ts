import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { searchUnsplashImagesTool } from "../../../tools/search-unsplash-images"
import { exa } from "../../trending-research/agent"
import { writerAgent } from "../../trending-research-report/agent"

type VisualMoodboardInput = {
  topic: string
  projectType?: string
  industry?: string
  outputLanguage?: "Spanish" | "English"
}

type VisualMoodboardImage = {
  id: string
  url: string
  description: string
  source: string
}

type VisualQueryPlan = {
  exaQueries: string[]
  portfolioQueries: string[]
  unsplashQueries: string[]
  paletteQueries: string[]
}

const fallbackPalette = [
  "#0f172a",
  "#162238",
  "#0f2f2d",
  "#e5edf7",
  "#22c55e",
  "#7c3aed",
]

const fallbackPaletteOptions = [
  ["#0f172a", "#162238", "#0f2f2d", "#e5edf7", "#22c55e", "#7c3aed"],
  ["#ede4d3", "#c8b08a", "#6f7b4a", "#3a3a2a", "#b05f3c", "#f7f1e6"],
  ["#f5f0e6", "#d9c7a7", "#8a9a5b", "#2f4032", "#1f2933", "#c95f3d"],
]

function inferOutputLanguage(input: VisualMoodboardInput) {
  if (input.outputLanguage) {
    return input.outputLanguage
  }

  const text = [input.topic, input.projectType, input.industry]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()

  const spanishSignals = [
    /\bpara\b/,
    /\bcon\b/,
    /\bde\b/,
    /\buna?\b/,
    /\bel\b/,
    /\bla\b/,
    /\bcliente\b/,
    /\bmarca\b/,
    /\bnegocio\b/,
    /\btendencias?\b/,
    /\breferencias?\b/,
    /\bpaleta\b/,
    /\bdise[ñn]o\b/,
    /\binspiraci[oó]n\b/,
    /\bm[óo]vil\b/,
  ]

  return spanishSignals.some((pattern) => pattern.test(text))
    ? "Spanish"
    : "English"
}

function uniqueNonEmpty(values: string[]) {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean))
  )
}

function isValidImageUrl(url: string) {
  try {
    const parsed = new URL(url)
    const full = url.toLowerCase()
    const path = parsed.pathname.toLowerCase()

    if (url.startsWith("data:")) return false
    if (path.endsWith(".svg") || path.endsWith(".ico")) return false
    if (/favicon|sprite|avatar|placeholder|blank|pixel/i.test(full)) {
      return false
    }
    if (/(?:^|[?&])(w|width|h|height)=([0-9]{1,2})(?:&|$)/i.test(full)) {
      return false
    }
    if (/\/(?:16|24|32|48|64)x(?:16|24|32|48|64)\//i.test(path)) {
      return false
    }

    return true
  } catch {
    return false
  }
}

function addImage(
  images: VisualMoodboardImage[],
  seenUrl: Set<string>,
  image: VisualMoodboardImage
) {
  if (!image.url || seenUrl.has(image.url) || !isValidImageUrl(image.url)) {
    return
  }

  seenUrl.add(image.url)
  images.push(image)
}

async function buildVisualQueryPlan(params: {
  topic: string
  projectType?: string
  industry?: string
  researchSummary: string
}): Promise<VisualQueryPlan> {
  const baseQuery =
    `${params.topic} ${params.projectType || ""} ${params.industry || ""}`.trim()
  const fallback: VisualQueryPlan = {
    exaQueries: [
      `${baseQuery} healthcare biotech visual identity`,
      `${baseQuery} medical startup website design`,
      `${baseQuery} pharmaceutical packaging brand system`,
      `${baseQuery} neurology patient care interface`,
    ],
    portfolioQueries: [
      `${baseQuery} Behance healthcare branding case study`,
      `${baseQuery} Dribbble medical app UI`,
      `${baseQuery} Awwwards biotech website design`,
      `${baseQuery} Mobbin healthcare app`,
    ],
    unsplashQueries: [
      "neuroscience laboratory",
      "pharmaceutical research",
      "medical lab scientist",
      "senior patient hands",
      "healthcare technology",
    ],
    paletteQueries: [
      `${baseQuery} healthcare brand color palette`,
      `${baseQuery} biotech visual identity color palette`,
    ],
  }

  try {
    const response = await writerAgent.generate(
      `Create search queries for visual moodboard sourcing.

Project: ${params.topic}
Project type: ${params.projectType || "unknown"}
Industry: ${params.industry || "unknown"}
Research context:
${params.researchSummary.slice(0, 1200)}

Return ONLY JSON with these keys:
{
  "exaQueries": ["4 queries for real design references, brand systems, product screens, scientific/industry visual references"],
  "portfolioQueries": ["4 queries for Behance, Dribbble, Awwwards, Mobbin, design case studies"],
  "unsplashQueries": ["5 short stock-photo queries for supporting textures/context, not generic city/nature shots"],
  "paletteQueries": ["2 queries for color palette / visual identity references"]
}

Rules:
- Queries must be in English for search quality.
- For medical/pharma topics, include terms like biotech, pharmaceutical, neuroscience, neurology, lab research, patient support, healthcare UI, medication packaging when relevant.
- Avoid generic queries like "startup aesthetic" or "city skyline".`
    )

    const match = response.text.match(/\{[\s\S]*\}/)
    if (!match) {
      return fallback
    }

    const parsed = JSON.parse(match[0]) as Partial<VisualQueryPlan>
    return {
      exaQueries: uniqueNonEmpty(
        parsed.exaQueries ?? fallback.exaQueries
      ).slice(0, 4),
      portfolioQueries: uniqueNonEmpty(
        parsed.portfolioQueries ?? fallback.portfolioQueries
      ).slice(0, 4),
      unsplashQueries: uniqueNonEmpty(
        parsed.unsplashQueries ?? fallback.unsplashQueries
      ).slice(0, 5),
      paletteQueries: uniqueNonEmpty(
        parsed.paletteQueries ?? fallback.paletteQueries
      ).slice(0, 2),
    }
  } catch {
    return fallback
  }
}

export const researchInspirationStep = createStep({
  id: "research-inspiration",
  inputSchema: z.object({
    projects: z.string(),
    visual: z.string(),
    industry: z.string(),
    directions: z.string(),
  }),
  outputSchema: z.object({
    researchSummary: z.string().describe("Trend research context for design"),
    outputLanguage: z.enum(["Spanish", "English"]),
    images: z
      .array(
        z.object({
          id: z.string(),
          url: z.string(),
          description: z.string(),
          source: z.string(),
        })
      )
      .describe("List of image references gathered"),
    colors: z.array(z.string()).describe("List of suggested hex colors"),
    paletteOptions: z
      .array(z.array(z.string()))
      .describe("Multiple possible color palettes for the moodboard"),
  }),
  execute: async ({ inputData, getInitData }) => {
    const initData = getInitData<VisualMoodboardInput>()
    const { topic, projectType, industry } = initData
    const outputLanguage = inferOutputLanguage(initData)

    try {
      const baseQuery = `${topic} ${projectType || ""} ${industry || ""}`.trim()
      const initialResearchSummary = [
        "PROJECTS",
        inputData.projects,
        "VISUAL TRENDS",
        inputData.visual,
        "INDUSTRY EXAMPLES",
        inputData.industry,
        "CREATIVE DIRECTIONS",
        inputData.directions,
      ].join("\n\n")
      const queryPlan = await buildVisualQueryPlan({
        topic,
        projectType,
        industry,
        researchSummary: initialResearchSummary,
      })

      const paletteResults = await Promise.all(
        queryPlan.paletteQueries.map((query) =>
          exa.search(query, {
            numResults: 4,
            contents: {
              text: { maxCharacters: 500 },
              extras: { imageLinks: 3 },
            },
          })
        )
      )

      const paletteReferences = paletteResults.flatMap(
        (result) => result.results
      )

      const researchSummary = [
        initialResearchSummary,
        "COLOR PALETTE REFERENCES",
        paletteReferences
          .map(
            (result) => `- ${result.title || result.url}: ${result.text || ""}`
          )
          .join("\n"),
      ].join("\n\n")

      const images: VisualMoodboardImage[] = []
      const seenUrl = new Set<string>()
      const exaQueries = uniqueNonEmpty([
        ...queryPlan.exaQueries,
        ...queryPlan.portfolioQueries,
      ])

      const exaResults = await Promise.all(
        exaQueries.map((query) =>
          exa.search(query, {
            numResults: 5,
            contents: {
              text: { maxCharacters: 120 },
              extras: { imageLinks: 4 },
            },
          })
        )
      )

      exaResults.forEach((exaResult, queryIndex) => {
        exaResult.results.forEach((result, resultIndex) => {
          if (result.image) {
            addImage(images, seenUrl, {
              id: `exa-${queryIndex}-${resultIndex}`,
              url: result.image,
              description: result.title || topic,
              source: "exa",
            })
          }

          result.extras?.imageLinks?.forEach((imageUrl, imageIndex) => {
            addImage(images, seenUrl, {
              id: `exa-link-${queryIndex}-${resultIndex}-${imageIndex}`,
              url: imageUrl,
              description: result.title || topic,
              source: "exa",
            })
          })
        })
      })

      for (const result of paletteReferences) {
        if (result.image) {
          addImage(images, seenUrl, {
            id: `palette-${images.length}`,
            url: result.image,
            description: result.title || `${topic} color palette`,
            source: "exa",
          })
        }

        result.extras?.imageLinks?.forEach((imageUrl, imageIndex) => {
          addImage(images, seenUrl, {
            id: `palette-link-${images.length}-${imageIndex}`,
            url: imageUrl,
            description: result.title || `${topic} color palette`,
            source: "exa",
          })
        })
      }

      const executeSearch = searchUnsplashImagesTool.execute
      if (executeSearch) {
        const unsplashQueries = queryPlan.unsplashQueries

        const unsplashResults = await Promise.all(
          unsplashQueries.map((query) =>
            executeSearch(
              {
                query,
                perPage: 3,
                orientation: "landscape",
                page: 1,
              },
              undefined as never
            ).catch(() => ({ success: false, images: [] }))
          )
        )

        for (const unsplashResult of unsplashResults) {
          if (
            "success" in unsplashResult &&
            unsplashResult.success &&
            "images" in unsplashResult
          ) {
            unsplashResult.images.forEach((image) => {
              addImage(images, seenUrl, {
                id: image.id,
                url: image.url,
                description: image.description || image.altDescription || topic,
                source: "unsplash",
              })
            })
          }
        }
      }

      const colorResponse = await writerAgent.generate(
        `Provide exactly 3 distinct color palette options for a ${projectType || "design"} project for the ${industry || ""} industry with topic: ${topic}.

Use the COLOR PALETTE REFERENCES and similar-company context below. Favor colors that could work as a full moodboard background, supporting surfaces, text, and 1-2 accents.

Each palette must contain exactly 6 hex color strings. Return ONLY a raw JSON array of arrays, no markdown.

Research context:
${researchSummary.slice(0, 2400)}
`
      )

      let colors: string[] = [...fallbackPalette]
      let paletteOptions: string[][] = fallbackPaletteOptions.map((palette) => [
        ...palette,
      ])
      try {
        const match = colorResponse.text.match(/\[[\s\S]*\]/)
        if (match) {
          const parsed = JSON.parse(match[0]) as unknown
          if (
            Array.isArray(parsed) &&
            parsed.every(
              (palette) =>
                Array.isArray(palette) &&
                palette.every((value) => typeof value === "string")
            )
          ) {
            const parsedPalettes = parsed
              .map((palette) =>
                palette
                  .map((value) => value.trim())
                  .filter((value) => /^#[0-9a-f]{6}$/i.test(value))
                  .slice(0, 6)
              )
              .filter((palette) => palette.length >= 4)
              .slice(0, 3)

            if (parsedPalettes.length > 0) {
              paletteOptions = parsedPalettes
              colors = parsedPalettes[0]
            }
          }
        }
      } catch {
        // Use the default palette when the model returns non-JSON text.
      }

      return {
        researchSummary,
        outputLanguage,
        images: images.slice(0, 16),
        colors,
        paletteOptions,
      }
    } catch (error) {
      console.error("[researchInspirationStep] Error:", error)
      return {
        researchSummary: "",
        outputLanguage,
        images: [],
        colors: [...fallbackPalette],
        paletteOptions: fallbackPaletteOptions.map((palette) => [...palette]),
      }
    }
  },
})
