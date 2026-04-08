import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { writerAgent } from "../agent"

export const generateWriteStep = createStep({
  id: "generate-write",
  inputSchema: z.object({
    topic: z.string().optional(),
    projectType: z.string().optional(),
    industryName: z.string().optional(),
    goals: z.string().optional(),
    targetAudience: z.string().optional(),
    projects: z.string(),
    visual: z.string(),
    industry: z.string(),
    directions: z.string(),
  }),
  outputSchema: z.object({
    topic: z.string(),
    projectType: z.string().optional(),
    industry: z.string().optional(),
    projects: z.string(),
    visual: z.string(),
    subtitles: z.array(z.string()),
    contents: z.array(z.string()),
  }),
  execute: async ({ inputData, getInitData }) => {
    const initData = getInitData<{
      topic: string
      projectType?: string
      industry?: string
      goals?: string
      targetAudience?: string
    }>()
    const topic = initData.topic

    const contextStr = [
      topic,
      initData.projectType ? `tipo de proyecto: ${initData.projectType}` : "",
      initData.industry ? `industria: ${initData.industry}` : "",
      initData.goals ? `objetivo: ${initData.goals}` : "",
      initData.targetAudience ? `audiencia: ${initData.targetAudience}` : "",
    ]
      .filter(Boolean)
      .join(", ")

    const prompt = `
        Eres un curador de inspiración creativa. Vas a sintetizar investigación de diseño en un documento inspirador.

        CONTEXTO DEL PROYECTO:
        ${contextStr}

        --- FUENTE 1: PROYECTOS INSPIRADORES ---
        ${inputData.projects}

        --- FUENTE 2: INSPIRACIÓN VISUAL ---
        ${inputData.visual}

        --- FUENTE 3: EJEMPLOS DEL SECTOR ---
        ${inputData.industry}

        --- FUENTE 4: DIRECCIONES CREATIVAS ---
        ${inputData.directions}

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

        Responde ÚNICAMENTE con JSON válido, sin backticks ni texto extra:

        {
        "subtitles": ["Título sección 1", "Título sección 2", ...],
        "contents": ["Contenido redactado sección 1...", "Contenido redactado sección 2...", ...]
        }
        `.trim()

    const result = await writerAgent.generate(prompt)

    try {
      const jsonMatch = result.text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          subtitles?: string[]
          contents?: string[]
        }

        if (
          Array.isArray(parsed.subtitles) &&
          parsed.subtitles.length > 0 &&
          Array.isArray(parsed.contents) &&
          parsed.contents.length > 0
        ) {
          return {
            topic,
            projectType: initData.projectType,
            industry: initData.industry,
            projects: inputData.projects,
            visual: inputData.visual,
            subtitles: parsed.subtitles,
            contents: parsed.contents,
          }
        }
      }
    } catch (error) {
      console.error(
        "[trending-report] Failed to parse writer response:",
        error instanceof Error ? error.message : String(error)
      )
    }

    return {
      topic,
      projectType: initData.projectType,
      industry: initData.industry,
      projects: inputData.projects,
      visual: inputData.visual,
      subtitles: [
        "Proyectos Inspiradores",
        "Tendencias Visuales",
        "Ejemplos del Sector",
        "Direcciones Creativas",
      ],
      contents: [
        inputData.projects.slice(0, 800),
        inputData.visual.slice(0, 800),
        inputData.industry.slice(0, 800),
        inputData.directions.slice(0, 800),
      ],
    }
  },
})
