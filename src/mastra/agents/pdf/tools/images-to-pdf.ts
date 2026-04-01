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

export const imagesToPdfTool = createTool({
  id: "images-to-pdf",
  requireApproval: false,
  description: `Combine multiple images into a single PDF.

Each image becomes a page in the PDF. The images are processed in a secure sandbox environment.

Examples:
- Combine images: { files: ["image1.jpg", "image2.png", "image3.jpg"] }
- Custom output: { files: ["photo1.jpg", "photo2.jpg"], outputPath: "output/document.pdf" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of image file paths to combine into PDF"),
    outputPath: z
      .string()
      .optional()
      .default("output/combined.pdf")
      .describe("Output path for the PDF file"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async (
    { files, outputPath = "output/combined.pdf" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[images-to-pdf] Starting:", { files, outputPath })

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
      for (const file of validatedFiles) {
        const { localPath } = await ensureLocalFile(filesystem, file, tempDir)
        inputFiles.push(localPath)
        inputFileNames.push(path.basename(localPath))
      }

      const outputFileName = path.basename(outputPath)
      const outputLocalPath = path.join(tempDir, outputFileName)
      const sanitizedOutputFileName = sanitizeFilename(outputFileName)

      const containerInputPaths = inputFileNames.map(
        (f) => `${CONTAINER_WORK_DIR}/input/${f}`
      )
      const containerOutputPath = `${CONTAINER_WORK_DIR}/output/${sanitizedOutputFileName}`

      const script = `
        const PDFDocument = require('pdfkit');
        const fs = require('fs');
        const path = require('path');

        async function createPdf() {
          const imageFiles = ${JSON.stringify(containerInputPaths)};
          const outputPath = '${containerOutputPath}';
          
          const doc = new PDFDocument({
            autoFirstPage: false
          });
          
          const writeStream = fs.createWriteStream(outputPath);
          doc.pipe(writeStream);
          
          for (const imageFile of imageFiles) {
            const ext = path.extname(imageFile).toLowerCase();
            const img = doc.openImage(imageFile);
            
            doc.addPage({
              size: [img.width, img.height],
              margins: { top: 0, bottom: 0, left: 0, right: 0 }
            });
            
            doc.image(imageFile, 0, 0, {
              width: img.width,
              height: img.height
            });
          }
          
          doc.end();
          
          await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
          });
          
          console.log('PDF_OK:' + imageFiles.length);
        }

        createPdf().catch(err => {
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
          message: result.error || "Failed to create PDF from images",
        }
      }

      await uploadToS3(filesystem, result.files[0], outputPath)

      return {
        success: true,
        outputPath,
        pageCount: validatedFiles.length,
        message: `Created PDF with ${validatedFiles.length} page(s) from images`,
      }
    } catch (err: any) {
      console.error("[images-to-pdf] Error:", err.message)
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
