import { createStep } from "@mastra/core/workflows"
import z from "zod"

import { getFilesystem, getProjectContext } from "../../../workspace/context"
import { brandManualSpecSchema } from "./generate-manual-spec"
import { referenceSelectionSchema } from "./select-reference-styles"
import { persistBrandManualDocument } from "../renderers/photo-studio-document"

export const renderPhotoStudioDocumentStep = createStep({
  id: "render-photo-studio-document",
  inputSchema: z.object({
    spec: brandManualSpecSchema,
    references: referenceSelectionSchema,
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
  execute: async ({ inputData, requestContext, getInitData }) => {
    try {
      const filesystem = getFilesystem({ requestContext })
      const projectContext = getProjectContext({ requestContext })
      const initData = getInitData<{
        brandName: string
        documentName: string
        templateStyle?: string
        logoPath: string
        logoAnalysis: {
          format: string
          width: number | null
          height: number | null
          colors: string[]
          notes: string[]
        }
        palette: {
          primary: string[]
          secondary: string[]
          accent: string[]
        }
        warnings: string[]
      }>()

      return await persistBrandManualDocument({
        filesystem,
        projectId: projectContext?.projectId ?? null,
        brandName: initData.brandName,
        documentName: initData.documentName,
        logoPath: initData.logoPath,
        palette: initData.palette,
        spec: inputData.spec,
        templateStyle: (initData.templateStyle as any) ?? "pitch-deck",
        referenceIds: inputData.references.referenceIds,
        warnings: initData.warnings,
      })
    } catch (error) {
      const initData = getInitData<{
        documentName: string
        warnings: string[]
      }>()
      return {
        success: false,
        documentId: "",
        documentName: initData.documentName,
        outputPath: "",
        editorUrl: "",
        pageCount: 0,
        pageTitles: [],
        referenceIds: inputData.references.referenceIds,
        warnings: initData.warnings,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
