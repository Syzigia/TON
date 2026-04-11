import { readFile } from "node:fs/promises"
import path from "node:path"

import { createStep } from "@mastra/core/workflows"
import z from "zod"

const brandManualReferenceEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  toneTags: z.array(z.string()),
  industryTags: z.array(z.string()),
  styleTags: z.array(z.string()),
  summary: z.string(),
  paletteNotes: z.string(),
  typographyNotes: z.string(),
  compositionNotes: z.string(),
  previewImagePaths: z.array(z.string()),
  pdfPath: z.string().nullable().optional(),
  defaultRank: z.number().int().nonnegative(),
})

const brandManualReferenceManifestSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  entries: z.array(brandManualReferenceEntrySchema).min(1),
})

export const referenceSelectionSchema = z.object({
  referenceIds: z.array(z.string()).length(2),
  referenceSummaries: z.array(z.string()).length(2),
  /**
   * Public-relative paths to PDF files for the selected references.
   * null entries mean no PDF is available for that reference.
   * These are passed to the spec generator for multimodal context (Gemini can read PDFs).
   */
  referencePdfPaths: z.array(z.string().nullable()).length(2),
})

export type BrandManualReferenceEntry = z.infer<
  typeof brandManualReferenceEntrySchema
>

function normalizeToken(token: string) {
  return token.trim().toLowerCase()
}

function tokenize(text: string) {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9]+/i)
        .map((token) => token.trim())
        .filter((token) => token.length >= 3)
    )
  )
}

function scoreReference(entry: BrandManualReferenceEntry, queryTokens: string[]) {
  const weightedTags = [
    ...entry.toneTags.map((tag) => ({ tag, weight: 4 })),
    ...entry.styleTags.map((tag) => ({ tag, weight: 3 })),
    ...entry.industryTags.map((tag) => ({ tag, weight: 2 })),
  ]

  let score = 0
  for (const { tag, weight } of weightedTags) {
    const normalizedTag = normalizeToken(tag)
    if (
      queryTokens.includes(normalizedTag) ||
      queryTokens.some((token) => normalizedTag.includes(token))
    ) {
      score += weight
    }
  }

  const textBlob = [
    entry.title,
    entry.summary,
    entry.paletteNotes,
    entry.typographyNotes,
    entry.compositionNotes,
  ]
    .join(" ")
    .toLowerCase()

  for (const token of queryTokens) {
    if (textBlob.includes(token)) {
      score += 1
    }
  }

  // Prioritize entries with a real PDF (more visual context for the model)
  if (entry.pdfPath) {
    score += 2
  }

  return score
}

export async function loadBrandManualReferenceManifest() {
  const manifestPath = path.resolve(
    process.cwd(),
    "public/brand-manual-reference-library/manifest.json"
  )
  const raw = await readFile(manifestPath, "utf8")
  return brandManualReferenceManifestSchema.parse(JSON.parse(raw))
}

export function selectBrandManualReferences(params: {
  entries: BrandManualReferenceEntry[]
  brandDescription: string
  brandTone: string
}) {
  const queryTokens = tokenize(
    `${params.brandDescription} ${params.brandTone}`.trim()
  )

  const scored = params.entries
    .map((entry) => ({
      entry,
      score: scoreReference(entry, queryTokens),
    }))
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score
      }

      if (left.entry.defaultRank !== right.entry.defaultRank) {
        return left.entry.defaultRank - right.entry.defaultRank
      }

      return left.entry.id.localeCompare(right.entry.id)
    })

  const strongestScore = scored[0]?.score ?? 0
  const ranked =
    strongestScore > 0
      ? scored
      : [...scored].sort((left, right) => {
          if (left.entry.defaultRank !== right.entry.defaultRank) {
            return left.entry.defaultRank - right.entry.defaultRank
          }

          return left.entry.id.localeCompare(right.entry.id)
        })

  const selected = ranked.slice(0, 2).map((item) => item.entry)
  return {
    referenceIds: selected.map((entry) => entry.id),
    referenceSummaries: selected.map((entry) =>
      [
        `${entry.title}: ${entry.summary}`,
        `Palette: ${entry.paletteNotes}`,
        `Typography: ${entry.typographyNotes}`,
        `Composition: ${entry.compositionNotes}`,
      ].join(" ")
    ),
    referencePdfPaths: selected.map((entry) => entry.pdfPath ?? null),
  }
}

export const selectReferenceStylesStep = createStep({
  id: "select-reference-styles",
  inputSchema: z.object({
    brandDescription: z.string(),
    brandTone: z.string(),
  }),
  outputSchema: referenceSelectionSchema,
  execute: async ({ inputData }) => {
    const manifest = await loadBrandManualReferenceManifest()
    return selectBrandManualReferences({
      entries: manifest.entries,
      brandDescription: inputData.brandDescription,
      brandTone: inputData.brandTone,
    })
  },
})
