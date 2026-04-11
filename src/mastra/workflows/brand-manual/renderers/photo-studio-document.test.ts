import assert from "node:assert/strict"
import test from "node:test"

import type { BrandManualSpec } from "../steps/generate-manual-spec"
import {
  buildBrandManualDocument,
  persistBrandManualDocument,
} from "./photo-studio-document"

const sampleSpec: BrandManualSpec = {
  stylePack: "minimal-grid",
  canvasFormat: "print-a4-portrait",
  title: "Atlas",
  subtitle: "Clear direction for a modern infrastructure brand",
  intro: "Atlas builds dependable tools for teams that need confident, organized systems.",
  fontPair: {
    heading: "Helvetica Neue",
    body: "Arial",
  },
  pages: [
    {
      type: "cover",
      template: "cover-split-monolith",
      title: "Cover",
      goal: "Brand foundation",
      highlights: ["Logo", "Intro"],
      logoRole: "hero",
    },
    {
      type: "essence",
      template: "essence-tone-card",
      title: "Brand Essence",
      goal: "Define tone",
      highlights: ["Mission", "Attributes"],
      logoRole: "badge",
    },
    {
      type: "logo",
      template: "logo-clearspace-lab",
      title: "Logo System",
      goal: "Control usage",
      highlights: ["Clear space", "Lockups"],
      logoRole: "system",
    },
    {
      type: "color",
      template: "color-swatch-matrix",
      title: "Color System",
      goal: "Define palette",
      highlights: ["Primary", "Accent"],
      logoRole: "none",
    },
    {
      type: "typography",
      template: "typography-specimen-cards",
      title: "Typography",
      goal: "Set hierarchy",
      highlights: ["Heading", "Body"],
      logoRole: "none",
    },
    {
      type: "composition",
      template: "composition-grid-lab",
      title: "Composition",
      goal: "Guide layouts",
      highlights: ["Spacing", "Shapes"],
      logoRole: "none",
    },
    {
      type: "applications",
      template: "applications-mockup-cards",
      title: "Applications",
      goal: "Show usage",
      highlights: ["Do", "Don't"],
      logoRole: "badge",
    },
  ],
  copyBlocks: {
    coverIntro: "Atlas aligns strategy and execution through a disciplined, adaptable visual system.",
    essenceParagraph: "The brand should feel calm, precise, and capable while staying easy to approach.",
    logoParagraph: "Use the logo with generous breathing room and keep it stable across approved fields.",
    colorParagraph: "Color leads hierarchy by assigning clear roles to anchor, support, and accent moments.",
    typographyParagraph: "Typography balances confident display moments with highly readable supporting text.",
    compositionParagraph: "Layouts should feel structured, open, and intentional with consistent spacing logic.",
    applicationsParagraph: "Applications should preserve the core rhythm while adapting to varied formats.",
  },
  paletteRoles: {
    primaryUsage: "Primary colors anchor identity and major surfaces.",
    secondaryUsage: "Secondary colors support structure and quieter modules.",
    accentUsage: "Accent colors highlight actions and key moments only.",
  },
  toneAttributes: ["Precise", "Calm", "Confident"],
  logoRules: {
    clearSpace: "Keep one x-unit of space around the mark.",
    minSize: "Never render the primary logo below 24 px tall.",
    approvedBackgrounds: "Use white, ink, or controlled brand fields.",
    lockupGuidance: "Prefer the horizontal lockup in wide layouts.",
  },
  typographyRules: {
    headingExample: "Systems with clarity",
    bodyExample: "Atlas creates reliable tools for teams that need structure without losing momentum.",
    hierarchy: ["Display for hero statements", "Medium headings for sections", "Body text for utility copy"],
    spacingRule: "Keep 1.2 to 1.3 line height for body copy and tight display tracking.",
  },
  compositionRules: {
    principles: [
      "Build from a calm vertical rhythm.",
      "Use one hero field per page.",
      "Leave whitespace around core messages.",
    ],
    dividerMotif: "Thin rules and rounded blocks",
    shapeLanguage: "Rounded rectangles with measured contrast",
    spacingLogic: "Use consistent outer margins with deliberate internal compression.",
  },
  dos: [
    "Use the primary palette to anchor large surfaces.",
    "Keep logo breathing room consistent.",
    "Preserve strong typographic hierarchy.",
  ],
  donts: [
    "Do not stretch or crowd the logo.",
    "Do not overuse accent color.",
    "Do not mix unrelated type styles.",
  ],
  applicationCards: [
    { title: "Website", description: "Hero layout with strong hierarchy and calm support blocks." },
    { title: "Social", description: "Compressed cards that preserve contrast and logo visibility." },
    { title: "Deck", description: "Structured slides with measured spacing and graphic emphasis." },
  ],
}

function createMemoryFilesystem(initialFiles: Record<string, string | Uint8Array>) {
  const files = new Map<string, string | Uint8Array>(Object.entries(initialFiles))

  return {
    files,
    async exists(filePath: string) {
      return files.has(filePath)
    },
    async readFile(filePath: string) {
      const value = files.get(filePath)
      if (typeof value === "undefined") {
        throw new Error(`Missing file: ${filePath}`)
      }
      return typeof value === "string" ? Buffer.from(value) : value
    },
    async writeFile(filePath: string, content: string | Uint8Array) {
      files.set(filePath, content)
    },
    async mkdir() {},
    async readdir() {
      return []
    },
  } as any
}

const svgLogo = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80" viewBox="0 0 240 80"><rect width="240" height="80" rx="16" fill="#0F172A"/><rect x="24" y="24" width="84" height="32" rx="8" fill="#22C55E"/></svg>`
const pngLogo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==",
  "base64"
)

test("buildBrandManualDocument creates a valid section-driven Photo Studio document", () => {
  const result = buildBrandManualDocument({
    documentName: "Atlas Brand Manual",
    logo: {
      path: "logos/atlas.svg",
      width: 240,
      height: 80,
      isSvg: true,
    },
    palette: {
      primary: ["#0F172A"],
      secondary: ["#D8E3F0"],
      accent: ["#22C55E"],
    },
    spec: sampleSpec,
    warnings: [],
  })

  assert.equal(result.document.version, 7)
  assert.equal(result.document.pages.length, sampleSpec.pages.length)
  assert.equal(result.document.activePageId, result.document.pages[0]?.id)

  let logoLayerCount = 0

  for (const page of result.document.pages) {
    assert.doesNotMatch(page.canvas.background, /linear-gradient/)
    assert.ok(page.layers.order.length > 0)
    for (const layerId of page.layers.order) {
      const layer = page.layers.entities[layerId]
      assert.ok(layer)
      assert.match(layer.type, /^(text|image|shape)$/)
      if (layer.type === "image" && layer.workspacePath === "logos/atlas.svg") {
        logoLayerCount += 1
      }
      if ("fill" in layer) {
        assert.doesNotMatch(layer.fill, /linear-gradient/)
      }
    }
  }

  assert.ok(logoLayerCount >= 2)
})

test("buildBrandManualDocument preserves original SVG colors on main logo placements", () => {
  const darkSpec: BrandManualSpec = {
    ...sampleSpec,
    stylePack: "dark-minimal",
  }

  const result = buildBrandManualDocument({
    documentName: "Atlas Brand Manual",
    logo: {
      path: "logos/atlas.svg",
      width: 240,
      height: 80,
      isSvg: true,
    },
    palette: {
      primary: ["#0F172A"],
      secondary: ["#D8E3F0"],
      accent: ["#22C55E"],
    },
    spec: darkSpec,
    warnings: [],
  })

  const coverPage = result.document.pages[0]
  assert.ok(coverPage)
  const coverLogo = Object.values(coverPage.layers.entities).find(
    (layer) => layer.type === "image" && layer.name === "cover logo"
  )
  assert.equal(coverLogo?.type, "image")
  if (coverLogo?.type === "image") {
    assert.equal(coverLogo.tintColor, null)
  }
})

test("persistBrandManualDocument stores svg-based manuals and returns the editor URL", async () => {
  const filesystem = createMemoryFilesystem({
    "logos/atlas.svg": svgLogo,
  })

  const result = await persistBrandManualDocument({
    filesystem,
    projectId: "project-123",
    brandName: "Atlas",
    documentName: "Atlas Brand Manual",
    logoPath: "logos/atlas.svg",
    palette: {
      primary: ["#0F172A"],
      secondary: ["#D8E3F0"],
      accent: ["#22C55E"],
    },
    spec: sampleSpec,
    referenceIds: ["minimal-grid-neutral", "editorial-serif-warm"],
    warnings: [],
  })

  assert.equal(result.success, true)
  assert.equal(result.pageCount, 7)
  assert.equal(result.editorUrl.startsWith("/dashboard/project-123/studio/editor?doc="), true)
  assert.equal(result.outputPath.startsWith(".studio/photo-studio/documents/"), true)
  assert.equal(result.warnings.length, 0)
})

test("persistBrandManualDocument warns when the logo is raster", async () => {
  const filesystem = createMemoryFilesystem({
    "logos/atlas.png": pngLogo,
  })

  const result = await persistBrandManualDocument({
    filesystem,
    projectId: "project-123",
    brandName: "Atlas",
    documentName: "Atlas Brand Manual",
    logoPath: "logos/atlas.png",
    palette: {
      primary: ["#0F172A"],
      secondary: ["#D8E3F0"],
      accent: ["#22C55E"],
    },
    spec: sampleSpec,
    referenceIds: ["minimal-grid-neutral", "editorial-serif-warm"],
    warnings: [],
  })

  assert.equal(result.success, true)
  assert.equal(
    result.warnings.includes(
      "Raster logo detected: monochrome logo variants were skipped on the logo page."
    ),
    true
  )
})
