import { createTool, type ToolExecutionContext } from "@mastra/core/tools"
import { z } from "zod"

export const generateTrendingReportTool = createTool({
  id: "generate-trending-report",
  description: `Generates a comprehensive design inspiration report on a given topic and creates a PDF with visual references.
    
This tool:
1. Researches the topic across 4 dimensions in parallel: projects, visual inspiration, industry examples, and creative directions
2. Searches for relevant inspiration images on Exa and Unsplash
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
  execute: async (input, context?: ToolExecutionContext) => {
    try {
      let mastra = context?.mastra
      if (!mastra) {
        mastra = (await import("../../../index")).mastra
      }
      if (!mastra) {
        return {
          success: false,
          topic: input.topic,
          subtitles: [],
          contents: [],
          error: "Mastra instance not available in tool context or globally.",
        }
      }

      const workflow = mastra.getWorkflow("trendingResearchReportWorkflow")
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
          topic: input.topic,
          subtitles: [],
          contents: [],
          error: workflowResult.error.message,
        }
      }

      return {
        success: false,
        topic: input.topic,
        subtitles: [],
        contents: [],
        error: `Unexpected workflow status: ${workflowResult.status}`,
      }
    } catch (error) {
      return {
        success: false,
        topic: input.topic,
        subtitles: [],
        contents: [],
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
