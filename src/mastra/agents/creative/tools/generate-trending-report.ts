import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import {
  projectExamplesAgent,
  visualInspirationAgent,
  industryShowcaseAgent,
  creativeDirectionsAgent,
  exa,
} from "../../../workflows/trending-research/agent"
import { writerAgent } from "../../../workflows/trending-research-report/agent"
import { generatePdfTool } from "../../../tools/generate-pdf"
import { searchUnsplashImagesTool } from "../../../tools/search-unsplash-images"

interface ImageData {
  id: string
  url: string
  description: string | null
  altDescription: string | null
  photographer: string
  photographerUrl: string
  color: string
  source: "unsplash" | "exa"
}

interface ImageForPdf {
  id: string
  url: string
  caption: string
  photographer: string
  photographerUrl: string
  color: string
  placement: string
  source: "unsplash" | "exa"
}

/**
 * Search Exa for images related to the topic.
 * Returns image URLs from result.image and extras.imageLinks.
 */
async function searchExaImages(
  topic: string,
  projectType?: string,
  industry?: string
): Promise<ImageData[]> {
  try {
    // Build 2-3 focused search queries for images
    const queries: string[] = []
    const base = `${topic} ${projectType || ""} ${industry || ""}`.trim()
    queries.push(`${base} design examples`)
    queries.push(`${base} branding inspiration`)
    if (industry) queries.push(`${industry} design portfolio`)

    console.log(
      `[trending-report] Exa image queries: ${JSON.stringify(queries.slice(0, 3))}`
    )

    const results = await Promise.all(
      queries.slice(0, 3).map((q) =>
        exa
          .search(q, {
            numResults: 4,
            contents: {
              text: { maxCharacters: 100 },
              extras: { imageLinks: 3 },
            },
          })
          .catch((err) => {
            console.warn(
              `[trending-report] Exa image search failed for "${q}":`,
              err.message
            )
            return { results: [] as any[] }
          })
      )
    )

    const images: ImageData[] = []
    const seenUrls = new Set<string>()

    for (const response of results) {
      for (const result of response.results) {
        // Collect the representative image of the page
        if (result.image && !seenUrls.has(result.image)) {
          seenUrls.add(result.image)
          images.push({
            id: `exa-${seenUrls.size}`,
            url: result.image,
            description: result.title ?? null,
            altDescription: null,
            photographer: new URL(result.url).hostname.replace("www.", ""),
            photographerUrl: result.url,
            color: "#000000",
            source: "exa",
          })
        }

        // Collect image links extracted from the page content
        const imageLinks = (result as any).extras?.imageLinks ?? []
        for (const imgUrl of imageLinks) {
          if (imgUrl && !seenUrls.has(imgUrl) && isValidImageUrl(imgUrl)) {
            seenUrls.add(imgUrl)
            images.push({
              id: `exa-link-${seenUrls.size}`,
              url: imgUrl,
              description: result.title ?? null,
              altDescription: null,
              photographer: new URL(result.url).hostname.replace("www.", ""),
              photographerUrl: result.url,
              color: "#000000",
              source: "exa",
            })
          }
        }
      }
    }

    console.log(`[trending-report] Exa found ${images.length} unique images`)
    return images
  } catch (error) {
    console.error("[trending-report] Exa image search error:", error)
    return []
  }
}

/**
 * Validate that a URL looks like a usable image (not SVG, not tiny icon, not data URI).
 */
function isValidImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.toLowerCase()
    // Reject SVGs (PDFKit can't handle them), data URIs, and common icon patterns
    if (
      path.endsWith(".svg") ||
      path.endsWith(".ico") ||
      path.endsWith(".webp")
    )
      return false
    if (url.startsWith("data:")) return false
    // Reject very small images (likely icons/favicons) based on URL hints
    if (/favicon|icon|logo.*16|logo.*32|sprite/i.test(url)) return false
    return true
  } catch {
    return false
  }
}

export const generateTrendingReportTool = createTool({
  id: "generate-trending-report",
  description: `Generates a comprehensive design inspiration report on a given topic and creates a PDF with visual references.
    
This tool:
1. Researches the topic across 4 dimensions in parallel: projects, visual inspiration, industry examples, and creative directions
2. Searches for relevant inspiration images on Unsplash
3. Writes structured content with 3-6 sections
4. Generates a PDF report with integrated images and saves it to the workspace in the reports/ folder

Returns the report content and PDF file path.`,
  inputSchema: z.object({
    topic: z
      .string()
      .min(1)
      .describe("The topic to research and generate a report about"),
    projectType: z
      .string()
      .optional()
      .describe(
        "Type of project: web, mobile app, branding, packaging, illustration, etc."
      ),
    industry: z
      .string()
      .optional()
      .describe(
        "Client's industry: fintech, healthcare, fashion, food, education, etc."
      ),
    goals: z
      .string()
      .optional()
      .describe(
        "Project goals: simplify onboarding, increase conversions, modernize brand, etc."
      ),
    targetAudience: z
      .string()
      .optional()
      .describe(
        "Target audience: young professionals, Gen Z, seniors, B2B, etc."
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    topic: z.string(),
    subtitles: z.array(z.string()),
    contents: z.array(z.string()),
    pdfPath: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async (
    { topic, projectType, industry, goals, targetAudience },
    context
  ) => {
    try {
      // Build contextual search prompts based on available info
      const contextStr = [
        topic,
        projectType ? `tipo de proyecto: ${projectType}` : "",
        industry ? `industria: ${industry}` : "",
        goals ? `objetivo: ${goals}` : "",
        targetAudience ? `audiencia: ${targetAudience}` : "",
      ]
        .filter(Boolean)
        .join(", ")

      // Step 1: Run all 4 inspiration agents in parallel + Exa image search
      const [
        projectsResult,
        visualResult,
        industryResult,
        directionsResult,
        exaImages,
      ] = await Promise.all([
        projectExamplesAgent.generate(
          `Busca proyectos de diseño inspiradores sobre "${topic}". ${projectType ? `Enfócate en ${projectType}.` : ""} ${industry ? `Prioriza ejemplos del sector ${industry}.` : ""}
          
Busca en: Behance, Dribbble, Awwwards, portfolios de diseñadores.

Presenta:
- Proyectos reales con resultados medibles
- Qué hace que cada proyecto sea especial
- Ideas prácticas que se pueden aplicar
- Enlaces o referencias cuando estén disponibles

Escribe de forma conversacional y entusiasta, como si compartieras hallazgos emocionantes con un colega diseñador.`
        ),
        visualInspirationAgent.generate(
          `Descubre tendencias visuales actuales para "${topic}". ${projectType ? `Aplica a ${projectType}.` : ""} ${targetAudience ? `Considera que la audiencia es ${targetAudience}.` : ""}
          
Busca:
- Paletas de colores que están funcionando ahora
- Combinaciones tipográficas modernas
- Estilos visuales frescos y layouts innovadores
- Elementos de UI que captan atención

Describe los elementos visuales de forma evocadora, ayudando al diseñador a visualizar las posibilidades. Sé específico pero inspirador.`
        ),
        industryShowcaseAgent.generate(
          `Investiga ejemplos del sector sobre "${topic}". ${industry ? `Enfócate específicamente en la industria ${industry}.` : "Identifica la industria más relevante y busca ejemplos de esa área."} ${goals ? `Prioriza casos que lograron ${goals}.` : ""}
          
Busca:
- Rediseños exitosos con métricas si están disponibles
- Cómo la competencia resuelve estos desafíos
- Oportunidades de diferenciación
- Convenciones de la industria (cuáles seguir, cuáles romper)

Proporciona insights accionables específicos del sector.`
        ),
        creativeDirectionsAgent.generate(
          `Propón 3-4 direcciones creativas distintas para "${topic}". ${projectType ? `Considerando que es un ${projectType}.` : ""} ${industry ? `Para el sector ${industry}.` : ""} ${goals ? `Que ayuden a lograr: ${goals}.` : ""}
          
Para cada dirección:
- Describe el concepto y la estrategia detrás
- Elementos visuales clave: colores, tipografía, estilo
- Ventajas y riesgos de cada enfoque
- Ejemplos de referencia si existen

Sé audaz y creativo. Presenta opciones que el diseñador no haya considerado. Ayúdale a ver el problema desde ángulos diferentes.`
        ),
        // Exa image search runs in parallel with the agents
        searchExaImages(topic, projectType, industry),
      ])

      // Step 2: Build image pool — Exa images (already fetched) + Unsplash as supplement
      let availableImages: ImageData[] = [...exaImages]

      if (searchUnsplashImagesTool?.execute) {
        // Use the LLM to generate contextual search queries based on the research
        // instead of the old static regex mapping
        let unsplashQueries: string[] = []

        try {
          const queryGenResult = await writerAgent.generate(
            `Based on this design research context, generate exactly 3 short English image search queries (2-3 words each) for finding relevant stock photos on Unsplash.

Topic: ${topic}
${projectType ? `Project type: ${projectType}` : ""}
${industry ? `Industry: ${industry}` : ""}

Research summary (use this to make queries specific):
- ${projectsResult.text.slice(0, 200)}
- ${visualResult.text.slice(0, 200)}

Rules:
- Each query must be 2-3 words maximum
- Focus on visual/photographic subjects, not abstract concepts
- Make them specific to THIS project, not generic
- Respond ONLY with a JSON array of strings, nothing else

Example response: ["organic coffee shop", "artisan bakery interior", "minimalist cafe branding"]`
          )

          const match = queryGenResult.text.match(/\[[\s\S]*?\]/)
          if (match) {
            const parsed = JSON.parse(match[0])
            if (Array.isArray(parsed) && parsed.length > 0) {
              unsplashQueries = parsed.slice(0, 3).map(String)
            }
          }
        } catch (e) {
          console.warn(
            "[trending-report] LLM query generation failed, using topic fallback:",
            e
          )
        }

        // Fallback: use the topic itself if LLM failed
        if (unsplashQueries.length === 0) {
          // Extract key English-friendly words from the topic
          unsplashQueries = [topic.split(" ").slice(0, 3).join(" ")]
          if (industry) unsplashQueries.push(industry)
          if (projectType) unsplashQueries.push(projectType)
        }

        const orientation = projectType?.toLowerCase().includes("mobile")
          ? ("portrait" as const)
          : ("landscape" as const)

        // Random page offset so we don't always get the same top results
        const randomPage = Math.floor(Math.random() * 5) + 1

        console.log(
          `[trending-report] Unsplash queries: ${JSON.stringify(unsplashQueries)}, page=${randomPage}`
        )

        const searchResults = await Promise.all(
          unsplashQueries.map((q) =>
            searchUnsplashImagesTool.execute!(
              { query: q, perPage: 4, orientation, page: randomPage },
              context
            )
          )
        )

        // Merge Unsplash results, deduplicating
        const seenIds = new Set<string>(availableImages.map((img) => img.id))
        const seenUrls = new Set<string>(availableImages.map((img) => img.url))
        for (const result of searchResults) {
          if ("success" in result && result.success && "images" in result) {
            for (const img of result.images) {
              if (!seenIds.has(img.id) && !seenUrls.has(img.url)) {
                seenIds.add(img.id)
                seenUrls.add(img.url)
                availableImages.push({
                  ...img,
                  source: "unsplash",
                })
              }
            }
          }
        }

        console.log(
          `[trending-report] Total images: ${availableImages.length} (Exa: ${exaImages.length}, Unsplash: ${availableImages.length - exaImages.length})`
        )
      }

      // Step 3: Generate written content using writerAgent with inspiration focus
      const writerPrompt = `
Eres un curador de inspiración creativa. Vas a sintetizar investigación de diseño en un documento inspirador.

CONTEXTO DEL PROYECTO:
${contextStr}

--- FUENTE 1: PROYECTOS INSPIRADORES ---
${projectsResult.text}

--- FUENTE 2: INSPIRACIÓN VISUAL ---
${visualResult.text}

--- FUENTE 3: EJEMPLOS DEL SECTOR ---
${industryResult.text}

--- FUENTE 4: DIRECCIONES CREATIVAS ---
${directionsResult.text}

TU TAREA:
Crea entre 4 y 6 secciones que organicen esta inspiración de forma útil para un diseñador.

Cada sección debe:
- Tener un título atractivo que invite a leer
- Explicar de forma coloquial y entusiasta lo encontrado
- Conectar la inspiración con el contexto del proyecto
- Sugerir aplicaciones prácticas
- Mantener un tono conversacional, como compartir hallazgos con un colega

IMPORTANTE:
- NO copies frases textualmente de las fuentes
- Usa la información para escribir contenido nuevo
- Enfócate en ideas prácticas y aplicables
- Ayuda al diseñador a ver posibilidades, no solo datos
- Mantén secciones sustanciales (3-4 oraciones mínimo)

Responde ÚNICAMENTE con JSON válido:

{
"subtitles": ["Título sección 1", "Título sección 2", ...],
"contents": ["Contenido redactado sección 1...", "Contenido redactado sección 2...", ...]
}
`.trim()

      const writerResult = await writerAgent.generate(writerPrompt)

      // Parse JSON response
      let subtitles: string[] = []
      let contents: string[] = []

      try {
        const jsonMatch = writerResult.text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          subtitles = parsed.subtitles || []
          contents = parsed.contents || []
        }
      } catch (parseError) {
        console.error(
          "[trending-report] Failed to parse writer response:",
          parseError
        )
        console.error(
          "[trending-report] Writer raw text (first 500 chars):",
          writerResult.text?.substring(0, 500)
        )
      }

      // Fallback: if writer failed to produce structured content, build sections from raw research
      if (subtitles.length === 0 || contents.length === 0) {
        console.warn(
          "[trending-report] Writer produced no structured content — using raw research as fallback"
        )
        subtitles = [
          "Proyectos Inspiradores",
          "Tendencias Visuales",
          "Ejemplos del Sector",
          "Direcciones Creativas",
        ]
        contents = [
          projectsResult.text.slice(0, 800),
          visualResult.text.slice(0, 800),
          industryResult.text.slice(0, 800),
          directionsResult.text.slice(0, 800),
        ]
      }

      console.log(
        `[trending-report] Available images: ${availableImages.length}`
      )

      // Step 4: Prepare images for PDF — prioritize Exa images (contextual), then Unsplash (stock)
      // Flexible target: minimum 4, up to 10 depending on availability
      const maxImages = Math.min(availableImages.length, 10)
      const imagesForPdf: ImageForPdf[] = availableImages
        .slice(0, maxImages)
        .map((imgData: ImageData) => {
          // Only apply Unsplash format params to Unsplash URLs
          const isUnsplash =
            imgData.source === "unsplash" ||
            imgData.url.includes("unsplash.com")
          const url = isUnsplash
            ? imgData.url +
              (imgData.url.includes("?") ? "&" : "?") +
              "fm=png&w=800"
            : imgData.url

          return {
            id: imgData.id,
            url,
            caption: imgData.description || imgData.altDescription || "",
            photographer: imgData.photographer,
            photographerUrl: imgData.photographerUrl,
            color: imgData.color,
            placement: "",
            source: imgData.source,
          }
        })

      console.log(`[trending-report] Images for PDF: ${imagesForPdf.length}`)
      if (imagesForPdf.length > 0) {
        imagesForPdf.forEach((img, i) => {
          console.log(
            `[trending-report] PDF image ${i}: id=${img.id}, url=${img.url?.substring(0, 60)}, photographer=${img.photographer}`
          )
        })
      }

      // Step 5: Generate PDF using the tool
      if (!generatePdfTool?.execute) {
        return {
          success: false,
          topic,
          subtitles,
          contents,
          error: "PDF generation tool is not available",
        }
      }

      const safeTopic = topic.replace(/[^a-zA-Z0-9-_]/g, "-")
      const pdfResult = await generatePdfTool.execute(
        {
          filename: `inspiracion-${safeTopic}`,
          title: `Reporte de Inspiración: ${topic}`,
          subtitles,
          contents,
          images: imagesForPdf,
        },
        context
      )

      // Handle potential validation errors
      if ("error" in pdfResult && !("success" in pdfResult)) {
        console.error("[trending-report] PDF validation error:", pdfResult)
        return {
          success: false,
          topic,
          subtitles,
          contents,
          error: String(pdfResult.error),
        }
      }

      const pdfData = pdfResult as {
        success: boolean
        filePath?: string
        error?: string
      }

      if (!pdfData.success) {
        console.error("[trending-report] PDF generation failed:", pdfData.error)
        return {
          success: false,
          topic,
          subtitles,
          contents,
          error: pdfData.error || "PDF generation failed for unknown reason",
        }
      }

      if (!pdfData.filePath) {
        console.error(
          "[trending-report] PDF succeeded but no filePath returned"
        )
        return {
          success: false,
          topic,
          subtitles,
          contents,
          error:
            "PDF generation reported success but no file path was returned",
        }
      }

      console.log(
        `[trending-report] PDF generated successfully: ${pdfData.filePath}`
      )

      return {
        success: true,
        topic,
        subtitles,
        contents,
        pdfPath: pdfData.filePath,
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error)
      return {
        success: false,
        topic,
        subtitles: [],
        contents: [],
        error: errorMessage,
      }
    }
  },
})
