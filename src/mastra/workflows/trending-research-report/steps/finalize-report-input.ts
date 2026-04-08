import { createStep } from "@mastra/core/workflows"
import z from "zod"

const imageForPdfSchema = z.object({
  id: z.string(),
  url: z.string(),
  caption: z.string(),
  photographer: z.string(),
  photographerUrl: z.string(),
  color: z.string(),
  placement: z.string(),
  source: z.enum(["unsplash", "exa"]),
})

export const finalizeReportInputStep = createStep({
  id: "finalize-report-input",
  inputSchema: z.object({
    "generate-write": z.object({
      topic: z.string(),
      subtitles: z.array(z.string()),
      contents: z.array(z.string()),
    }),
    "search-image-candidates": z.object({
      images: z.array(imageForPdfSchema),
    }),
  }),
  outputSchema: z.object({
    topic: z.string(),
    subtitles: z.array(z.string()),
    contents: z.array(z.string()),
    images: z.array(imageForPdfSchema),
  }),
  execute: async ({ inputData }) => {
    return {
      topic: inputData["generate-write"].topic,
      subtitles: inputData["generate-write"].subtitles,
      contents: inputData["generate-write"].contents,
      images: inputData["search-image-candidates"].images,
    }
  },
})
