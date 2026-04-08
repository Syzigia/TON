import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import sharp from "sharp"
import PDFDocument from "pdfkit"
import type { ToolExecutionContext } from "@mastra/core/tools"
import {
  getFilesystem,
  resolveOutputFolder,
} from "../../../workspace/context"
import { getErrorMessage } from "../utils"

export const imagesToPdfTool = createTool({
  id: "images-to-pdf",
  requireApproval: false,
  description: `Combine multiple images into a single PDF.

Each image becomes a page in the PDF.

Examples:
- Combine images: { files: ["image1.jpg", "image2.png", "image3.jpg"] }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of image file paths to combine into PDF"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async ({ files }, context: ToolExecutionContext) => {
    const wfs = getFilesystem(context)

    console.log("[images-to-pdf] Starting:", { files })

    for (const file of files) {
      const exists = await wfs.exists(file)
      if (!exists) {
        return {
          success: false,
          outputPath: "",
          pageCount: 0,
          message: `File not found: ${file}`,
        }
      }
    }

    try {
      // Read all images and get their metadata via sharp
      const images: { buffer: Buffer; width: number; height: number }[] = []
      for (const file of files) {
        const raw = (await wfs.readFile(file)) as Buffer
        const metadata = await sharp(raw).metadata()

        // pdfkit only supports JPEG and PNG natively
        let buffer: Buffer
        if (metadata.format === "jpeg") {
          buffer = raw
        } else {
          // Convert any other format (webp, tiff, avif, png, etc.) to PNG
          buffer = await sharp(raw).png().toBuffer()
        }

        images.push({
          buffer,
          width: metadata.width || 612,
          height: metadata.height || 792,
        })
      }

      // Build PDF in memory using pdfkit's documented stream pattern
      const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ autoFirstPage: false })
        const chunks: Uint8Array[] = []

        doc.on("data", (chunk: Uint8Array) => chunks.push(chunk))
        doc.on("end", () => resolve(Buffer.concat(chunks)))
        doc.on("error", reject)

        for (const img of images) {
          doc.addPage({
            size: [img.width, img.height],
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          })

          doc.image(img.buffer, 0, 0, {
            width: img.width,
            height: img.height,
          })
        }

        doc.end()
      })

      // Output path convention: combined/<firstBaseName>_combined.pdf
      const firstName = files[0].split("/").pop() || files[0]
      const ext = firstName.includes(".")
        ? `.${firstName.split(".").pop()}`
        : ""
      const baseName = firstName.replace(ext, "")
      const folder = resolveOutputFolder(context, undefined, "combined")
      const outputPath = folder
        ? `${folder}/${baseName}_combined.pdf`
        : `${baseName}_combined.pdf`

      await wfs.writeFile(outputPath, pdfBuffer)

      return {
        success: true,
        outputPath,
        pageCount: files.length,
        message: `Created PDF with ${files.length} page(s) from images`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[images-to-pdf] Error:", errorMessage)
      return {
        success: false,
        outputPath: "",
        pageCount: 0,
        message: errorMessage,
      }
    }
  },
})
