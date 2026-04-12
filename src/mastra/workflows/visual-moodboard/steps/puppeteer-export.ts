import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { PuppeteerSandbox } from "../sandbox/puppeteer-sandbox"

type VisualMoodboardInput = {
  topic: string
}

export const puppeteerExportStep = createStep({
  id: "puppeteer-export",
  inputSchema: z.object({
    htmlContent: z.string(),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    pdfPath: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ inputData, getInitData, requestContext }) => {
    try {
      const { topic } = getInitData<VisualMoodboardInput>()
      const { htmlContent } = inputData

      const sandbox = new PuppeteerSandbox()
      const result = await sandbox.generatePdfFromHtml(
        htmlContent,
        `moodboard-${topic}`,
        { requestContext }
      )

      return {
        success: result.success,
        pdfPath: result.filePath,
        error: result.error,
      }
    } catch (error) {
      console.error("[puppeteerExportStep] Error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
