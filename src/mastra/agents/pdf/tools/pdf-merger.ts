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

export const pdfMergerTool = createTool({
  id: "pdf-merger",
  requireApproval: false,
  description: `Merge multiple PDF files into a single PDF.

The PDFs are processed in a secure sandbox environment.

Examples:
- Merge PDFs: { files: ["doc1.pdf", "doc2.pdf", "doc3.pdf"] }
- Custom output: { files: ["a.pdf", "b.pdf"], outputPath: "merged/combined.pdf" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(2)
      .describe("Array of PDF file paths to merge (must be at least 2)"),
    outputPath: z
      .string()
      .optional()
      .describe("Output path for merged PDF (default: output/merged.pdf)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async (
    { files, outputPath = "output/merged.pdf" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-merger] Starting:", { files, outputPath })

    const validatedFiles: string[] = []
    for (const file of files) {
      const relFile = sanitizePath(file)
      const exists = await filesystem.exists(relFile)
      if (!exists) {
        return {
          success: false,
          outputPath: "",
          pageCount: 0,
          message: `File not found: ${file}`,
        }
      }
      validatedFiles.push(relFile)
    }

    const tempDir = createTempWorkspace()

    try {
      const inputFiles: string[] = []
      const inputFileNames: string[] = []
      for (let i = 0; i < validatedFiles.length; i++) {
        const { localPath } = await ensureLocalFile(
          filesystem,
          validatedFiles[i],
          tempDir
        )
        inputFiles.push(localPath)
        inputFileNames.push(path.basename(localPath))
      }

      const outputFileName = path.basename(outputPath)
      const outputLocalPath = path.join(tempDir, outputFileName)
      const sanitizedOutputFileName = sanitizeFilename(outputFileName)

      // Container paths for the script
      const containerInputPaths = inputFileNames
        .map((f) => `${CONTAINER_WORK_DIR}/input/${f}`)
        .join("','")
      const containerOutputPath = `${CONTAINER_WORK_DIR}/output/${sanitizedOutputFileName}`

      const script = `
        const { PDFDocument } = require('pdf-lib');
        const fs = require('fs');
        const path = require('path');

        async function merge() {
          const mergedPdf = await PDFDocument.create();
          
          const inputPaths = ['${containerInputPaths}'];
          
          for (const inputFile of inputPaths) {
            const pdfBytes = fs.readFileSync(inputFile);
            const pdf = await PDFDocument.load(pdfBytes);
            const pages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
            pages.forEach(page => mergedPdf.addPage(page));
          }
          
          const outputBytes = await mergedPdf.save();
          fs.writeFileSync('${containerOutputPath}', outputBytes);
          console.log('MERGED_OK');
        }

        merge().catch(err => {
          console.error('ERROR:', err.message);
          process.exit(1);
        });
      `

      const result = await docker.execute(script, inputFiles, [
        path.join(tempDir, sanitizedOutputFileName),
      ])

      if (!result.success || !result.files || result.files.length === 0) {
        return {
          success: false,
          outputPath: "",
          pageCount: 0,
          message: result.error || "Failed to merge PDFs",
        }
      }

      await uploadToS3(filesystem, result.files[0], outputPath)

      return {
        success: true,
        outputPath,
        pageCount: validatedFiles.length,
        message: `Merged ${validatedFiles.length} PDFs into ${path.basename(outputPath)}`,
      }
    } catch (err: any) {
      console.error("[pdf-merger] Error:", err.message)
      return {
        success: false,
        outputPath: "",
        pageCount: 0,
        message: err.message,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
