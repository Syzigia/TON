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

export const pdfMetadataEditorTool = createTool({
  id: "pdf-metadata-editor",
  requireApproval: true,
  description: `Edit metadata of a PDF file.

Editable metadata fields:
- title: Document title
- author: Author name
- subject: Subject/description
- keywords: Comma-separated keywords
- creator: Application that created the PDF
- producer: Application that produced the PDF

The PDFs are processed in a secure sandbox environment.

Examples:
- Set title and author: { inputPath: "doc.pdf", metadata: { title: "My Document", author: "John Doe" } }
- Add keywords: { inputPath: "document.pdf", metadata: { keywords: "design, branding, 2024" } }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    metadata: z
      .object({
        title: z.string().optional(),
        author: z.string().optional(),
        subject: z.string().optional(),
        keywords: z.string().optional(),
        creator: z.string().optional(),
        producer: z.string().optional(),
      })
      .describe("Metadata fields to update"),
    outputPath: z
      .string()
      .optional()
      .describe("Output path for edited PDF (default: overwrites original)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, metadata, outputPath },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-metadata-editor] Starting:", { inputPath, metadata })

    const relInput = sanitizePath(inputPath)
    const exists = await filesystem.exists(relInput)

    if (!exists) {
      return {
        success: false,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    const finalOutputPath = outputPath || relInput
    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const inputFileName = path.basename(srcPath)
      const containerInputPath = `${CONTAINER_WORK_DIR}/input/${inputFileName}`

      const outputFileName = path.basename(finalOutputPath)
      const outputLocalPath = path.join(tempDir, outputFileName)
      const sanitizedOutputFileName = sanitizeFilename(outputFileName)
      const containerOutputPath = `${CONTAINER_WORK_DIR}/output/${sanitizedOutputFileName}`

      const script = `
        const { PDFDocument } = require('pdf-lib');
        const fs = require('fs');
        const path = require('path');

        async function editMetadata() {
          const inputPath = '${containerInputPath}';
          const outputPath = '${containerOutputPath}';
          
          const metadata = ${JSON.stringify(metadata)};
          
          const pdfBytes = fs.readFileSync(inputPath);
          const pdf = await PDFDocument.load(pdfBytes);
          
          if (metadata.title !== undefined) pdf.setTitle(metadata.title);
          if (metadata.author !== undefined) pdf.setAuthor(metadata.author);
          if (metadata.subject !== undefined) pdf.setSubject(metadata.subject);
          if (metadata.keywords !== undefined) pdf.setKeywords(metadata.keywords.split(','));
          if (metadata.creator !== undefined) pdf.setCreator(metadata.creator);
          if (metadata.producer !== undefined) pdf.setProducer(metadata.producer);
          
          const modifiedBytes = await pdf.save();
          fs.writeFileSync(outputPath, Buffer.from(modifiedBytes));
          
          console.log('METADATA_OK');
        }

        editMetadata().catch(err => {
          console.error('ERROR:', err.message);
          process.exit(1);
        });
      `

      const result = await docker.execute(
        script,
        [srcPath],
        [path.join(tempDir, sanitizedOutputFileName)]
      )

      if (!result.success) {
        return {
          success: false,
          outputPath: "",
          message: result.error || "Failed to edit PDF metadata",
        }
      }

      await uploadToS3(filesystem, outputLocalPath, finalOutputPath)

      const updatedFields = Object.keys(metadata).join(", ")

      return {
        success: true,
        outputPath: finalOutputPath,
        message: `Updated metadata: ${updatedFields} in ${path.basename(relInput)}`,
      }
    } catch (err: any) {
      console.error("[pdf-metadata-editor] Error:", err.message)
      return {
        success: false,
        outputPath: "",
        message: err.message,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
