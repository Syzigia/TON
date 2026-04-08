import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import { PDFDocument } from "pdf-lib"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getErrorMessage } from "../utils"

export const pdfSplitterTool = createTool({
  id: "pdf-splitter",
  requireApproval: false,
  description: `Split a PDF into individual pages. Each page becomes its own separate PDF file.

If no pages or splitRanges are specified, ALL pages are split into individual PDFs.

You can optionally limit which pages to split:
- Single page: pages: [5] → produces 1 PDF
- Multiple pages: pages: [1, 3, 5] → produces 3 PDFs
- Ranges: splitRanges: [{ start: 1, end: 3 }] → produces 3 PDFs (one per page)

Examples:
- Split ALL pages: { inputPath: "document.pdf" }
- Split specific pages: { inputPath: "doc.pdf", pages: [1, 3, 5] }
- Split a range: { inputPath: "doc.pdf", splitRanges: [{ start: 1, end: 10 }] }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    pages: z
      .array(z.number().positive())
      .optional()
      .describe("Specific page numbers to extract (1-indexed)"),
    splitRanges: z
      .array(
        z.object({
          start: z.number().positive(),
          end: z.number().positive(),
        })
      )
      .optional()
      .describe("Page ranges to extract (start and end are inclusive)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputFiles: z.array(z.string()),
    message: z.string(),
  }),
  execute: async (
    { inputPath, pages, splitRanges },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)

    console.log("[pdf-splitter] Starting:", { inputPath, pages, splitRanges })

    const exists = await fs.exists(inputPath)
    if (!exists) {
      return {
        success: false,
        outputFiles: [],
        message: `File not found: ${inputPath}`,
      }
    }

    try {
      const buffer = (await fs.readFile(inputPath)) as Buffer
      const pdf = await PDFDocument.load(buffer)
      const totalPages = pdf.getPageCount()

      // Collect all page indices (0-indexed)
      // If neither pages nor splitRanges is specified, split ALL pages
      const allPages = new Set<number>()

      if (pages && pages.length > 0) {
        for (const p of pages) {
          if (p >= 1 && p <= totalPages) allPages.add(p - 1)
        }
      } else if (splitRanges && splitRanges.length > 0) {
        for (const range of splitRanges) {
          for (let i = range.start; i <= range.end && i <= totalPages; i++) {
            allPages.add(i - 1)
          }
        }
      } else {
        // Default: all pages
        for (let i = 0; i < totalPages; i++) {
          allPages.add(i)
        }
      }

      const sortedPages = Array.from(allPages).sort((a, b) => a - b)

      if (sortedPages.length === 0) {
        return {
          success: false,
          outputFiles: [],
          message: "No valid pages found in the specified range",
        }
      }

      const fileName = inputPath.split("/").pop() || inputPath
      const ext = fileName.includes(".")
        ? `.${fileName.split(".").pop()}`
        : ".pdf"
      const baseName = fileName.replace(ext, "")
      const folder = resolveOutputFolder(context, undefined, "split")

      // Create one PDF per page
      const outputFiles: string[] = []

      for (const pageIndex of sortedPages) {
        const singlePagePdf = await PDFDocument.create()
        const [copiedPage] = await singlePagePdf.copyPages(pdf, [pageIndex])
        singlePagePdf.addPage(copiedPage)

        const pageBytes = await singlePagePdf.save()
        const pageNum = pageIndex + 1
        const outputPath = folder
          ? `${folder}/${baseName}_page${pageNum}${ext}`
          : `${baseName}_page${pageNum}${ext}`

        await fs.writeFile(outputPath, pageBytes)
        outputFiles.push(outputPath)
      }

      return {
        success: true,
        outputFiles,
        message: `Split ${sortedPages.length} page(s) from ${fileName} into individual PDFs`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-splitter] Error:", errorMessage)
      return {
        success: false,
        outputFiles: [],
        message: errorMessage,
      }
    }
  },
})
