import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { writerAgent } from "../agent"

const generatedReportSectionsSchema = z.object({
  subtitles: z.array(z.string()).min(1).max(6),
  contents: z.array(z.string()).min(1).max(6),
})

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

    const contextStr = [
      initData.topic,
      initData.projectType ? `tipo de proyecto: ${initData.projectType}` : "",
      initData.industry ? `industria: ${initData.industry}` : "",
      initData.goals ? `objetivo: ${initData.goals}` : "",
      initData.targetAudience ? `audiencia: ${initData.targetAudience}` : "",
    ]
      .filter(Boolean)
      .join(", ")

    const prompt = `
Eres un curador de inspiracion creativa. Vas a sintetizar investigacion de diseno en un documento inspirador.

CONTEXTO DEL PROYECTO:
${contextStr}

--- FUENTE 1: PROYECTOS INSPIRADORES ---
${inputData.projects}

--- FUENTE 2: INSPIRACION VISUAL ---
${inputData.visual}

--- FUENTE 3: EJEMPLOS DEL SECTOR ---
${inputData.industry}

--- FUENTE 4: DIRECCIONES CREATIVAS ---
${inputData.directions}

TU TAREA:
Crea entre 4 y 6 secciones que organicen esta inspiracion de forma util para un disenador.

Cada seccion debe:
- Tener un titulo atractivo que invite a leer
- Explicar de forma coloquial y entusiasta lo encontrado
- Conectar la inspiracion con el contexto del proyecto
- Sugerir aplicaciones practicas
- Mantener un tono conversacional, como compartir hallazgos con un colega

IMPORTANTE:
- No copies frases textualmente de las fuentes
- Usa la informacion para escribir contenido nuevo
- Enfocate en ideas practicas y aplicables
- Ayuda al disenador a ver posibilidades, no solo datos
- Manten secciones sustanciales, con 3 a 4 oraciones minimo
    `.trim()

    const result = await writerAgent.generate(prompt, {
      structuredOutput: { schema: generatedReportSectionsSchema },
    })
    const output = await result.object

    return {
      topic: initData.topic,
      subtitles: output.subtitles,
      contents: output.contents,
    }
  },
})
