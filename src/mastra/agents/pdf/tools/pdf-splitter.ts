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

export const pdfSplitterTool = createTool({
  id: "pdf-splitter",
  requireApproval: false,
  description: `Extract specific pages from a PDF file.

You can specify pages as:
- Single page: pages: [5]
- Multiple pages: pages: [1, 3, 5]
- Range: pages: [1, 5] (extracts pages 1 through 5)
- Or use splitRanges for ranges: splitRanges: [{ start: 1, end: 3 }]

The PDFs are processed in a secure sandbox environment.

Examples:
- Extract single page: { inputPath: "document.pdf", pages: [5] }
- Extract multiple pages: { inputPath: "doc.pdf", pages: [1, 3, 5] }
- Extract range: { inputPath: "doc.pdf", splitRanges: [{ start: 1, end: 3 }] }`,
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
    outputFolder: z
      .string()
      .optional()
      .default("output/split")
      .describe("Output folder for extracted pages"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputFiles: z.array(z.string()),
    message: z.string(),
  }),
  execute: async (
    { inputPath, pages, splitRanges, outputFolder = "output/split" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-splitter] Starting:", { inputPath, pages, splitRanges })

    const relInput = sanitizePath(inputPath)
    const exists = await filesystem.exists(relInput)

    if (!exists) {
      return {
        success: false,
        outputFiles: [],
        message: `File not found: ${inputPath}`,
      }
    }

    if (
      (!pages || pages.length === 0) &&
      (!splitRanges || splitRanges.length === 0)
    ) {
      return {
        success: false,
        outputFiles: [],
        message: "Please specify pages or splitRanges",
      }
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const inputFileName = path.basename(srcPath)
      const containerInputPath = `${CONTAINER_WORK_DIR}/input/${inputFileName}`

      const extractPages = pages || []
      const extractRanges = splitRanges || []

      const script = `
        const { PDFDocument } = require('pdf-lib');
        const fs = require('fs');
        const path = require('path');

        async function split() {
          const pdfBytes = fs.readFileSync('${containerInputPath}');
          const pdf = await PDFDocument.load(pdfBytes);
          const totalPages = pdf.getPageCount();
          
          const pagesToExtract = ${JSON.stringify(extractPages)};
          const rangesToExtract = ${JSON.stringify(extractRanges)};
          
          const allPages = new Set();
          
          for (const p of pagesToExtract) {
            if (p >= 1 && p <= totalPages) allPages.add(p - 1);
          }
          
          for (const range of rangesToExtract) {
            for (let i = range.start; i <= range.end && i <= totalPages; i++) {
              allPages.add(i - 1);
            }
          }
          
          const sortedPages = Array.from(allPages).sort((a, b) => a - b);
          
          if (sortedPages.length === 0) {
            console.log('NO_PAGES');
            return;
          }
          
          const outputPdf = await PDFDocument.create();
          const copiedPages = await outputPdf.copyPages(pdf, sortedPages);
          copiedPages.forEach(page => outputPdf.addPage(page));
          
          const outputBytes = await outputPdf.save();
          const outputPath = '${CONTAINER_WORK_DIR}/output/extracted.pdf';
          
          fs.writeFileSync(outputPath, outputBytes);
          console.log('SPLIT_OK:' + sortedPages.join(','));
        }

        split().catch(err => {
          console.error('ERROR:', err.message);
          process.exit(1);
        });
      `

      const outputLocalPath = path.join(tempDir, "output")
      if (!fs.existsSync(outputLocalPath)) {
        fs.mkdirSync(outputLocalPath, { recursive: true })
      }

      const result = await docker.execute(
        script,
        [srcPath],
        [path.join(outputLocalPath, "extracted.pdf")]
      )

      if (!result.success) {
        return {
          success: false,
          outputFiles: [],
          message: result.error || "Failed to split PDF",
        }
      }

      const outputFileName = path.basename(relInput, ".pdf") + "_extracted.pdf"
      const s3OutputPath = `${outputFolder}/${outputFileName}`

      if (result.files && result.files.length > 0) {
        await uploadToS3(filesystem, result.files[0], s3OutputPath)
      }

      const extractedPages =
        result.output
          ?.split(":")[1]
          ?.split(",")
          .map((p) => parseInt(p)) || []

      return {
        success: true,
        outputFiles: [s3OutputPath],
        message: `Extracted ${extractedPages.length} page(s) from ${path.basename(relInput)}`,
      }
    } catch (err: any) {
      console.error("[pdf-splitter] Error:", err.message)
      return {
        success: false,
        outputFiles: [],
        message: err.message,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
