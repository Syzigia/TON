import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"

import { createStep } from "@mastra/core/workflows"
import z from "zod"

import { brandManualPlannerAgent } from "../agent"
import {
  brandManualFontFamilies,
  brandManualStylePacks,
} from "../templates/style-packs"
import {
  type BrandManualLayoutTemplateId,
  type BrandManualPageType,
  brandManualLayoutTemplateIds,
  brandManualLayoutTemplates,
  brandManualLogoRoles,
  brandManualPageTypes,
  templateMatchesPageType,
} from "../templates/layout-templates"
import { referenceSelectionSchema } from "./select-reference-styles"
import { coverSplitMonolithSlotsSchema } from "../templates/pages/cover-split-monolith"
import { logoClearspaceLabSlotsSchema } from "../templates/pages/logo-clearspace-lab"
import { colorSwatchMatrixSlotsSchema } from "../templates/pages/color-swatch-matrix"
import { essenceToneCardSlotsSchema } from "../templates/pages/essence-tone-card"
import { typographySpecimenCardsSlotsSchema } from "../templates/pages/typography-specimen-cards"
import { compositionShapeSystemSlotsSchema } from "../templates/pages/composition-shape-system"
import { applicationsMockupCardsSlotsSchema } from "../templates/pages/applications-mockup-cards"
import { rulesDosDontsGridSlotsSchema } from "../templates/pages/rules-dos-donts-grid"

/** S3 prefix where brand manual reference PDFs are stored (shared, not user-scoped). */
const BRAND_MANUAL_REFERENCES_S3_PREFIX = "brand-manual-references"

const shortLine = z.string().min(1).max(72)
const captionLine = z.string().min(1).max(40)
const paragraphLine = z.string().min(1).max(220)
const plannerLine = z.string().min(1)
const stylePackIds = Object.keys(brandManualStylePacks) as Array<
  keyof typeof brandManualStylePacks
>

const basePageSpec = {
  title: captionLine,
  goal: shortLine,
  highlights: z.array(shortLine).min(2).max(4),
  logoRole: z.enum(brandManualLogoRoles),
}

const legacyTemplateIds = brandManualLayoutTemplateIds.filter(
  id => 
    id !== "cover-split-monolith" && 
    id !== "logo-clearspace-lab" && 
    id !== "color-swatch-matrix" &&
    id !== "essence-tone-card" &&
    id !== "typography-specimen-cards" &&
    id !== "composition-shape-system" &&
    id !== "applications-mockup-cards" &&
    id !== "rules-dos-donts-grid"
)

export const brandManualPageSpecSchema = z.discriminatedUnion("template", [
  z.object({
    template: z.literal("cover-split-monolith"),
    type: z.literal("cover"),
    ...basePageSpec,
    slots: coverSplitMonolithSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("logo-clearspace-lab"),
    type: z.literal("logo"),
    ...basePageSpec,
    slots: logoClearspaceLabSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("color-swatch-matrix"),
    type: z.literal("color"),
    ...basePageSpec,
    slots: colorSwatchMatrixSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("essence-tone-card"),
    type: z.literal("essence"),
    ...basePageSpec,
    slots: essenceToneCardSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("typography-specimen-cards"),
    type: z.literal("typography"),
    ...basePageSpec,
    slots: typographySpecimenCardsSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("composition-shape-system"),
    type: z.literal("composition"),
    ...basePageSpec,
    slots: compositionShapeSystemSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("applications-mockup-cards"),
    type: z.literal("applications"),
    ...basePageSpec,
    slots: applicationsMockupCardsSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("rules-dos-donts-grid"),
    type: z.literal("rules"),
    ...basePageSpec,
    slots: rulesDosDontsGridSlotsSchema.optional(),
  }),
  ...legacyTemplateIds.map(id => z.object({
    template: z.literal(id),
    type: z.enum(brandManualPageTypes),
    ...basePageSpec,
  }))
]).superRefine((page, ctx) => {
  if (!templateMatchesPageType(
    page.template as BrandManualLayoutTemplateId,
    page.type as BrandManualPageType
  )) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["template"],
      message: `Template "${page.template}" does not match page type "${page.type}".`,
    })
  }
})

export type BrandManualPageSpec = z.infer<typeof brandManualPageSpecSchema>

const plannerBasePageSpec = {
  title: plannerLine,
  goal: plannerLine,
  highlights: z.array(plannerLine).min(2).max(4),
  logoRole: z.enum(brandManualLogoRoles),
}

const plannerCoverSlotsSchema = z.object({
  eyebrow: plannerLine,
  title: plannerLine,
  subtitle: plannerLine,
  intro: plannerLine,
})

const plannerLogoSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  rules: z.object({
    clearSpace: plannerLine,
    minSize: plannerLine,
    approvedBackgrounds: plannerLine,
    lockupGuidance: plannerLine,
  }),
})

const plannerColorSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  primaryUsage: plannerLine,
  secondaryUsage: plannerLine,
  accentUsage: plannerLine,
})

const plannerEssenceSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  body: plannerLine,
  toneAttributes: z.array(plannerLine).min(1).max(6),
})

const plannerTypographySlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  headingExample: plannerLine,
  bodyExample: plannerLine,
  hierarchy: z.array(plannerLine).min(1).max(5),
  spacingRule: plannerLine,
})

const plannerCompositionSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  principles: z.array(plannerLine).min(1).max(6),
  dividerMotif: plannerLine,
  shapeLanguage: plannerLine,
  spacingLogic: plannerLine,
})

const plannerApplicationsSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  cards: z.array(z.object({
    title: plannerLine,
    description: plannerLine,
  })).min(1).max(4),
  dos: z.array(plannerLine).min(1).max(5),
  donts: z.array(plannerLine).min(1).max(5),
})

const plannerRulesSlotsSchema = z.object({
  title: plannerLine,
  intro: plannerLine,
  dos: z.array(plannerLine).min(1).max(5),
  donts: z.array(plannerLine).min(1).max(5),
})

const brandManualPlannerPageSpecSchema = z.discriminatedUnion("template", [
  z.object({
    template: z.literal("cover-split-monolith"),
    type: z.literal("cover"),
    ...plannerBasePageSpec,
    slots: plannerCoverSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("logo-clearspace-lab"),
    type: z.literal("logo"),
    ...plannerBasePageSpec,
    slots: plannerLogoSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("color-swatch-matrix"),
    type: z.literal("color"),
    ...plannerBasePageSpec,
    slots: plannerColorSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("essence-tone-card"),
    type: z.literal("essence"),
    ...plannerBasePageSpec,
    slots: plannerEssenceSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("typography-specimen-cards"),
    type: z.literal("typography"),
    ...plannerBasePageSpec,
    slots: plannerTypographySlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("composition-shape-system"),
    type: z.literal("composition"),
    ...plannerBasePageSpec,
    slots: plannerCompositionSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("applications-mockup-cards"),
    type: z.literal("applications"),
    ...plannerBasePageSpec,
    slots: plannerApplicationsSlotsSchema.optional(),
  }),
  z.object({
    template: z.literal("rules-dos-donts-grid"),
    type: z.literal("rules"),
    ...plannerBasePageSpec,
    slots: plannerRulesSlotsSchema.optional(),
  }),
  ...legacyTemplateIds.map(id => z.object({
    template: z.literal(id),
    type: z.enum(brandManualPageTypes),
    ...plannerBasePageSpec,
  }))
]).superRefine((page, ctx) => {
  if (!templateMatchesPageType(
    page.template as BrandManualLayoutTemplateId,
    page.type as BrandManualPageType
  )) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["template"],
      message: `Template "${page.template}" does not match page type "${page.type}".`,
    })
  }
})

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
  outputLanguage: z.string().min(2).max(40).optional(),
  title: z.string().min(1).max(80),
  subtitle: z.string().min(1).max(80),
  intro: paragraphLine,
  fontPair: z.object({
    heading: z.enum(brandManualFontFamilies),
    body: z.enum(brandManualFontFamilies),
  }),
  pages: z
    .array(brandManualPageSpecSchema)
    .min(3)
    .max(12)
    .superRefine((pages, ctx) => {
      // Cover is the only truly required page
      if (!pages.some((page) => page.type === "cover")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pages"],
          message: `Missing required page type "cover".`,
        })
      }
      for (const page of pages) {
        if ((page.type === "cover" || page.type === "logo") && page.logoRole === "none") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["pages"],
            message: `${page.type} pages must use the logo.`,
          })
        }
      }
    }),
  copyBlocks: z.object({
    coverIntro: paragraphLine.optional(),
    essenceParagraph: paragraphLine.optional(),
    logoParagraph: paragraphLine.optional(),
    colorParagraph: paragraphLine.optional(),
    typographyParagraph: paragraphLine.optional(),
    compositionParagraph: paragraphLine.optional(),
    applicationsParagraph: paragraphLine.optional(),
  }).optional(),
  paletteRoles: z.object({
    primaryUsage: shortLine,
    secondaryUsage: shortLine,
    accentUsage: shortLine,
  }).optional(),
  toneAttributes: z.array(captionLine).min(1).max(6).optional(),
  logoRules: z.object({
    clearSpace: shortLine,
    minSize: shortLine,
    approvedBackgrounds: shortLine,
    lockupGuidance: shortLine,
  }).optional(),
  typographyRules: z.object({
    headingExample: captionLine,
    bodyExample: paragraphLine,
    hierarchy: z.array(shortLine).min(1).max(5),
    spacingRule: shortLine,
  }).optional(),
  compositionRules: z.object({
    principles: z.array(shortLine).min(1).max(6),
    dividerMotif: captionLine,
    shapeLanguage: captionLine,
    spacingLogic: shortLine,
  }).optional(),
  dos: z.array(shortLine).min(1).max(5).optional(),
  donts: z.array(shortLine).min(1).max(5).optional(),
  applicationCards: z
    .array(
      z.object({
        title: captionLine,
        description: shortLine,
      })
    )
    .min(1).max(4).optional(),
})

export type BrandManualSpec = z.infer<typeof brandManualSpecSchema>

const brandManualPlannerSpecSchema = z.object({
  stylePack: z.enum(stylePackIds),
  canvasFormat: z.enum(brandManualCanvasFormats),
  outputLanguage: plannerLine.optional(),
  title: plannerLine,
  subtitle: plannerLine,
  intro: plannerLine,
  fontPair: z.object({
    heading: z.enum(brandManualFontFamilies),
    body: z.enum(brandManualFontFamilies),
  }),
  pages: z
    .array(brandManualPlannerPageSpecSchema)
    .min(3)
    .max(12)
    .superRefine((pages, ctx) => {
      if (!pages.some((page) => page.type === "cover")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pages"],
          message: `Missing required page type "cover".`,
        })
      }
      for (const page of pages) {
        if ((page.type === "cover" || page.type === "logo") && page.logoRole === "none") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["pages"],
            message: `${page.type} pages must use the logo.`,
          })
        }
      }
    }),
  copyBlocks: z.object({
    coverIntro: plannerLine.optional(),
    essenceParagraph: plannerLine.optional(),
    logoParagraph: plannerLine.optional(),
    colorParagraph: plannerLine.optional(),
    typographyParagraph: plannerLine.optional(),
    compositionParagraph: plannerLine.optional(),
    applicationsParagraph: plannerLine.optional(),
  }).optional(),
  paletteRoles: z.object({
    primaryUsage: plannerLine,
    secondaryUsage: plannerLine,
    accentUsage: plannerLine,
  }).optional(),
  toneAttributes: z.array(plannerLine).min(1).max(6).optional(),
  logoRules: z.object({
    clearSpace: plannerLine,
    minSize: plannerLine,
    approvedBackgrounds: plannerLine,
    lockupGuidance: plannerLine,
  }).optional(),
  typographyRules: z.object({
    headingExample: plannerLine,
    bodyExample: plannerLine,
    hierarchy: z.array(plannerLine).min(1).max(5),
    spacingRule: plannerLine,
  }).optional(),
  compositionRules: z.object({
    principles: z.array(plannerLine).min(1).max(6),
    dividerMotif: plannerLine,
    shapeLanguage: plannerLine,
    spacingLogic: plannerLine,
  }).optional(),
  dos: z.array(plannerLine).min(1).max(5).optional(),
  donts: z.array(plannerLine).min(1).max(5).optional(),
  applicationCards: z
    .array(
      z.object({
        title: plannerLine,
        description: plannerLine,
      })
    )
    .min(1).max(4).optional(),
})

type BrandManualPlannerSpec = z.infer<typeof brandManualPlannerSpecSchema>

function truncateForField(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, " ").trim()
  if (normalized.length <= maxLength) return normalized

  const hardCut = normalized.slice(0, maxLength)
  const wordCut = hardCut.lastIndexOf(" ")
  const cutIndex = wordCut >= Math.floor(maxLength * 0.65) ? wordCut : maxLength
  return (
    hardCut.slice(0, cutIndex).replace(/[.,;:!¿?¡-]+$/u, "").trim() ||
    hardCut.trim() ||
    normalized.slice(0, maxLength)
  )
}

function truncateOptional(value: string | undefined, maxLength: number) {
  return value ? truncateForField(value, maxLength) : undefined
}

function truncateArray(values: string[] | undefined, maxLength: number) {
  return values?.map((value) => truncateForField(value, maxLength))
}

function normalizePageSpec(page: BrandManualPlannerSpec["pages"][number]) {
  const basePage = {
    ...page,
    title: truncateForField(page.title, 40),
    goal: truncateForField(page.goal, 72),
    highlights: page.highlights.map((highlight) => truncateForField(highlight, 72)),
  }

  if (!("slots" in page) || !page.slots) {
    return basePage
  }

  switch (page.template) {
    case "cover-split-monolith":
      return {
        ...basePage,
        slots: {
          eyebrow: truncateForField(page.slots.eyebrow, 72),
          title: truncateForField(page.slots.title, 80),
          subtitle: truncateForField(page.slots.subtitle, 80),
          intro: truncateForField(page.slots.intro, 220),
        },
      }
    case "logo-clearspace-lab":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          rules: {
            clearSpace: truncateForField(page.slots.rules.clearSpace, 72),
            minSize: truncateForField(page.slots.rules.minSize, 72),
            approvedBackgrounds: truncateForField(page.slots.rules.approvedBackgrounds, 72),
            lockupGuidance: truncateForField(page.slots.rules.lockupGuidance, 72),
          },
        },
      }
    case "color-swatch-matrix":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          primaryUsage: truncateForField(page.slots.primaryUsage, 72),
          secondaryUsage: truncateForField(page.slots.secondaryUsage, 72),
          accentUsage: truncateForField(page.slots.accentUsage, 72),
        },
      }
    case "essence-tone-card":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          body: truncateForField(page.slots.body, 220),
          toneAttributes: page.slots.toneAttributes.map((attribute) =>
            truncateForField(attribute, 40)
          ),
        },
      }
    case "typography-specimen-cards":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          headingExample: truncateForField(page.slots.headingExample, 40),
          bodyExample: truncateForField(page.slots.bodyExample, 220),
          hierarchy: page.slots.hierarchy.map((item) => truncateForField(item, 72)),
          spacingRule: truncateForField(page.slots.spacingRule, 72),
        },
      }
    case "composition-shape-system":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          principles: page.slots.principles.map((principle) =>
            truncateForField(principle, 72)
          ),
          dividerMotif: truncateForField(page.slots.dividerMotif, 40),
          shapeLanguage: truncateForField(page.slots.shapeLanguage, 40),
          spacingLogic: truncateForField(page.slots.spacingLogic, 72),
        },
      }
    case "applications-mockup-cards":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          cards: page.slots.cards.map((card) => ({
            title: truncateForField(card.title, 40),
            description: truncateForField(card.description, 72),
          })),
          dos: page.slots.dos.map((item) => truncateForField(item, 72)),
          donts: page.slots.donts.map((item) => truncateForField(item, 72)),
        },
      }
    case "rules-dos-donts-grid":
      return {
        ...basePage,
        slots: {
          title: truncateForField(page.slots.title, 40),
          intro: truncateForField(page.slots.intro, 220),
          dos: page.slots.dos.map((item) => truncateForField(item, 72)),
          donts: page.slots.donts.map((item) => truncateForField(item, 72)),
        },
      }
    default:
      return basePage
  }
}

function normalizePlannerSpec(
  spec: BrandManualPlannerSpec,
  fallbackOutputLanguage?: string
): BrandManualSpec {
  const normalized = {
    ...spec,
    outputLanguage: truncateOptional(
      spec.outputLanguage ?? fallbackOutputLanguage,
      40
    ),
    title: truncateForField(spec.title, 80),
    subtitle: truncateForField(spec.subtitle, 80),
    intro: truncateForField(spec.intro, 220),
    pages: spec.pages.map(normalizePageSpec),
    copyBlocks: spec.copyBlocks
      ? {
          coverIntro: truncateOptional(spec.copyBlocks.coverIntro, 220),
          essenceParagraph: truncateOptional(spec.copyBlocks.essenceParagraph, 220),
          logoParagraph: truncateOptional(spec.copyBlocks.logoParagraph, 220),
          colorParagraph: truncateOptional(spec.copyBlocks.colorParagraph, 220),
          typographyParagraph: truncateOptional(spec.copyBlocks.typographyParagraph, 220),
          compositionParagraph: truncateOptional(spec.copyBlocks.compositionParagraph, 220),
          applicationsParagraph: truncateOptional(spec.copyBlocks.applicationsParagraph, 220),
        }
      : undefined,
    paletteRoles: spec.paletteRoles
      ? {
          primaryUsage: truncateForField(spec.paletteRoles.primaryUsage, 72),
          secondaryUsage: truncateForField(spec.paletteRoles.secondaryUsage, 72),
          accentUsage: truncateForField(spec.paletteRoles.accentUsage, 72),
        }
      : undefined,
    toneAttributes: truncateArray(spec.toneAttributes, 40),
    logoRules: spec.logoRules
      ? {
          clearSpace: truncateForField(spec.logoRules.clearSpace, 72),
          minSize: truncateForField(spec.logoRules.minSize, 72),
          approvedBackgrounds: truncateForField(spec.logoRules.approvedBackgrounds, 72),
          lockupGuidance: truncateForField(spec.logoRules.lockupGuidance, 72),
        }
      : undefined,
    typographyRules: spec.typographyRules
      ? {
          headingExample: truncateForField(spec.typographyRules.headingExample, 40),
          bodyExample: truncateForField(spec.typographyRules.bodyExample, 220),
          hierarchy: spec.typographyRules.hierarchy.map((item) => truncateForField(item, 72)),
          spacingRule: truncateForField(spec.typographyRules.spacingRule, 72),
        }
      : undefined,
    compositionRules: spec.compositionRules
      ? {
          principles: spec.compositionRules.principles.map((principle) =>
            truncateForField(principle, 72)
          ),
          dividerMotif: truncateForField(spec.compositionRules.dividerMotif, 40),
          shapeLanguage: truncateForField(spec.compositionRules.shapeLanguage, 40),
          spacingLogic: truncateForField(spec.compositionRules.spacingLogic, 72),
        }
      : undefined,
    dos: truncateArray(spec.dos, 72),
    donts: truncateArray(spec.donts, 72),
    applicationCards: spec.applicationCards?.map((card) => ({
      title: truncateForField(card.title, 40),
      description: truncateForField(card.description, 72),
    })),
  }

  return brandManualSpecSchema.parse(normalized)
}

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
      pageCount: number
      outputLanguage?: string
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

    const templateOptions = brandManualPageTypes
      .map((pageType) => {
        const templates = Object.values(brandManualLayoutTemplates)
          .filter((template) => template.pageType === pageType)
          .map(
            (template) =>
              `  - ${template.id}: ${template.description} Logo roles: ${template.logoRoles.join(", ")}.`
          )
          .join("\n")
        return `${pageType}:\n${templates}`
      })
      .join("\n\n")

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
Output language : ${initData.outputLanguage ?? "Match the user's language"}
Target pages    : ${initData.pageCount}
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

PAGE TEMPLATE OPTIONS:
${templateOptions}

PAGE STRUCTURE RULES:
- Aim for ${initData.pageCount} pages but use 3-12 if the content benefits from it.
- Required: cover page. Strongly recommended: logo, color, typography.
- Each page.template must match its page.type.
- Cover and logo pages must use the real logo; logoRole must not be none.
- Write every user-facing field in ${initData.outputLanguage ?? "the same language used by the user with the coordinator"}. This includes page titles, goals, highlights, slots, copyBlocks, paletteRoles, logoRules, typographyRules, compositionRules, dos, donts, applicationCards, title, subtitle, and intro.
- Do not default to English unless the user's request was in English.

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
• pages             → 3-12 pages. Recommended order: Cover → Brand Essence → Logo System → Color System → Typography → Composition → Applications/Rules.
• template          → must be one of PAGE TEMPLATE OPTIONS and must match the page type.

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

    async function generateSpecFromMessage(messageInput: string | Array<{
      role: "user"
      content: UserContentPart[]
    }>) {
      const result = await brandManualPlannerAgent.generate(messageInput, {
        structuredOutput: {
          schema: brandManualPlannerSpecSchema,
          // Gemini/OpenRouter rejects provider-native response_format for this
          // multimodal planner call, so inject the JSON schema into the prompt
          // and keep Zod validation local in Mastra.
          jsonPromptInjection: true,
        },
      })
      return normalizePlannerSpec(await result.object, initData.outputLanguage)
    }

    // If we only have text (no PDFs loaded), pass the prompt as a plain string (faster path)
    const messageInput =
      userContent.length === 1 && userContent[0]?.type === "text"
        ? (userContent[0] as TextPart).text
        : [{ role: "user" as const, content: userContent }]

    let spec: BrandManualSpec
    try {
      spec = await generateSpecFromMessage(messageInput)
    } catch (error) {
      if (userContent.length === 1) throw error
      spec = await generateSpecFromMessage(
        `${prompt}\n\nPDF attachment fallback: the provider rejected attached reference PDFs for this request. Use only the reference summaries above for visual direction.`
      )
    }

    console.info("[brand-manual] planner:spec", {
      brandName: initData.brandName,
      stylePack: spec.stylePack,
      canvasFormat: spec.canvasFormat,
      pageCount: spec.pages.length,
      pages: spec.pages.map((page) => ({
        type: page.type,
        template: page.template,
        title: page.title,
        logoRole: page.logoRole,
      })),
      references: inputData.referenceIds,
    })

    return {
      spec,
      references: inputData,
    }
  },
})
