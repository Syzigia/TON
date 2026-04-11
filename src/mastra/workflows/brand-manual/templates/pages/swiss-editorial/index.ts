/**
 * Swiss Editorial Template Set
 * All templates share the same IDs as pitch-deck but with Swiss precision aesthetics.
 */
export { swissCoverTemplate } from "./cover"
export { swissEssenceTemplate } from "./essence"
export { swissLogoTemplate } from "./logo"
export { swissColorTemplate } from "./color"
export { swissTypographyTemplate } from "./typography"
export { swissCompositionTemplate } from "./composition"
export { swissApplicationsTemplate } from "./applications"
export { swissRulesTemplate } from "./rules"

import type { BrandManualTemplate } from "../../types"
import { swissCoverTemplate } from "./cover"
import { swissEssenceTemplate } from "./essence"
import { swissLogoTemplate } from "./logo"
import { swissColorTemplate } from "./color"
import { swissTypographyTemplate } from "./typography"
import { swissCompositionTemplate } from "./composition"
import { swissApplicationsTemplate } from "./applications"
import { swissRulesTemplate } from "./rules"

export const swissEditorialTemplateRegistry: BrandManualTemplate<any>[] = [
  swissCoverTemplate,
  swissEssenceTemplate,
  swissLogoTemplate,
  swissColorTemplate,
  swissTypographyTemplate,
  swissCompositionTemplate,
  swissApplicationsTemplate,
  swissRulesTemplate,
]
