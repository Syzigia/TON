import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import { PDFDocument } from "pdf-lib"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getErrorMessage } from "../utils"

const COMPRESSION_LEVELS = ["low", "medium", "high"] as const

export const pdfCompressorTool = createTool({
  id: "pdf-compressor",
  requireApproval: false,
  description: `Compress a PDF file to reduce its size.

Compression levels:
- low: Minimal compression, best quality
- medium: Balanced compression (default)
- high: Maximum compression, lower quality

Examples:
- Compress with default settings: { inputPath: "large.pdf" }
- High compression: { inputPath: "document.pdf", level: "high" }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    level: z
      .enum(COMPRESSION_LEVELS)
      .optional()
      .default("medium")
      .describe("Compression level"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    originalSize: z.number(),
    compressedSize: z.number(),
    reduction: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, level = "medium" },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)

    console.log("[pdf-compressor] Starting:", { inputPath, level })

    const exists = await fs.exists(inputPath)
    if (!exists) {
      return {
        success: false,
        outputPath: "",
        originalSize: 0,
        compressedSize: 0,
        reduction: "0%",
        message: `File not found: ${inputPath}`,
      }
    }

    try {
      const buffer = (await fs.readFile(inputPath)) as Buffer
      const originalSize = buffer.length

      const compressionSettings = {
        low: { compressObjects: false },
        medium: { compressObjects: true },
        high: { compressObjects: true },
      }

      const settings = compressionSettings[level]

      const pdf = await PDFDocument.load(buffer)

      // Re-serialize the PDF through a fresh document to strip unused objects
      const compressedPdf = await PDFDocument.create()
      const pages = await compressedPdf.copyPages(pdf, pdf.getPageIndices())
      pages.forEach((page) => compressedPdf.addPage(page))

      const compressedBytes = await compressedPdf.save({
        useObjectStreams: settings.compressObjects,
      })

      const compressedSize = compressedBytes.length
      const reductionPct = (
        ((originalSize - compressedSize) / originalSize) *
        100
      ).toFixed(1)

      const fileName = inputPath.split("/").pop() || inputPath
      const ext = fileName.includes(".")
        ? `.${fileName.split(".").pop()}`
        : ".pdf"
      const baseName = fileName.replace(ext, "")
      const folder = resolveOutputFolder(context, undefined, "compressed")
      const outputPath = folder
        ? `${folder}/${baseName}_compressed${ext}`
        : `${baseName}_compressed${ext}`

      await fs.writeFile(outputPath, compressedBytes)

      return {
        success: true,
        outputPath,
        originalSize,
        compressedSize,
        reduction: `${reductionPct}%`,
        message: `Compressed ${fileName}: ${(originalSize / 1024 / 1024).toFixed(2)}MB → ${(compressedSize / 1024 / 1024).toFixed(2)}MB (${reductionPct}% reduction)`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-compressor] Error:", errorMessage)
      return {
        success: false,
        outputPath: "",
        originalSize: 0,
        compressedSize: 0,
        reduction: "0%",
        message: errorMessage,
      }
    }
  },
})
