import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import { PDFDocument } from "pdf-lib"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getErrorMessage } from "../utils"

export const pdfMergerTool = createTool({
  id: "pdf-merger",
  requireApproval: false,
  description: `Merge multiple PDF files into a single PDF.

Examples:
- Merge PDFs: { files: ["doc1.pdf", "doc2.pdf", "doc3.pdf"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(2)
      .describe("Array of PDF file paths to merge (must be at least 2)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async ({ files }, context: ToolExecutionContext) => {
    const fs = getFilesystem(context)

    console.log("[pdf-merger] Starting:", { files })

    for (const file of files) {
      const exists = await fs.exists(file)
      if (!exists) {
        return {
          success: false,
          outputPath: "",
          pageCount: 0,
          message: `File not found: ${file}`,
        }
      }
    }

    try {
      const mergedPdf = await PDFDocument.create()
      let totalPages = 0

      for (const file of files) {
        const buffer = (await fs.readFile(file)) as Buffer
        const pdf = await PDFDocument.load(buffer)
        const pages = await mergedPdf.copyPages(pdf, pdf.getPageIndices())
        pages.forEach((page) => mergedPdf.addPage(page))
        totalPages += pages.length
      }

      const outputBytes = await mergedPdf.save()

      const firstName = files[0].split("/").pop() || files[0]
      const ext = firstName.includes(".")
        ? `.${firstName.split(".").pop()}`
        : ".pdf"
      const baseName = firstName.replace(ext, "")
      const folder = resolveOutputFolder(context, undefined, "merged")
      const outputPath = folder
        ? `${folder}/${baseName}_merged${ext}`
        : `${baseName}_merged${ext}`

      await fs.writeFile(outputPath, outputBytes)

      return {
        success: true,
        outputPath,
        pageCount: totalPages,
        message: `Merged ${files.length} PDFs (${totalPages} pages) into ${baseName}_merged${ext}`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-merger] Error:", errorMessage)
      return {
        success: false,
        outputPath: "",
        pageCount: 0,
        message: errorMessage,
      }
    }
  },
})
