import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { generatePdfTool } from "../../../tools/generate-pdf"

export const generatePDFStep = createStep({
  id: "generate-pdf",
  inputSchema: z.object({
    topic: z.string(),
    subtitles: z.array(z.string()),
    contents: z.array(z.string()),
    images: z.array(
      z.object({
        id: z.string(),
        url: z.string(),
        caption: z.string(),
        photographer: z.string(),
        photographerUrl: z.string(),
        color: z.string(),
        placement: z.string(),
        source: z.enum(["unsplash", "exa"]),
      })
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
  execute: async ({ inputData, requestContext }) => {
    try {
      const safeTopic = inputData.topic.replace(/[^a-zA-Z0-9-_]/g, "-")
      const executePdf = generatePdfTool.execute
      if (!executePdf) {
        return {
          success: false,
          topic: inputData.topic,
          subtitles: inputData.subtitles,
          contents: inputData.contents,
          error: "PDF generation tool is not available",
        }
      }

      const pdfResult = await executePdf(
        {
          filename: `inspiracion-${safeTopic}`,
          title: `Reporte de Inspiración: ${inputData.topic}`,
          subtitles: inputData.subtitles,
          contents: inputData.contents,
          images: inputData.images,
        },
        { requestContext }
      )

      if ("error" in pdfResult && !("success" in pdfResult)) {
        return {
          success: false,
          topic: inputData.topic,
          subtitles: inputData.subtitles,
          contents: inputData.contents,
          error: String(pdfResult.error),
        }
      }

      if (!pdfResult.success) {
        return {
          success: false,
          topic: inputData.topic,
          subtitles: inputData.subtitles,
          contents: inputData.contents,
          error: pdfResult.error ?? "PDF generation failed",
        }
      }

      return {
        success: true,
        topic: inputData.topic,
        subtitles: inputData.subtitles,
        contents: inputData.contents,
        pdfPath: pdfResult.filePath,
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error)
      return {
        success: false,
        topic: inputData.topic,
        subtitles: inputData.subtitles,
        contents: inputData.contents,
        error: errorMessage,
      }
    }
  },
})
