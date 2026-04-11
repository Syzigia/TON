import type { BrandManualTemplate } from "./types"
import { coverSplitMonolithTemplate } from "./pages/cover-split-monolith"
import { logoClearspaceLabTemplate } from "./pages/logo-clearspace-lab"
import { colorSwatchMatrixTemplate } from "./pages/color-swatch-matrix"
import { essenceToneCardTemplate } from "./pages/essence-tone-card"
import { typographySpecimenCardsTemplate } from "./pages/typography-specimen-cards"
import { compositionShapeSystemTemplate } from "./pages/composition-shape-system"
import { applicationsMockupCardsTemplate } from "./pages/applications-mockup-cards"
import { rulesDosDontsGridTemplate } from "./pages/rules-dos-donts-grid"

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

export function getTemplateById(id: string): BrandManualTemplate<any> | undefined {
  return templateRegistry.find((template) => template.id === id)
}
