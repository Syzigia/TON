import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"

import { createStep } from "@mastra/core/workflows"
import z from "zod"

import { brandManualPlannerAgent } from "../agent"
import {
  brandManualFontFamilies,
  brandManualStylePacks,
} from "../templates/style-packs"
import { referenceSelectionSchema } from "./select-reference-styles"

/** S3 prefix where brand manual reference PDFs are stored (shared, not user-scoped). */
const BRAND_MANUAL_REFERENCES_S3_PREFIX = "brand-manual-references"

const shortLine = z.string().min(1).max(72)
const captionLine = z.string().min(1).max(40)
const paragraphLine = z.string().min(1).max(220)
const stylePackIds = Object.keys(brandManualStylePacks) as Array<
  keyof typeof brandManualStylePacks
>

// Supported canvas formats for brand manuals.
// portrait = tall traditional brand book; landscape = wide modern/presentation format.
const brandManualCanvasFormats = [
  "print-a4-portrait",
  "print-a4-landscape",
] as const
export type BrandManualCanvasFormat = (typeof brandManualCanvasFormats)[number]

export const brandManualSpecSchema = z.object({
  stylePack: z.enum(stylePackIds),
  canvasFormat: z.enum(brandManualCanvasFormats),
  title: z.string().min(1).max(80),
  subtitle: z.string().min(1).max(80),
  intro: paragraphLine,
  fontPair: z.object({
    heading: z.enum(brandManualFontFamilies),
    body: z.enum(brandManualFontFamilies),
  }),
  pageDefinitions: z
    .array(
      z.object({
        title: captionLine,
        goal: shortLine,
        highlights: z.array(shortLine).min(2).max(4),
      })
    )
    .length(7),
  copyBlocks: z.object({
    coverIntro: paragraphLine,
    essenceParagraph: paragraphLine,
    logoParagraph: paragraphLine,
    colorParagraph: paragraphLine,
    typographyParagraph: paragraphLine,
    compositionParagraph: paragraphLine,
    applicationsParagraph: paragraphLine,
  }),
  paletteRoles: z.object({
    primaryUsage: shortLine,
    secondaryUsage: shortLine,
    accentUsage: shortLine,
  }),
  toneAttributes: z.array(captionLine).min(3).max(5),
  logoRules: z.object({
    clearSpace: shortLine,
    minSize: shortLine,
    approvedBackgrounds: shortLine,
    lockupGuidance: shortLine,
  }),
  typographyRules: z.object({
    headingExample: captionLine,
    bodyExample: paragraphLine,
    hierarchy: z.array(shortLine).length(3),
    spacingRule: shortLine,
  }),
  compositionRules: z.object({
    principles: z.array(shortLine).min(3).max(4),
    dividerMotif: captionLine,
    shapeLanguage: captionLine,
    spacingLogic: shortLine,
  }),
  dos: z.array(shortLine).length(3),
  donts: z.array(shortLine).length(3),
  applicationCards: z
    .array(
      z.object({
        title: captionLine,
        description: shortLine,
      })
    )
    .length(3),
})

export type BrandManualSpec = z.infer<typeof brandManualSpecSchema>

/** Lazy singleton S3 client for reading reference PDFs from the shared R2 bucket. */
function getReferenceS3Client(): S3Client | null {
  const endpoint = process.env.S3_ENDPOINT
  const accessKeyId = process.env.S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY
  const region = process.env.S3_REGION || "auto"
  if (!endpoint || !accessKeyId || !secretAccessKey) return null
  return new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  })
}

/**
 * Loads PDF bytes from Cloudflare R2 for a reference entry.
 * The pdfPath in the manifest is like "/Manual_spotify.pdf" — strip the leading slash
 * and prepend the BRAND_MANUAL_REFERENCES_S3_PREFIX to get the full S3 key.
 */
async function tryLoadReferencePdfBytes(pdfPath: string | null | undefined): Promise<Buffer | null> {
  if (!pdfPath) return null
  const bucket = process.env.S3_BUCKET
  if (!bucket) return null

  const s3 = getReferenceS3Client()
  if (!s3) return null

  // Normalize: strip leading slash, build key like "brand-manual-references/Manual_spotify.pdf"
  const filename = pdfPath.replace(/^\//, "")
  const s3Key = `${BRAND_MANUAL_REFERENCES_S3_PREFIX}/${filename}`

  try {
    const response = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: s3Key })
    )
    if (!response.Body) return null
    // Stream to buffer
    const chunks: Uint8Array[] = []
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  } catch {
    // File not found in R2 or any other error — gracefully skip
    return null
  }
}

export const generateManualSpecStep = createStep({
  id: "generate-manual-spec",
  inputSchema: referenceSelectionSchema,
  outputSchema: z.object({
    spec: brandManualSpecSchema,
    references: referenceSelectionSchema,
  }),
  execute: async ({ inputData, getInitData }) => {
    const initData = getInitData<{
      brandName: string
      brandDescription: string
      brandTone: string
      logoAnalysis: {
        format: string
        width: number | null
        height: number | null
        colors: string[]
        notes: string[]
      }
      palette: {
        primary: string[]
        secondary: string[]
        accent: string[]
      }
    }>()

    // Build style pack options block for the prompt
    const stylePackOptions = stylePackIds
      .map((id) => {
        const pack = brandManualStylePacks[id]
        return `  • ${id} — ${pack.description}`
      })
      .join("\n")

    const prompt = `
You are designing a brand manual for a creative editor (Photo Studio).
The output will be rendered into real pages with text, color swatches, logo placements, and shape blocks.
Every field you produce directly affects the visual output — make thoughtful, brand-specific decisions.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND INPUT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Brand name      : ${initData.brandName}
Description     : ${initData.brandDescription}
Tone            : ${initData.brandTone}
Primary palette : ${initData.palette.primary.join(", ")}
Secondary color : ${initData.palette.secondary.join(", ")}
Accent color    : ${initData.palette.accent.join(", ")}
Logo format     : ${initData.logoAnalysis.format} (${initData.logoAnalysis.width ?? "?"}×${initData.logoAnalysis.height ?? "?"} px)
Logo notes      : ${initData.logoAnalysis.notes.join(" ")}
${initData.logoAnalysis.colors.length > 0 ? `Logo palette    : ${initData.logoAnalysis.colors.join(", ")}` : ""}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL REFERENCE DIRECTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Two reference styles have been selected for this brand. Use them as inspiration for layout decisions, 
typographic pacing, and visual hierarchy — but do NOT copy their content or mention them explicitly.

${inputData.referenceSummaries.map((summary, i) => `Reference ${i + 1}:\n${summary}`).join("\n\n")}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STYLE PACK OPTIONS (pick one):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${stylePackOptions}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CANVAS FORMAT OPTIONS (pick one):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  • print-a4-portrait  — Tall vertical format (21×29.7cm). Best for print-first, editorial, formal brands.
  • print-a4-landscape — Wide horizontal format (29.7×21cm). Best for digital-first, modern, cinematic brands with wide logos.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
RENDERING RULES (how your choices map to the visual output)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• stylePack controls: page background colors, card fill colors, card corner radius, font defaults, divider color.
  The primary brand colors are overlaid ON TOP of the style pack backgrounds as accents and swatches.
• canvasFormat controls: page aspect ratio. Portrait = tall pages. Landscape = wide cinematic pages.
• copyBlocks are rendered as actual text paragraphs on each page — write them as a professional brand copywriter would.
• logoRules appear as labeled text blocks on the Logo System page — keep them specific and practical.
• toneAttributes appear as pill-shaped chips on the Brand Essence page — keep them to 1–2 words each.
• applicationCards are rendered as cards on the last page — each needs a real-world scenario title and description.
• compositionRules.dividerMotif appears as a styled text label — make it a distinctive, short design concept name.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FIELD CONSTRAINTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• subtitle          → max 80 chars
• intro             → max 220 chars  
• all copyBlocks    → max 220 chars each
• goal/highlights   → max 72 chars each
• captions/labels   → max 40 chars each
• Page order (fixed): Cover → Brand Essence → Logo System → Color System → Typography → Composition → Applications

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
QUALITY REQUIREMENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Every copyBlock must sound like it was written by a professional brand strategist, NOT generic AI filler.
• The stylePack, fontPair, and tone must be mutually consistent.
• dos and donts must be concrete and brand-specific — avoid vague rules like "Use brand colors consistently."
• applicationCards must reflect real-world scenarios relevant to this brand's actual industry.
• If the brand primary palette is dark, ensure the stylePack background complements (don't clash) it.
    `.trim()

    // Build the user message — attach PDFs as file parts for Gemini multimodal reading
    type FilePart = { type: "file"; mimeType: string; data: Uint8Array }
    type TextPart = { type: "text"; text: string }
    type UserContentPart = TextPart | FilePart

    const userContent: UserContentPart[] = [{ type: "text", text: prompt }]

    // Attempt to attach reference PDFs for multimodal context (Gemini reads PDF bytes)
    for (const pdfPath of inputData.referencePdfPaths) {
      const pdfBytes = await tryLoadReferencePdfBytes(pdfPath)
      if (pdfBytes) {
        userContent.push({
          type: "file",
          mimeType: "application/pdf",
          data: new Uint8Array(pdfBytes),
        })
      }
    }

    // If we only have text (no PDFs loaded), pass the prompt as a plain string (faster path)
    const messageInput =
      userContent.length === 1 && userContent[0]?.type === "text"
        ? (userContent[0] as TextPart).text
        : [{ role: "user" as const, content: userContent }]

    const result = await brandManualPlannerAgent.generate(messageInput, {
      structuredOutput: { schema: brandManualSpecSchema },
    })

    return {
      spec: await result.object,
      references: inputData,
    }
  },
})
