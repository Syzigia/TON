import { createWorkflow } from "@mastra/core/workflows"
import z from "zod"
import { searchTrending } from "../trending-research/workflow"
import { generateWriteStep } from "./steps/generate-write"
import { finalizeReportInputStep } from "./steps/finalize-report-input"
import { generatePDFStep } from "./steps/generate-pdf"
import { searchImageCandidatesStep } from "./steps/search-image-candidates"

export const trendingResearchReportWorkflow = createWorkflow({
  id: "trending-research-report",
  inputSchema: z.object({
    topic: z.string().describe("The topic to research"),
    projectType: z.string().optional().describe("Type of design project"),
    industry: z.string().optional().describe("Client industry"),
    goals: z.string().optional().describe("Project goals"),
    targetAudience: z.string().optional().describe("Target audience"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    topic: z.string(),
    subtitles: z.array(z.string()),
    contents: z.array(z.string()),
    pdfPath: z.string().optional(),
    error: z.string().optional(),
  }),
})
  .then(searchTrending)
  .parallel([generateWriteStep, searchImageCandidatesStep])
  .then(finalizeReportInputStep)
  .then(generatePDFStep)
  .commit()
