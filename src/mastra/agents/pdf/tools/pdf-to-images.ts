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

const docker = new VercelSandbox()

const OUTPUT_FORMATS = ["png", "jpg"] as const

export const pdfToImagesTool = createTool({
  id: "pdf-to-images",
  requireApproval: false,
  description: `Convert PDF pages to images.

Each page of the PDF becomes an individual image. The PDFs are processed in a secure sandbox environment.

Examples:
- Convert to PNG: { inputPath: "document.pdf" }
- Convert to JPG with DPI: { inputPath: "doc.pdf", format: "jpg", dpi: 150 }
- Specific pages: { inputPath: "doc.pdf", pages: [1, 2, 3] }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    format: z
      .enum(OUTPUT_FORMATS)
      .optional()
      .default("png")
      .describe("Output image format"),
    dpi: z
      .number()
      .positive()
      .optional()
      .default(72)
      .describe("Resolution in DPI (higher = better quality, larger file)"),
    pages: z
      .array(z.number().positive())
      .optional()
      .describe(
        "Specific pages to convert (1-indexed). If not provided, all pages are converted"
      ),
    outputFolder: z
      .string()
      .optional()
      .default("output/pdf-images")
      .describe("Output folder for images"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputFiles: z.array(z.string()),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async (
    {
      inputPath,
      format = "png",
      dpi = 72,
      pages,
      outputFolder = "output/pdf-images",
    },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-to-images] Starting:", { inputPath, format, dpi, pages })

    const relInput = sanitizePath(inputPath)
    const exists = await filesystem.exists(relInput)

    if (!exists) {
      return {
        success: false,
        outputFiles: [],
        pageCount: 0,
        message: `File not found: ${inputPath}`,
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
      const simpleFileName = "input.pdf"
      const containerSimplePath = `${CONTAINER_WORK_DIR}/input/${simpleFileName}`

      const script = `
        const fs = require('fs');
        const path = require('path');
        const { execSync } = require('child_process');

        async function convert() {
          // Create simple alias for the file to avoid Unicode issues with pdftoppm
          fs.copyFileSync('${containerInputPath}', '${containerSimplePath}');
          
          const totalPages = ${pages ? pages.length : "null"};
          
          const baseName = 'output';
          const outputDir = '${CONTAINER_WORK_DIR}/output';
          
          if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
          }
          
          const startPage = ${pages ? Math.min(...pages) : 1};
          const endPage = ${pages ? Math.max(...pages) : 1};
          const imgFormat = '${format}';
          
          execSync('pdftoppm -f ' + startPage + ' -l ' + endPage + ' -r ${dpi} -' + imgFormat + ' ${containerSimplePath} ' + path.join(outputDir, baseName));
          
          const files = fs.readdirSync(outputDir).filter(f => f.startsWith(baseName + '-'));
          files.sort();
          
          const outputFiles = [];
          for (let i = 0; i < files.length; i++) {
            const ext = '${format}';
            const finalName = baseName + '_page' + (i + 1) + '.' + ext;
            fs.renameSync(path.join(outputDir, files[i]), path.join(outputDir, finalName));
            outputFiles.push(finalName);
          }
          
          console.log('CONVERTED:' + outputFiles.join(','));
        }

        convert().catch(err => {
          console.error('ERROR:', err.message);
          process.exit(1);
        });
      `

      const outputLocalPath = path.join(tempDir, "output")
      if (!fs.existsSync(outputLocalPath)) {
        fs.mkdirSync(outputLocalPath, { recursive: true })
      }

      const result = await docker.execute(script, [srcPath], ["*.png", "*.jpg"])

      if (!result.success) {
        return {
          success: false,
          outputFiles: [],
          pageCount: 0,
          message: result.error || "Failed to convert PDF to images",
        }
      }

      const outputFiles: string[] = []
      const baseName = path.basename(relInput, ".pdf")

      const pageCount =
        pages?.length || parseInt(result.output?.split(":")[1] || "0") || 1

      for (let i = 1; i <= pageCount; i++) {
        const outputFileName = `${baseName}_page${i}.${format}`
        const s3OutputPath = `${outputFolder}/${outputFileName}`

        const localFile = path.join(outputLocalPath, outputFileName)
        if (fs.existsSync(localFile)) {
          await uploadToS3(filesystem, localFile, s3OutputPath)
          outputFiles.push(s3OutputPath)
        }
      }

      return {
        success: true,
        outputFiles,
        pageCount: outputFiles.length,
        message: `Converted ${outputFiles.length} page(s) to ${format.toUpperCase()}`,
      }
    } catch (err: any) {
      console.error("[pdf-to-images] Error:", err.message)
      return {
        success: false,
        outputFiles: [],
        pageCount: 0,
        message: err.message,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
