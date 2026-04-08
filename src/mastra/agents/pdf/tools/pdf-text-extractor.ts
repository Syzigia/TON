import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getErrorMessage, hasTextString } from "../utils"
import { loadPdfJs } from "./pdfjs-loader"

/**
 * Detects and fixes garbled text from PDFs with CIDFont encoding issues.
 *
 * When pdfjs-dist can't resolve the ToUnicode mapping (common with Identity-H
 * CMap fonts), it packs pairs of raw bytes into single UTF-16 code units.
 * For example, the Spanish text "ener" (bytes 65 6E 65 72) becomes two garbled
 * CJK characters: 湥 (U+6E65) and 牥 (U+7265).
 *
 * This function detects the pattern (>40% of characters are high-codepoint with
 * both bytes in printable range), unpacks each character into its two bytes,
 * then decodes the byte stream as UTF-8 (with Latin-1 fallback).
 */
function fixGarbledPdfText(text: string): string {
  if (!text || text.length < 4) return text

  // Count characters that look like byte-paired encoding (code > 0xFF)
  let highCount = 0
  let checkCount = 0

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code <= 0x20) continue // skip whitespace/control chars
    checkCount++
    if (code > 0xff) highCount++
  }

  // If less than 40% of non-space chars are high-codepoint, text is fine
  if (checkCount === 0 || highCount / checkCount < 0.4) return text

  // Unpack byte-paired characters into raw bytes, then decode as UTF-8
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code > 0xff) {
      bytes.push(code & 0xff) // low byte first
      bytes.push((code >> 8) & 0xff) // high byte second
    } else {
      bytes.push(code)
    }
  }

  try {
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes))
  } catch {
    // If UTF-8 decoding fails, try Latin-1 fallback
    return new TextDecoder("latin1").decode(new Uint8Array(bytes))
  }
}

export const pdfTextExtractorTool = createTool({
  id: "pdf-text-extractor",
  requireApproval: false,
  description: `Extract text content from a PDF file and save it to a .txt file in the workspace.

The full extracted text is saved to extracted_text/<filename>_text.txt.
A preview of the first 500 characters is returned in the result.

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
    outputPath: z.string(),
    text: z.string(),
    charCount: z.number(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async ({ inputPath, pages }, context: ToolExecutionContext) => {
    const fs = getFilesystem(context)

    console.log("[pdf-text-extractor] Starting:", { inputPath, pages })

    const exists = await fs.exists(inputPath)
    if (!exists) {
      return {
        success: false,
        outputPath: "",
        text: "",
        charCount: 0,
        pageCount: 0,
        message: `File not found: ${inputPath}`,
      }
    }

    try {
      const buffer = (await fs.readFile(inputPath)) as Buffer

      const pdfjsLib = await loadPdfJs()

      const data = new Uint8Array(buffer)
      const doc = await pdfjsLib.getDocument({ data }).promise

      const totalPages = doc.numPages
      const pagesToExtract = pages
        ? pages.filter((p) => p >= 1 && p <= totalPages)
        : Array.from({ length: totalPages }, (_, i) => i + 1)

      let extractedText = ""

      for (const pageNum of pagesToExtract) {
        const page = await doc.getPage(pageNum)
        const textContent = await page.getTextContent()
        const pageText = fixGarbledPdfText(
          textContent.items
            .reduce<string[]>((acc, item) => {
              if (hasTextString(item)) {
                acc.push(item.str)
              }
              return acc
            }, [])
            .join(" ")
        )

        if (pages && pages.length > 0) {
          extractedText += `--- Page ${pageNum} ---\n${pageText}\n`
        } else {
          extractedText += pageText + "\n"
        }
      }

      const trimmedText = extractedText.trim()

      // Save extracted text to a .txt file
      const fileName = inputPath.split("/").pop() || inputPath
      const ext = fileName.includes(".") ? `.${fileName.split(".").pop()}` : ""
      const baseName = fileName.replace(ext, "")
      const folder = resolveOutputFolder(context, undefined, "extracted_text")
      const outputPath = folder
        ? `${folder}/${baseName}_text.txt`
        : `${baseName}_text.txt`

      await fs.writeFile(outputPath, trimmedText)

      // Return only a preview to avoid flooding the agent context
      const preview =
        trimmedText.length > 500
          ? trimmedText.slice(0, 500) + "..."
          : trimmedText

      return {
        success: true,
        outputPath,
        text: preview,
        charCount: trimmedText.length,
        pageCount: pagesToExtract.length,
        message: `Extracted text from ${pagesToExtract.length} page(s) (${trimmedText.length} chars) and saved to ${outputPath}`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-text-extractor] Error:", errorMessage)
      return {
        success: false,
        outputPath: "",
        text: "",
        charCount: 0,
        pageCount: 0,
        message: errorMessage,
      }
    }
  },
})
