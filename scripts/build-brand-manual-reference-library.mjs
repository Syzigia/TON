import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

const rootDir = process.cwd()
const outputDir = path.join(rootDir, "public", "brand-manual-reference-library")
const previewDir = path.join(outputDir, "previews")

const manifest = {
  version: 1,
  updatedAt: new Date().toISOString(),
  entries: [
    {
      id: "minimal-grid-neutral",
      title: "Minimal Grid Neutral",
      toneTags: ["modern", "clear", "precise", "confident"],
      industryTags: ["fintech", "saas", "technology", "professional"],
      styleTags: ["minimal", "grid", "neutral", "clean"],
      summary:
        "Structured layouts with restrained contrast, deliberate whitespace, and pragmatic visual rhythm.",
      paletteNotes:
        "Lead with one dark anchor, one pale neutral, and one restrained accent for emphasis.",
      typographyNotes:
        "Use clean sans-serif hierarchy with crisp uppercase labels and large functional headings.",
      compositionNotes:
        "Favor columns, spacing systems, divider lines, and large calm fields of color.",
      previewImagePaths: [
        "/brand-manual-reference-library/previews/minimal-grid-neutral-1.svg",
        "/brand-manual-reference-library/previews/minimal-grid-neutral-2.svg",
      ],
      defaultRank: 1,
    },
    {
      id: "editorial-serif-warm",
      title: "Editorial Serif Warm",
      toneTags: ["premium", "editorial", "warm", "elegant"],
      industryTags: ["hospitality", "fashion", "lifestyle", "wellness"],
      styleTags: ["editorial", "serif", "asymmetric", "refined"],
      summary:
        "Warm editorial pacing with asymmetric blocks, larger margins, and expressive typographic contrast.",
      paletteNotes:
        "Use softened neutrals with one sophisticated dark hue and a muted supporting tone.",
      typographyNotes:
        "Pair a serif display heading with a readable serif or humanist body style.",
      compositionNotes:
        "Use offset panels, oversized headings, and quiet image or logo stages inside cards.",
      previewImagePaths: [
        "/brand-manual-reference-library/previews/editorial-serif-warm-1.svg",
        "/brand-manual-reference-library/previews/editorial-serif-warm-2.svg",
      ],
      defaultRank: 2,
    },
    {
      id: "bold-contrast-graphic",
      title: "Bold Contrast Graphic",
      toneTags: ["bold", "energetic", "graphic", "assertive"],
      industryTags: ["sports", "media", "consumer", "events"],
      styleTags: ["contrast", "geometric", "graphic", "high-impact"],
      summary:
        "High-impact compositions with geometric blocks, sharp hierarchy, and louder contrast moments.",
      paletteNotes:
        "Use one commanding dark, one vivid accent, and one bright support color sparingly.",
      typographyNotes:
        "Favor assertive display typography with dense scale changes and clear utility copy.",
      compositionNotes:
        "Build momentum with diagonal energy, layered blocks, and strong callout modules.",
      previewImagePaths: [
        "/brand-manual-reference-library/previews/bold-contrast-graphic-1.svg",
        "/brand-manual-reference-library/previews/bold-contrast-graphic-2.svg",
      ],
      defaultRank: 3,
    },
  ],
}

await mkdir(previewDir, { recursive: true })
await writeFile(
  path.join(outputDir, "manifest.json"),
  JSON.stringify(manifest, null, 2)
)

console.log("Brand manual reference manifest refreshed.")
