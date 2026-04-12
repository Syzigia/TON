import { createWorkflow } from "@mastra/core/workflows"
import z from "zod"
import { searchTrending } from "../trending-research/workflow"
import { researchInspirationStep } from "./steps/research-inspiration"
import { iterativeDesignStep } from "./steps/iterative-design"
import { puppeteerExportStep } from "./steps/puppeteer-export"

export const visualMoodboardWorkflow = createWorkflow({
  id: "visual-moodboard",
  inputSchema: z.object({
    topic: z.string().describe("The topic to research"),
    projectType: z.string().optional().describe("Type of design project"),
    industry: z.string().optional().describe("Client industry"),
    outputLanguage: z
      .enum(["Spanish", "English"])
      .optional()
      .describe("Language to use for all visible text"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    pdfPath: z.string().optional(),
    error: z.string().optional(),
  }),
})
  .then(searchTrending)
  .then(researchInspirationStep)
  .then(iterativeDesignStep)
  .then(puppeteerExportStep)
  .commit()
