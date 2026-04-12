import { createTool, type ToolExecutionContext } from "@mastra/core/tools"
import PDFDocument from "pdfkit"
import { z } from "zod"

import { getFilesystem } from "../../../workspace/context"

const socialCopyVariantSchema = z.object({
  title: z.string().optional(),
  angle: z.string().optional(),
  copy: z.string().min(1).describe("The full publication-ready copy variant"),
  hook: z.string().optional(),
  cta: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  notes: z.string().optional(),
})

function sanitizeFilename(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)

  return cleaned || "social-copy"
}

function buildPdfBuffer(params: {
  title: string
  context: string
  platform?: string
  tone?: string
  audience?: string
  goal?: string
  imageNotes?: string
  variants: z.infer<typeof socialCopyVariantSchema>[]
}) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 54,
      info: {
        Title: params.title,
        Subject: "Social media copy variants",
      },
    })
    const chunks: Uint8Array[] = []
    const pageWidth = doc.page.width - 108
    const bottomY = () => doc.page.height - 54

    doc.on("data", (chunk: Uint8Array) => chunks.push(chunk))
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    doc.on("error", reject)

    const ensureSpace = (height: number) => {
      if (doc.y + height > bottomY()) {
        doc.addPage()
      }
    }

    const labelValue = (label: string, value?: string) => {
      if (!value) return
      const text = `${label}: ${value}`
      ensureSpace(doc.heightOfString(text, { width: pageWidth }) + 10)
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#111111").text(label, {
        continued: true,
      })
      doc.font("Helvetica").fillColor("#333333").text(`: ${value}`)
      doc.moveDown(0.35)
    }

    const sectionText = (label: string, value?: string) => {
      if (!value) return
      const labelHeight = doc.heightOfString(label, { width: pageWidth })
      const valueHeight = doc.heightOfString(value, {
        width: pageWidth,
        lineGap: 3,
      })
      ensureSpace(labelHeight + valueHeight + 18)
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#111111").text(label)
      doc.moveDown(0.2)
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#222222")
        .text(value, { width: pageWidth, lineGap: 3 })
      doc.moveDown(0.65)
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(24)
      .fillColor("#111111")
      .text(params.title, {
        width: pageWidth,
      })
    doc.moveDown(0.35)
    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor("#555555")
      .text("3-5 variantes listas para adaptar y publicar.", {
        width: pageWidth,
      })
    doc.moveDown(1.2)

    labelValue("Contexto", params.context)
    labelValue("Plataforma", params.platform)
    labelValue("Tono", params.tone)
    labelValue("Audiencia", params.audience)
    labelValue("Objetivo", params.goal)
    labelValue("Notas de imagen", params.imageNotes)

    doc.moveDown(0.7)

    params.variants.forEach((variant, index) => {
      ensureSpace(120)
      const heading = `Variante ${index + 1}${variant.title ? ` - ${variant.title}` : ""}`
      doc
        .font("Helvetica-Bold")
        .fontSize(15)
        .fillColor("#111111")
        .text(heading, {
          width: pageWidth,
        })
      doc.moveDown(0.35)

      if (variant.angle) {
        doc
          .font("Helvetica-Oblique")
          .fontSize(10)
          .fillColor("#555555")
          .text(`Angulo: ${variant.angle}`, { width: pageWidth })
        doc.moveDown(0.55)
      }

      sectionText("Hook", variant.hook)
      sectionText("Copy", variant.copy)
      sectionText("CTA", variant.cta)

      if (variant.hashtags?.length) {
        sectionText("Hashtags", variant.hashtags.join(" "))
      }

      sectionText("Nota", variant.notes)

      if (index < params.variants.length - 1) {
        ensureSpace(18)
        doc
          .moveTo(54, doc.y)
          .lineTo(doc.page.width - 54, doc.y)
          .strokeColor("#DDDDDD")
          .lineWidth(1)
          .stroke()
        doc.moveDown(1)
      }
    })

    doc.end()
  })
}

export const generateSocialCopyPdfTool = createTool({
  id: "generate-social-copy-pdf",
  requireApproval: false,
  description: `Generate a PDF with 3 to 5 social media copy variants and save it to the workspace reports folder.

Use this after drafting copy variants for social media posts, captions, launches, campaigns, or humanized post text.`,
  inputSchema: z.object({
    title: z.string().min(1).describe("Title for the PDF document"),
    filename: z
      .string()
      .optional()
      .describe("Optional PDF filename without extension"),
    context: z.string().min(1).describe("Post or campaign context"),
    platform: z.string().optional(),
    tone: z.string().optional(),
    audience: z.string().optional(),
    goal: z.string().optional(),
    imageNotes: z
      .string()
      .optional()
      .describe(
        "Concrete observations from the image or design, when available"
      ),
    variants: z
      .array(socialCopyVariantSchema)
      .min(3)
      .max(5)
      .describe("Three to five distinct copy variants"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    pdfPath: z.string().optional(),
    variantCount: z.number(),
    error: z.string().optional(),
  }),
  execute: async (input, context: ToolExecutionContext) => {
    try {
      const filesystem = getFilesystem(context)
      const filename = sanitizeFilename(input.filename ?? input.title)
      const filePath = `reports/${filename}.pdf`

      try {
        await filesystem.readdir("reports")
      } catch {
        await filesystem.writeFile("reports/.keep", Buffer.from(""))
      }

      const pdfBuffer = await buildPdfBuffer(input)
      if (pdfBuffer.length === 0) {
        return {
          success: false,
          variantCount: input.variants.length,
          error: "Generated PDF is empty",
        }
      }

      await filesystem.writeFile(filePath, pdfBuffer)

      return {
        success: true,
        pdfPath: filePath,
        variantCount: input.variants.length,
      }
    } catch (error) {
      return {
        success: false,
        variantCount: input.variants.length,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  },
})
