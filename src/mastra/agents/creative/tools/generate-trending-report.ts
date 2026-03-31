import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import {
  projectExamplesAgent,
  visualInspirationAgent,
  industryShowcaseAgent,
  creativeDirectionsAgent,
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
}

interface ImageForPdf {
  id: string
  url: string
  caption: string
  photographer: string
  photographerUrl: string
  color: string
  placement: string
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

      // Step 1: Run all 4 inspiration agents in parallel
      const [projectsResult, visualResult, industryResult, directionsResult] =
        await Promise.all([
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
        ])

      // Step 2: Search for inspiration images
      let availableImages: ImageData[] = []

      if (searchUnsplashImagesTool?.execute) {
        // Build short English queries — Unsplash does AND matching, so long queries return few results
        // Strategy: run multiple short queries (max 2-3 words each) and merge results
        const queries: string[] = []
        const topicLower = topic.toLowerCase()
        const allContext = `${topic} ${projectType || ""} ${industry || ""}`.toLowerCase()

        if (/logo|marca|brand|isotipo|logotipo/.test(allContext)) queries.push("logo design")
        if (/mecáni|mechanic|taller|carro|vehicul|automotri|automotive/.test(allContext)) queries.push("car mechanic", "automotive workshop")
        if (/domicilio|home service|móvil|movil/.test(allContext)) queries.push("mobile service")
        if (/comida|food|restauran/.test(allContext)) queries.push("restaurant food")
        if (/salud|health|médico|medical/.test(allContext)) queries.push("healthcare")
        if (/moda|fashion|ropa|clothing/.test(allContext)) queries.push("fashion design")
        if (/tecnolog|tech|software/.test(allContext)) queries.push("technology")
        if (/web|landing|sitio/.test(allContext)) queries.push("website design")
        if (/app\b/.test(allContext)) queries.push("mobile app")
        if (/packaging|empaque/.test(allContext)) queries.push("packaging design")
        if (queries.length === 0) queries.push("design inspiration", "branding")

        const orientation = projectType?.toLowerCase().includes("mobile")
          ? ("portrait" as const)
          : ("landscape" as const)

        // Run up to 3 queries in parallel, 4 images each, to get variety
        const searchQueries = queries.slice(0, 3)
        console.log(`[trending-report] Unsplash queries: ${JSON.stringify(searchQueries)}`)

        const searchResults = await Promise.all(
          searchQueries.map((q) =>
            searchUnsplashImagesTool.execute!(
              { query: q, perPage: 4, orientation },
              context
            )
          )
        )

        // Merge results, deduplicating by id
        const seenIds = new Set<string>()
        for (const result of searchResults) {
          if (
            "success" in result &&
            result.success &&
            "images" in result
          ) {
            for (const img of result.images) {
              if (!seenIds.has(img.id)) {
                seenIds.add(img.id)
                availableImages.push(img)
              }
            }
          }
        }

        console.log(`[trending-report] Total unique images from Unsplash: ${availableImages.length}`)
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
        console.warn("[trending-report] Writer produced no structured content — using raw research as fallback")
        subtitles = ["Proyectos Inspiradores", "Tendencias Visuales", "Ejemplos del Sector", "Direcciones Creativas"]
        contents = [
          projectsResult.text.slice(0, 800),
          visualResult.text.slice(0, 800),
          industryResult.text.slice(0, 800),
          directionsResult.text.slice(0, 800),
        ]
      }

      console.log(`[trending-report] Available images: ${availableImages.length}`)

      // Step 4: Prepare images for PDF — use available images directly
      const imagesForPdf: ImageForPdf[] = availableImages
        .slice(0, 6)
        .map((imgData: ImageData) => ({
          id: imgData.id,
          // Force PNG format — PDFKit has known issues with CMYK and progressive JPEGs
          url: imgData.url + (imgData.url.includes("?") ? "&" : "?") + "fm=png&w=800",
          caption: imgData.description || imgData.altDescription || "",
          photographer: imgData.photographer,
          photographerUrl: imgData.photographerUrl,
          color: imgData.color,
          placement: "",
        }))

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
