import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { getFilesystem } from "../../../workspace/context"
import { getErrorMessage } from "../utils"

const OUTPUT_FORMATS = ["png", "jpg"] as const

export const pdfToImagesTool = createTool({
  id: "pdf-to-images",
  requireApproval: false,
  description: `Convert PDF pages to images.

Each page of the PDF becomes an individual image.

Examples:
- Convert to PNG: { inputPath: "document.pdf" }
- Convert to JPG with higher scale: { inputPath: "doc.pdf", format: "jpg", scale: 2.0 }
- Specific pages: { inputPath: "doc.pdf", pages: [1, 2, 3] }`,
  inputSchema: z.object({
    inputPath: z.string().describe("Path to the input PDF file"),
    format: z
      .enum(OUTPUT_FORMATS)
      .optional()
      .default("png")
      .describe("Output image format"),
    scale: z
      .number()
      .positive()
      .optional()
      .default(1.0)
      .describe("Render scale factor (1.0 = 72dpi, 2.0 = 144dpi, etc.)"),
    pages: z
      .array(z.number().positive())
      .optional()
      .describe(
        "Specific pages to convert (1-indexed). If not provided, all pages are converted"
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputFiles: z.array(z.string()),
    pageCount: z.number(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, format = "png", scale = 1.0, pages },
    context: ToolExecutionContext
  ) => {
    const wfs = getFilesystem(context)

    console.log("[pdf-to-images] Starting:", {
      inputPath,
      format,
      scale,
      pages,
    })

    const exists = await wfs.exists(inputPath)
    if (!exists) {
      return {
        success: false,
        outputFiles: [],
        pageCount: 0,
        message: `File not found: ${inputPath}`,
      }
    }

    try {
      const buffer = (await wfs.readFile(inputPath)) as Buffer

      // Dynamic imports for ESM modules
      // Build path at runtime to prevent bundler from converting slashes on Windows
      const pdfjsModule = ["pdfjs-dist", "legacy", "build", "pdf.mjs"].join("/")
      const pdfjsLib = await import(pdfjsModule)
      const { createCanvas } = await import("@napi-rs/canvas")

      const data = new Uint8Array(buffer)
      const doc = await pdfjsLib.getDocument({ data }).promise

      const totalPages = doc.numPages
      const pagesToConvert = pages
        ? pages.filter((p) => p >= 1 && p <= totalPages)
        : Array.from({ length: totalPages }, (_, i) => i + 1)

      const fileName = inputPath.split("/").pop() || inputPath
      const ext = fileName.includes(".") ? `.${fileName.split(".").pop()}` : ""
      const baseName = fileName.replace(ext, "")

      const outputFiles: string[] = []

      for (const pageNum of pagesToConvert) {
        const page = await doc.getPage(pageNum)
        const viewport = page.getViewport({ scale })

        const canvas = createCanvas(
          Math.floor(viewport.width),
          Math.floor(viewport.height)
        )
        const ctx = canvas.getContext("2d")

        await page.render({
          canvas: null,
          canvasContext: ctx as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise

        let imageBuffer: Buffer
        if (format === "jpg") {
          imageBuffer = Buffer.from(canvas.toBuffer("image/jpeg"))
        } else {
          imageBuffer = Buffer.from(canvas.toBuffer("image/png"))
        }

        const outputPath = `pdf_images/${baseName}_page${pageNum}.${format}`
        await wfs.writeFile(outputPath, imageBuffer)
        outputFiles.push(outputPath)
      }

      return {
        success: true,
        outputFiles,
        pageCount: outputFiles.length,
        message: `Converted ${outputFiles.length} page(s) to ${format.toUpperCase()}`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-to-images] Error:", errorMessage)
      return {
        success: false,
        outputFiles: [],
        pageCount: 0,
        message: errorMessage,
      }
    }
  },
})
