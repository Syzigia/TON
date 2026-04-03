import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import { PDFDocument } from "pdf-lib"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { getFilesystem } from "../../../workspace/context"
import { getErrorMessage } from "../utils"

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
  }),
  outputSchema: z.object({
    success: z.boolean(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async ({ inputPath, metadata }, context: ToolExecutionContext) => {
    const fs = getFilesystem(context)

    console.log("[pdf-metadata-editor] Starting:", { inputPath, metadata })

    const exists = await fs.exists(inputPath)
    if (!exists) {
      return {
        success: false,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    try {
      const buffer = (await fs.readFile(inputPath)) as Buffer
      const pdf = await PDFDocument.load(buffer)

      if (metadata.title !== undefined) pdf.setTitle(metadata.title)
      if (metadata.author !== undefined) pdf.setAuthor(metadata.author)
      if (metadata.subject !== undefined) pdf.setSubject(metadata.subject)
      if (metadata.keywords !== undefined)
        pdf.setKeywords(metadata.keywords.split(",").map((k) => k.trim()))
      if (metadata.creator !== undefined) pdf.setCreator(metadata.creator)
      if (metadata.producer !== undefined) pdf.setProducer(metadata.producer)

      const modifiedBytes = await pdf.save()

      // Write back to original path (overwrite)
      await fs.writeFile(inputPath, modifiedBytes)

      const updatedFields = Object.keys(metadata)
        .filter((k) => metadata[k as keyof typeof metadata] !== undefined)
        .join(", ")

      const fileName = inputPath.split("/").pop() || inputPath

      return {
        success: true,
        outputPath: inputPath,
        message: `Updated metadata: ${updatedFields} in ${fileName}`,
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err)
      console.error("[pdf-metadata-editor] Error:", errorMessage)
      return {
        success: false,
        outputPath: "",
        message: errorMessage,
      }
    }
  },
})
