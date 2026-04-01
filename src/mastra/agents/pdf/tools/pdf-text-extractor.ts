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
  cleanupTempWorkspace,
} from "../../../workspace/context"
import { VercelSandbox, CONTAINER_WORK_DIR } from "../sandbox/vercel-sandbox"
import { logger } from "../../../lib/logger"

const docker = new VercelSandbox()

export const pdfTextExtractorTool = createTool({
  id: "pdf-text-extractor",
  requireApproval: false,
  description: `Extract text content from a PDF file.

Returns the text content from all pages or specific pages. The PDFs are processed in a secure sandbox environment.

Examples:
- Extract all text: { inputPath: "document.pdf" }
- Specific pages: { inputPath: "doc.pdf", pages: [1, 2, 3] }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    pages: z
      .array(z.number().positive())
      .optional()
      .describe(
        "Specific pages to extract text from (1-indexed). If not provided, extracts all text"
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    text: z.string(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async ({ inputPath, pages }, context: ToolExecutionContext) => {
    const filesystem = getFilesystem(context)

    console.log("[pdf-text-extractor] Starting:", { inputPath, pages })

    const relInput = sanitizePath(inputPath)
    const exists = await filesystem.exists(relInput)

    if (!exists) {
      return {
        success: false,
        text: "",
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

      const script = `
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');

async function extractText() {
  const inputPath = '${containerInputPath}';
  const pagesToExtract = ${pages ? JSON.stringify(pages) : "null"};
  
  const pdfBuffer = fs.readFileSync(inputPath);
  const pdfData = await pdfParse(pdfBuffer);
  
  let extractedText = '';
  let pageCount = 0;
  
  if (pagesToExtract && pagesToExtract.length > 0) {
    for (const pageNum of pagesToExtract) {
      if (pageNum >= 1 && pageNum <= pdfData.numpages) {
        const pageText = pdfData.pages[pageNum - 1];
        extractedText += '--- Page ' + pageNum + ' ---' + String.fromCharCode(10) + pageText + String.fromCharCode(10);
        pageCount++;
      }
    }
  } else {
    extractedText = pdfData.text;
    pageCount = pdfData.numpages;
  }
  
  console.log('TEXT_OK:' + pageCount + ':' + Buffer.from(extractedText).toString('base64'));
}

extractText().catch(err => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
`

      const result = await docker.execute(script, [srcPath], [])

      if (!result.success) {
        return {
          success: false,
          text: "",
          pageCount: 0,
          message: result.error || "Failed to extract text from PDF",
        }
      }

      const outputParts = result.output?.split(":") || []
      const pageCount = parseInt(outputParts[1]) || 0
      const textBase64 = outputParts.slice(2).join(":") || ""
      const text = Buffer.from(textBase64, "base64").toString("utf-8")

      return {
        success: true,
        text,
        pageCount,
        message: `Extracted text from ${pageCount} page(s)`,
      }
    } catch (err: any) {
      const errorMessage = err?.message || String(err)
      console.error("[pdf-text-extractor] Error:", errorMessage)
      logger.error(
        "pdf-text-extractor",
        errorMessage,
        { inputPath: relInput },
        err?.stack
      )
      return {
        success: false,
        text: "",
        pageCount: 0,
        message: errorMessage,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
