import type { BrandManualTemplate } from "./types"
import type { TemplateStyleId } from "./template-styles"

// Pitch Deck (current/default)
import { coverSplitMonolithTemplate } from "./pages/cover-split-monolith"
import { logoClearspaceLabTemplate } from "./pages/logo-clearspace-lab"
import { colorSwatchMatrixTemplate } from "./pages/color-swatch-matrix"
import { essenceToneCardTemplate } from "./pages/essence-tone-card"
import { typographySpecimenCardsTemplate } from "./pages/typography-specimen-cards"
import { compositionShapeSystemTemplate } from "./pages/composition-shape-system"
import { applicationsMockupCardsTemplate } from "./pages/applications-mockup-cards"
import { rulesDosDontsGridTemplate } from "./pages/rules-dos-donts-grid"

// Brutalist
import { brutalistTemplateRegistry } from "./pages/brutalist"

// Swiss Editorial
import { swissEditorialTemplateRegistry } from "./pages/swiss-editorial"

/** Default (pitch-deck) template set — backward compatible. */
export const templateRegistry: BrandManualTemplate<any>[] = [
  coverSplitMonolithTemplate,
  logoClearspaceLabTemplate,
  colorSwatchMatrixTemplate,
  essenceToneCardTemplate,
  typographySpecimenCardsTemplate,
  compositionShapeSystemTemplate,
  applicationsMockupCardsTemplate,
  rulesDosDontsGridTemplate,
]

/** All style registries keyed by style ID. */
const registriesByStyle: Record<TemplateStyleId, BrandManualTemplate<any>[]> = {
  "pitch-deck": templateRegistry,
  brutalist: brutalistTemplateRegistry,
  "swiss-editorial": swissEditorialTemplateRegistry,
}

/** Get the full template registry for a given style. Falls back to pitch-deck. */
export function getTemplateRegistryByStyle(
  style: TemplateStyleId | undefined
): BrandManualTemplate<any>[] {
  return registriesByStyle[style ?? "pitch-deck"] ?? templateRegistry
}

/** Get a single template by ID, optionally scoped to a style. */
export function getTemplateById(
  id: string,
  style?: TemplateStyleId
): BrandManualTemplate<any> | undefined {
  const registry = getTemplateRegistryByStyle(style)
  return registry.find((template) => template.id === id)
}
