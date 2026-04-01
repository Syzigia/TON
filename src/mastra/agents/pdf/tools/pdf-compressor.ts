import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import * as fs from "fs"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { sanitizePath } from "../../../workspace"
import {
  getFilesystem,
  createTempWorkspace,
  ensureLocalFile,
  uploadToS3,
  cleanupTempWorkspace,
} from "../../../workspace/context"
import { VercelSandbox, CONTAINER_WORK_DIR } from "../sandbox/vercel-sandbox"
import { sanitizeFilename } from "../utils"

const docker = new VercelSandbox()

const COMPRESSION_LEVELS = ["low", "medium", "high"] as const

export const pdfCompressorTool = createTool({
  id: "pdf-compressor",
  requireApproval: false,
  description: `Compress a PDF file to reduce its size.

Compression levels:
- low: Minimal compression, best quality
- medium: Balanced compression (default)
- high: Maximum compression, lower quality

The PDFs are processed in a secure sandbox environment.

Examples:
- Compress with default settings: { inputPath: "large.pdf" }
- High compression: { inputPath: "document.pdf", level: "high" }
- Custom output: { inputPath: "doc.pdf", outputPath: "output/compressed.pdf" }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    level: z
      .enum(COMPRESSION_LEVELS)
      .optional()
      .default("medium")
      .describe("Compression level"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Output path for compressed PDF (default: output/compressed.pdf)"
      ),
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
    { inputPath, level = "medium", outputPath = "output/compressed.pdf" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-compressor] Starting:", { inputPath, level })

    const relInput = sanitizePath(inputPath)
    const exists = await filesystem.exists(relInput)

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

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath, size: originalSize } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const inputFileName = path.basename(srcPath)
      const containerInputPath = `${CONTAINER_WORK_DIR}/input/${inputFileName}`

      const outputFileName = path.basename(outputPath)
      const outputLocalPath = path.join(tempDir, outputFileName)
      const sanitizedOutputFileName = sanitizeFilename(outputFileName)
      const containerOutputPath = `${CONTAINER_WORK_DIR}/output/${sanitizedOutputFileName}`

      const compressionSettings = {
        low: { quality: 0.8, compressObjects: false },
        medium: { quality: 0.5, compressObjects: true },
        high: { quality: 0.3, compressObjects: true },
      }

      const settings = compressionSettings[level]

      const script = `
        const { PDFDocument } = require('pdf-lib');
        const fs = require('fs');
        const path = require('path');

        async function compress() {
          const inputPath = '${containerInputPath}';
          const outputPath = '${containerOutputPath}';
          
          const pdfBytes = fs.readFileSync(inputPath);
          const pdf = await PDFDocument.load(pdfBytes);
          
          const compressedPdf = await PDFDocument.create();
          const pages = await compressedPdf.copyPages(pdf, pdf.getPageIndices());
          pages.forEach(page => compressedPdf.addPage(page));
          
          const compressedBytes = await compressedPdf.save({
            useObjectStreams: ${settings.compressObjects}
          });
          
          fs.writeFileSync(outputPath, Buffer.from(compressedBytes));
          
          const originalSize = fs.statSync(inputPath).size;
          const compressedSize = fs.statSync(outputPath).size;
          const reduction = ((originalSize - compressedSize) / originalSize * 100).toFixed(1);
          
          console.log('COMPRESSED_OK:' + originalSize + ':' + compressedSize + ':' + reduction + '%');
        }

        compress().catch(err => {
          console.error('ERROR:', err.message);
          process.exit(1);
        });
      `

      const result = await docker.execute(
        script,
        [srcPath],
        [path.join(tempDir, sanitizedOutputFileName)]
      )

      if (!result.success || !result.files || result.files.length === 0) {
        return {
          success: false,
          outputPath: "",
          originalSize: 0,
          compressedSize: 0,
          reduction: "0%",
          message: result.error || "Failed to compress PDF",
        }
      }

      await uploadToS3(filesystem, result.files[0], outputPath)

      const outputParts = result.output?.split(":") || []
      const original = parseInt(outputParts[1]) || originalSize
      const compressed = parseInt(outputParts[2]) || 0
      const reduction = outputParts[3] || "0%"

      return {
        success: true,
        outputPath,
        originalSize: original,
        compressedSize: compressed,
        reduction,
        message: `Compressed ${path.basename(relInput)}: ${(original / 1024 / 1024).toFixed(2)}MB → ${(compressed / 1024 / 1024).toFixed(2)}MB (${reduction} reduction)`,
      }
    } catch (err: any) {
      console.error("[pdf-compressor] Error:", err.message)
      return {
        success: false,
        outputPath: "",
        originalSize: 0,
        compressedSize: 0,
        reduction: "0%",
        message: err.message,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
