/**
 * Brutalist Template Set
 * All templates share the same IDs as pitch-deck but with raw, unpolished visual language.
 */
export { brutalistCoverTemplate } from "./cover"
export { brutalistEssenceTemplate } from "./essence"
export { brutalistLogoTemplate } from "./logo"
export { brutalistColorTemplate } from "./color"
export { brutalistTypographyTemplate } from "./typography"
export { brutalistCompositionTemplate } from "./composition"
export { brutalistApplicationsTemplate } from "./applications"
export { brutalistRulesTemplate } from "./rules"

import type { BrandManualTemplate } from "../../types"
import { brutalistCoverTemplate } from "./cover"
import { brutalistEssenceTemplate } from "./essence"
import { brutalistLogoTemplate } from "./logo"
import { brutalistColorTemplate } from "./color"
import { brutalistTypographyTemplate } from "./typography"
import { brutalistCompositionTemplate } from "./composition"
import { brutalistApplicationsTemplate } from "./applications"
import { brutalistRulesTemplate } from "./rules"

export const brutalistTemplateRegistry: BrandManualTemplate<any>[] = [
  brutalistCoverTemplate,
  brutalistEssenceTemplate,
  brutalistLogoTemplate,
  brutalistColorTemplate,
  brutalistTypographyTemplate,
  brutalistCompositionTemplate,
  brutalistApplicationsTemplate,
  brutalistRulesTemplate,
]
