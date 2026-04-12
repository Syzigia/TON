import { createTool, type ToolExecutionContext } from "@mastra/core/tools"
import { z } from "zod"

export const generateVisualMoodboardTool = createTool({
  id: "generate-visual-moodboard",
  description: `Generates a visual moodboard for a given project, leveraging research from Exa and Unsplash, and then uses a coding agent to create an aesthetic HTML/CSS layout which is rendered to PDF using Puppeteer.`,
  inputSchema: z.object({
    topic: z.string().min(1).describe("The core topic or idea of the project"),
    projectType: z
      .string()
      .optional()
      .describe("Type of project: web, mobile app, branding, etc."),
    industry: z.string().optional().describe("Client's industry or field"),
    outputLanguage: z
      .enum(["Spanish", "English"])
      .optional()
      .describe("Language to use for all visible text in the moodboard"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    pdfPath: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async (input, context?: ToolExecutionContext) => {
    try {
      let mastra = context?.mastra
      if (!mastra) {
        mastra = (await import("../../../index")).mastra
      }
      if (!mastra) {
        return {
          success: false,
          error: "Mastra instance not available in tool context or globally.",
        }
      }

      const workflow = mastra.getWorkflow("visualMoodboardWorkflow")
      const run = await workflow.createRun()
      const workflowResult = await run.start({
        inputData: input,
        requestContext: context?.requestContext,
      })

      if (workflowResult.status === "success") {
        return workflowResult.result
      }

      if (workflowResult.status === "failed") {
        return {
          success: false,
          error: workflowResult.error?.message || "Unknown error occurred",
        }
      }

      return {
        success: false,
        error: `Unexpected workflow status: ${workflowResult.status}`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
