import path from "node:path"

import { createTool } from "@mastra/core/tools"
import type { ToolExecutionContext } from "@mastra/core/tools"
import sharp from "sharp"
import { z } from "zod"

import { getFilesystem } from "../../../workspace/context"

const supportedInputExtensions = new Set([
  ".svg",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".tif",
  ".tiff",
  ".avif",
  ".gif",
])

const outputLanguageSchema = z.enum(["Spanish", "English"])

type PreparedVisionImage = {
  page: number
  mediaType: string
  imageBase64: string
  width: number
  height: number
}

type TypographyToolResult = {
  success?: boolean
  analysisPrompt?: string
  imageBase64?: string
  images?: PreparedVisionImage[]
  mediaType?: string
  errors?: string[]
}

function normalizeWorkspacePath(file: string) {
  const normalized = file.trim().replace(/\\/g, "/").replace(/^\/+/, "")
  const withoutDotPrefix = normalized.replace(/^\.\/+/, "")
  const segments = withoutDotPrefix.split("/")

  if (
    !withoutDotPrefix ||
    withoutDotPrefix.includes("\0") ||
    segments.some(
      (segment) => segment.length === 0 || segment === "." || segment === ".."
    )
  ) {
    throw new Error(`Invalid image path: ${file}`)
  }

  return segments.join("/")
}

function buildAnalysisPrompt(params: {
  file: string
  outputLanguage: z.infer<typeof outputLanguageSchema>
  userContext?: string
}) {
  const context = params.userContext?.trim()

  if (params.outputLanguage === "Spanish") {
    return `Responde en espanol.

Analiza la imagen adjunta e identifica la tipografia usada o las clasificaciones tipograficas mas probables.

Archivo: ${params.file}
${context ? `Contexto del usuario: ${context}` : ""}

Devuelve una auditoria tipografica practica:
- Tipografia detectada: lista cada estilo tipografico o region de texto visible. Incluye rol, fuente probable o categoria tipografica, confianza (baja/media/alta) y evidencia visual.
- Alternativas similares: sugiere alternativas accesibles de fuentes populares como Google Fonts, Adobe Fonts, fuentes del sistema o familias comerciales comunes. Explica por que se parecen.
- Combinaciones armoniosas: propone 3 combinaciones tipograficas para esta direccion visual, con roles de titular/cuerpo/acento.
- Notas de uso: menciona legibilidad, peso, espaciado, casing o ajuste de marca cuando aplique.

Importante: identificar una fuente exacta desde una imagen es aproximado. Si la fuente exacta importa para produccion, recomienda verificar contra el archivo fuente de diseno o los archivos de fuente.`
  }

  return `Respond in English.

Analyze the attached image and identify the typography used or the closest likely type classifications.

File: ${params.file}
${context ? `User context: ${context}` : ""}

Return a practical typography audit:
- Detected typography: list each visible typographic style or text region. Include role, likely font or font category, confidence (low/medium/high), and visual evidence.
- Similar alternatives: suggest accessible alternatives from popular font sources such as Google Fonts, Adobe Fonts, system fonts, or widely available commercial families. Say why each alternative matches.
- Harmonious combinations: propose 3 type pairings for this visual direction, with heading/body/accent roles.
- Usage notes: mention any readability, weight, spacing, casing, or brand-fit observations.

Important: exact font identification from an image is approximate. If the exact production font matters, recommend verifying against the source design file or font files.`
}

export const identifyTypographyFromImageTool = createTool({
  id: "identify-typography-from-image",
  description: `Prepare an image for typography identification using the creative agent's vision capabilities.

Use this tool when the user asks to:
- Identify typography or fonts from an image, logo, poster, screenshot, or design export
- Suggest similar fonts from popular font libraries
- Propose harmonious typography pairings based on an image

PDF files are not supported by this tool. Ask the user to export the relevant PDF page as PNG, JPG, WebP, or SVG first.`,
  inputSchema: z.object({
    file: z
      .string()
      .describe("Relative path to the image file inside the workspace"),
    outputLanguage: outputLanguageSchema
      .optional()
      .default("Spanish")
      .describe("Language for the typography analysis"),
    userContext: z
      .string()
      .optional()
      .describe(
        "Optional context such as brand, design medium, or where the type will be used"
      ),
    maxImageWidth: z
      .number()
      .int()
      .min(512)
      .max(2000)
      .optional()
      .default(1400)
      .describe("Maximum width for each image sent to the vision model"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    file: z.string(),
    mediaType: z.string().optional(),
    width: z.number().nullable().optional(),
    height: z.number().nullable().optional(),
    analysisPrompt: z.string().optional(),
    imageBase64: z.string().optional(),
    images: z
      .array(
        z.object({
          page: z.number(),
          mediaType: z.string(),
          imageBase64: z.string(),
          width: z.number(),
          height: z.number(),
        })
      )
      .optional(),
    warnings: z.array(z.string()),
    errors: z.array(z.string()),
  }),
  execute: async (
    { file, outputLanguage = "Spanish", userContext, maxImageWidth = 1400 },
    context: ToolExecutionContext
  ) => {
    const fs = getFilesystem(context)
    const warnings = [
      "Exact font identification from images is approximate; verify with source files or font files for production use.",
    ]

    try {
      const normalizedFile = normalizeWorkspacePath(file)
      const ext = path.posix.extname(normalizedFile).toLowerCase()
      if (ext === ".pdf") {
        return {
          success: false,
          file: normalizedFile,
          warnings,
          errors: [
            "PDF files are not supported for typography identification right now. Export the relevant PDF page as PNG, JPG, WebP, or SVG and run the tool on that image.",
          ],
        }
      }

      if (!supportedInputExtensions.has(ext)) {
        return {
          success: false,
          file: normalizedFile,
          warnings,
          errors: [`Unsupported image format: ${ext || "unknown"}`],
        }
      }

      const exists = await fs.exists(normalizedFile)
      if (!exists) {
        return {
          success: false,
          file: normalizedFile,
          warnings,
          errors: ["File not found in workspace"],
        }
      }

      const inputBuffer = (await fs.readFile(normalizedFile)) as Buffer

      const { data, info } = await sharp(inputBuffer, {
        failOn: "none",
        density: ext === ".svg" ? 192 : undefined,
      })
        .rotate()
        .resize({
          width: maxImageWidth,
          height: maxImageWidth,
          fit: "inside",
          withoutEnlargement: true,
        })
        .flatten({ background: "#FFFFFF" })
        .jpeg({ quality: 90, mozjpeg: true })
        .toBuffer({ resolveWithObject: true })

      return {
        success: true,
        file: normalizedFile,
        mediaType: "image/jpeg",
        width: info.width ?? null,
        height: info.height ?? null,
        analysisPrompt: buildAnalysisPrompt({
          file: normalizedFile,
          outputLanguage,
          userContext,
        }),
        imageBase64: data.toString("base64"),
        images: [
          {
            page: 1,
            mediaType: "image/jpeg",
            imageBase64: data.toString("base64"),
            width: info.width ?? 0,
            height: info.height ?? 0,
          },
        ],
        warnings,
        errors: [],
      }
    } catch (error) {
      return {
        success: false,
        file,
        warnings,
        errors: [error instanceof Error ? error.message : String(error)],
      }
    }
  },
  toModelOutput: (output) => {
    const maybeWrappedOutput =
      output && typeof output === "object" && "output" in output
        ? (output as { output?: unknown }).output
        : output
    const result = maybeWrappedOutput as TypographyToolResult

    const imageParts =
      result.images && result.images.length > 0
        ? result.images
        : result.imageBase64
          ? [
              {
                page: 1,
                imageBase64: result.imageBase64,
                mediaType: result.mediaType || "image/jpeg",
                width: 0,
                height: 0,
              },
            ]
          : []

    if (!result.success || imageParts.length === 0) {
      return {
        type: "text",
        value:
          result.errors?.join("; ") ||
          "Typography image preparation failed. Ask the user for a valid image path.",
      }
    }

    return {
      type: "content",
      value: [
        {
          type: "text",
          text:
            result.analysisPrompt ||
            "Analyze the attached image for typography and suggest similar font alternatives.",
        },
        ...imageParts.map((image) => ({
          type: "image-data",
          data: image.imageBase64,
          mediaType: image.mediaType || "image/jpeg",
        })),
      ],
    }
  },
})
