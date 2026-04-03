import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import PDFDocument from "pdfkit"
import { getFilesystem } from "../workspace/context"

/**
 * Check if a buffer starts with valid image magic bytes (PNG, JPEG, GIF).
 */
function isValidImageBuffer(buffer: Buffer): boolean {
  if (buffer.length < 4) return false
  // PNG: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  )
    return true
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return true
  // GIF: 47 49 46
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46)
    return true
  return false
}

/**
 * Build a photographer credit string based on image source.
 */
function imageCredit(img: ProcessedImage): string {
  if (img.source === "exa") {
    return `Imagen vía ${img.photographer}`
  }
  return `Foto por ${img.photographer} en Unsplash`
}

interface ImageData {
  id: string
  url: string
  caption: string
  photographer: string
  photographerUrl: string
  color: string
  source?: "unsplash" | "exa"
}

interface ProcessedImage extends ImageData {
  buffer: Buffer
}

export const generatePdfTool = createTool({
  id: "generate-pdf",
  description:
    "Generates a PDF document with text content and images, saves it to the workspace reports folder",
  inputSchema: z.object({
    filename: z
      .string()
      .describe("Name of the PDF file to create (without extension)"),
    title: z.string().describe("Main title of the document"),
    subtitles: z
      .array(z.string())
      .describe("Array of section subtitles/headings"),
    contents: z
      .array(z.string())
      .describe("Array of section contents (must match subtitles length)"),
    images: z
      .array(
        z.object({
          id: z.string(),
          url: z.string(),
          caption: z.string().optional().default(""),
          photographer: z.string().optional().default("Unknown"),
          photographerUrl: z.string().optional().default(""),
          color: z.string().optional().default("#000000"),
          source: z.enum(["unsplash", "exa"]).optional().default("unsplash"),
        })
      )
      .optional()
      .describe("Array of images to include in the PDF"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    filePath: z
      .string()
      .optional()
      .describe("Relative path to the generated PDF in the workspace"),
    error: z.string().optional(),
    imageStats: z.string().optional(),
  }),
  execute: async (
    { filename, title, subtitles, contents, images },
    context
  ) => {
    try {
      const filesystem = getFilesystem(context)
      console.log(
        `[generate-pdf] Filesystem type: ${filesystem.constructor.name}`
      )

      if (!subtitles || subtitles.length === 0) {
        console.error(
          "[generate-pdf] No subtitles provided, cannot generate PDF"
        )
        return {
          success: false,
          error: "No subtitles provided - cannot generate PDF without content",
        }
      }

      if (!contents || contents.length === 0) {
        console.error(
          "[generate-pdf] No contents provided, cannot generate PDF"
        )
        return {
          success: false,
          error: "No contents provided - cannot generate PDF without content",
        }
      }

      const safeFilename = `${filename.replace(/[^a-zA-Z0-9-_]/g, "-")}.pdf`
      const filePath = `reports/${safeFilename}`

      try {
        await filesystem.readdir("reports")
      } catch {
        await filesystem.writeFile("reports/.keep", Buffer.from(""))
      }

      console.log(`[generate-pdf] Starting PDF: ${filePath}`)
      console.log(
        `[generate-pdf] Sections: ${subtitles.length}, Images received: ${images?.length ?? 0}`
      )

      const processedImages: ProcessedImage[] = []
      const unsplashKey = process.env.UNSPLASH_API_KEY
      const IMAGE_FETCH_TIMEOUT = 8000 // 8 seconds per image
      const VALID_IMAGE_TYPES = [
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/gif",
      ]

      if (images && images.length > 0) {
        for (const img of images) {
          if (!img.url) {
            console.error(`[generate-pdf] Image ${img.id}: no URL, skipping`)
            continue
          }

          try {
            const isUnsplash =
              img.source === "unsplash" || img.url.includes("unsplash.com")

            // Only add client_id to Unsplash URLs
            let fetchUrl = img.url
            if (isUnsplash && unsplashKey) {
              fetchUrl = `${img.url}${img.url.includes("?") ? "&" : "?"}client_id=${unsplashKey}`
            }

            console.log(
              `[generate-pdf] Fetching image ${img.id} (${img.source || "unknown"}): ${img.url.substring(0, 80)}...`
            )

            const imageResponse = await fetch(fetchUrl, {
              signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT),
              redirect: "follow",
            })
            if (!imageResponse.ok) {
              console.error(
                `[generate-pdf] Image ${img.id}: fetch failed with status ${imageResponse.status}`
              )
              continue
            }

            const contentType = imageResponse.headers.get("content-type") || ""

            // Validate content-type for non-Unsplash images (Unsplash always returns valid images)
            if (
              !isUnsplash &&
              !VALID_IMAGE_TYPES.some((t) => contentType.includes(t))
            ) {
              console.error(
                `[generate-pdf] Image ${img.id}: invalid content-type "${contentType}", skipping (only PNG/JPEG/GIF supported)`
              )
              continue
            }

            const arrayBuffer = await imageResponse.arrayBuffer()
            const imageBuffer = Buffer.from(arrayBuffer)

            console.log(
              `[generate-pdf] Image ${img.id}: fetched ${imageBuffer.length} bytes, type=${contentType}`
            )

            if (imageBuffer.length < 100) {
              console.error(
                `[generate-pdf] Image ${img.id}: buffer too small (${imageBuffer.length} bytes), skipping`
              )
              continue
            }

            // Additional check: verify the buffer starts with valid image magic bytes
            if (!isValidImageBuffer(imageBuffer)) {
              console.error(
                `[generate-pdf] Image ${img.id}: invalid image header bytes, skipping`
              )
              continue
            }

            processedImages.push({
              ...img,
              caption: img.caption || "",
              photographer: img.photographer || "Unknown",
              photographerUrl: img.photographerUrl || "",
              color: img.color || "#000000",
              source: img.source || "unsplash",
              buffer: imageBuffer,
            })
            console.log(
              `[generate-pdf] Image ${img.id}: processed successfully (${img.source || "unknown"})`
            )
          } catch (fetchError) {
            const errMsg =
              fetchError instanceof Error
                ? fetchError.message
                : String(fetchError)
            // Distinguish timeout errors from other errors
            if (errMsg.includes("abort") || errMsg.includes("timeout")) {
              console.error(
                `[generate-pdf] Image ${img.id}: timeout after ${IMAGE_FETCH_TIMEOUT}ms`
              )
            } else {
              console.error(`[generate-pdf] Image ${img.id}: error - ${errMsg}`)
            }
            continue
          }
        }
      }

      console.log(
        `[generate-pdf] Successfully processed ${processedImages.length}/${images?.length ?? 0} images`
      )

      // Generate PDF to buffer
      const chunks: Buffer[] = []
      const doc = new PDFDocument({ margin: 72 })

      doc.on("data", (chunk: Buffer) => chunks.push(chunk))

      const pdfReady = new Promise<void>((resolve, reject) => {
        doc.on("end", resolve)
        doc.on("error", reject)
      })

      // Portada con título
      doc.font("Times-Bold").fontSize(28).text(title, { align: "center" })
      doc.moveDown(2)

      // Si hay imágenes, mostrar una hero en la portada
      if (processedImages.length > 0) {
        try {
          doc.image(processedImages[0].buffer, {
            fit: [450, 300],
            align: "center",
          })
          doc.moveDown(0.5)
          doc
            .font("Times-Italic")
            .fontSize(10)
            .text(imageCredit(processedImages[0]), {
              align: "center",
            })
          doc.moveDown(2)
          console.log("[generate-pdf] Hero image embedded in cover page")
        } catch (imgError) {
          console.error(
            "[generate-pdf] Failed to embed hero image:",
            imgError instanceof Error ? imgError.message : String(imgError)
          )
        }
      }

      doc.addPage()

      // Contenido principal
      subtitles.forEach((subtitle, index) => {
        if (index > 0) {
          doc.addPage()
        }

        // Título de sección
        doc.font("Times-Bold").fontSize(20).text(subtitle)
        doc.moveDown(0.8)

        // Contenido de la sección
        doc
          .font("Times-Roman")
          .fontSize(12)
          .text(contents[index] || "", {
            align: "justify",
            lineGap: 4,
          })

        // Agregar imagen relevante si existe
        const sectionImage = processedImages[index + 1]
        if (sectionImage) {
          doc.moveDown(1.5)

          try {
            doc.image(sectionImage.buffer, {
              fit: [400, 250],
              align: "center",
            })

            doc.moveDown(0.5)
            doc
              .font("Times-Italic")
              .fontSize(9)
              .text(sectionImage.caption, { align: "center" })
            doc
              .font("Times-Italic")
              .fontSize(8)
              .text(imageCredit(sectionImage), {
                align: "center",
              })
            console.log(`[generate-pdf] Section ${index} image embedded`)
          } catch (imgError) {
            console.error(
              `[generate-pdf] Failed to embed section ${index} image:`,
              imgError instanceof Error ? imgError.message : String(imgError)
            )
          }
        }

        doc.moveDown(1)
      })

      // Página final: Moodboard con todas las imágenes
      if (processedImages.length > 1) {
        doc.addPage()
        doc.font("Times-Bold").fontSize(18).text("Moodboard de Referencias", {
          align: "center",
        })
        doc.moveDown(1)

        // Grid de imágenes (2 columnas)
        let currentX = 72
        let currentY = doc.y
        const colWidth = 230
        const imgHeight = 150
        const gap = 20

        processedImages.slice(1).forEach((img, i) => {
          try {
            // Calcular posición
            if (i % 2 === 0 && i > 0) {
              currentX = 72
              currentY += imgHeight + 60
            } else if (i % 2 === 1) {
              currentX = 72 + colWidth + gap
            }

            // Verificar si necesitamos nueva página
            if (currentY + imgHeight > doc.page.height - 100) {
              doc.addPage()
              currentY = 72
              currentX = i % 2 === 0 ? 72 : 72 + colWidth + gap
            }

            doc.image(img.buffer, currentX, currentY, {
              fit: [colWidth, imgHeight],
            })

            // Caption debajo
            doc
              .font("Times-Italic")
              .fontSize(7)
              .text(imageCredit(img), currentX, currentY + imgHeight + 5, {
                width: colWidth,
                align: "center",
              })
          } catch (imgError) {
            console.error(
              `[generate-pdf] Moodboard image ${i} failed:`,
              imgError instanceof Error ? imgError.message : String(imgError)
            )
          }
        })
      }

      doc.end()
      await pdfReady

      const pdfBuffer = Buffer.concat(chunks)
      console.log(
        `[generate-pdf] PDF buffer size: ${pdfBuffer.length} bytes, chunks: ${chunks.length}`
      )

      if (pdfBuffer.length === 0) {
        console.error("[generate-pdf] Generated PDF buffer is empty!")
        return {
          success: false,
          error: "Generated PDF is empty (0 bytes)",
        }
      }

      await filesystem.writeFile(filePath, pdfBuffer)
      console.log(`[generate-pdf] PDF written to filesystem: ${filePath}`)

      const verifyBuffer = (await filesystem.readFile(filePath)) as Buffer
      console.log(
        `[generate-pdf] Verified: read back ${verifyBuffer.length} bytes from ${filePath}`
      )

      if (verifyBuffer.length !== pdfBuffer.length) {
        console.error(
          `[generate-pdf] SIZE MISMATCH! Written: ${pdfBuffer.length}, Read back: ${verifyBuffer.length}`
        )
      }

      const stats = `${processedImages.length}/${images?.length ?? 0} images embedded`
      console.log(
        `[generate-pdf] PDF saved: ${filePath} (${pdfBuffer.length} bytes, ${stats})`
      )

      return {
        success: true,
        filePath: filePath,
        imageStats: stats,
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error)
      console.error(`[generate-pdf] Fatal error: ${errorMessage}`)
      return {
        success: false,
        error: errorMessage,
      }
    }
  },
})
