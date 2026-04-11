import assert from "node:assert/strict"
import test from "node:test"

import {
  selectBrandManualReferences,
  type BrandManualReferenceEntry,
} from "./select-reference-styles"

const entries: BrandManualReferenceEntry[] = [
  {
    id: "minimal",
    title: "Minimal Grid",
    toneTags: ["modern", "clear"],
    industryTags: ["fintech", "saas"],
    styleTags: ["minimal", "grid"],
    summary: "Structured brand system with calm visual order.",
    paletteNotes: "Dark neutral with soft support colors.",
    typographyNotes: "Sans-serif hierarchy.",
    compositionNotes: "Columns and dividers.",
    previewImagePaths: ["/minimal-1.svg"],
    defaultRank: 2,
  },
  {
    id: "editorial",
    title: "Editorial Serif",
    toneTags: ["premium", "warm"],
    industryTags: ["hospitality", "lifestyle"],
    styleTags: ["editorial", "serif"],
    summary: "Warm and refined with asymmetric pacing.",
    paletteNotes: "Muted neutrals and a rich dark anchor.",
    typographyNotes: "Serif display with quiet body text.",
    compositionNotes: "Offset panels and spacious margins.",
    previewImagePaths: ["/editorial-1.svg"],
    defaultRank: 1,
  },
  {
    id: "bold",
    title: "Bold Contrast",
    toneTags: ["bold", "energetic"],
    industryTags: ["sports", "media"],
    styleTags: ["contrast", "graphic"],
    summary: "High-impact graphic approach.",
    paletteNotes: "Bright accents with dark anchors.",
    typographyNotes: "Dense assertive typography.",
    compositionNotes: "Strong blocks and fast rhythm.",
    previewImagePaths: ["/bold-1.svg"],
    defaultRank: 3,
  },
]

test("selectBrandManualReferences picks the strongest two matches deterministically", () => {
  const result = selectBrandManualReferences({
    entries,
    brandDescription: "Modern fintech platform for professional teams",
    brandTone: "clear confident minimal",
  })

  assert.deepEqual(result.referenceIds, ["minimal", "editorial"])
  assert.equal(result.referenceSummaries.length, 2)
})

test("selectBrandManualReferences falls back to default rank when the prompt is weak", () => {
  const result = selectBrandManualReferences({
    entries,
    brandDescription: "x",
    brandTone: "y",
  })

  assert.deepEqual(result.referenceIds, ["editorial", "minimal"])
})
