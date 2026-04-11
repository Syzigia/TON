import { createWorkflow } from "@mastra/core/workflows"
import z from "zod"

import { templateStyleIds } from "./templates/template-styles"

import { selectReferenceStylesStep } from "./steps/select-reference-styles"
import { generateManualSpecStep } from "./steps/generate-manual-spec"
import { renderPhotoStudioDocumentStep } from "./steps/render-photo-studio-document"

export const brandManualWorkflow = createWorkflow({
  id: "brand-manual",
  inputSchema: z.object({
    brandName: z.string(),
    brandDescription: z.string(),
    brandTone: z.string(),
    logoPath: z.string(),
    logoAnalysis: z.object({
      format: z.string(),
      width: z.number().nullable(),
      height: z.number().nullable(),
      colors: z.array(z.string()),
      notes: z.array(z.string()),
    }),
    palette: z.object({
      primary: z.array(z.string()).min(1).max(3),
      secondary: z.array(z.string()).min(1).max(3),
      accent: z.array(z.string()).min(1).max(2),
    }),
    documentName: z.string(),
    templateStyle: z.enum(templateStyleIds).default("pitch-deck"),
    pageCount: z.number().int().min(3).max(12),
    outputLanguage: z.string().optional(),
    warnings: z.array(z.string()),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    documentId: z.string(),
    documentName: z.string(),
    outputPath: z.string(),
    editorUrl: z.string(),
    pageCount: z.number(),
    pageTitles: z.array(z.string()),
    referenceIds: z.array(z.string()),
    warnings: z.array(z.string()),
    error: z.string().optional(),
  }),
})
  .then(selectReferenceStylesStep)
  .then(generateManualSpecStep)
  .then(renderPhotoStudioDocumentStep)
  .commit()
