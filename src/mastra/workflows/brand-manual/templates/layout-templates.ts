export const brandManualPageTypes = [
  "cover",
  "essence",
  "logo",
  "color",
  "typography",
  "composition",
  "applications",
  "rules",
] as const

export type BrandManualPageType = (typeof brandManualPageTypes)[number]

export const brandManualLogoRoles = [
  "hero",
  "badge",
  "watermark",
  "system",
  "none",
] as const

export type BrandManualLogoRole = (typeof brandManualLogoRoles)[number]

export const brandManualLayoutTemplateIds = [
  "cover-hero-centered",
  "cover-split-monolith",
  "essence-editorial-statement",
  "essence-tone-card",
  "logo-clearspace-lab",
  "logo-variant-strip",
  "color-swatch-matrix",
  "color-usage-fields",
  "typography-specimen-cards",
  "typography-hierarchy-sheet",
  "composition-grid-lab",
  "composition-shape-system",
  "applications-mockup-cards",
  "applications-channel-system",
  "rules-dos-donts-grid",
] as const

export type BrandManualLayoutTemplateId =
  (typeof brandManualLayoutTemplateIds)[number]

export type BrandManualLayoutTemplate = {
  id: BrandManualLayoutTemplateId
  pageType: BrandManualPageType
  label: string
  description: string
  logoRoles: BrandManualLogoRole[]
}

export const brandManualLayoutTemplates: Record<
  BrandManualLayoutTemplateId,
  BrandManualLayoutTemplate
> = {
  "cover-hero-centered": {
    id: "cover-hero-centered",
    pageType: "cover",
    label: "Hero Centered",
    description:
      "A quiet cover with centered title hierarchy and a prominent logo hero.",
    logoRoles: ["hero"],
  },
  "cover-split-monolith": {
    id: "cover-split-monolith",
    pageType: "cover",
    label: "Split Monolith",
    description:
      "A split-field cover with the logo in a strong visual zone and copy offset.",
    logoRoles: ["hero", "badge"],
  },
  "essence-editorial-statement": {
    id: "essence-editorial-statement",
    pageType: "essence",
    label: "Editorial Statement",
    description:
      "An editorial page led by a brand statement and restrained supporting copy.",
    logoRoles: ["watermark", "none"],
  },
  "essence-tone-card": {
    id: "essence-tone-card",
    pageType: "essence",
    label: "Tone Card",
    description:
      "A structured page with tone chips, a statement, and a small logo anchor.",
    logoRoles: ["badge", "watermark"],
  },
  "logo-clearspace-lab": {
    id: "logo-clearspace-lab",
    pageType: "logo",
    label: "Clearspace Lab",
    description:
      "A logo usage page with a large logo stage, clear-space guides, and rules.",
    logoRoles: ["system", "hero"],
  },
  "logo-variant-strip": {
    id: "logo-variant-strip",
    pageType: "logo",
    label: "Variant Strip",
    description:
      "A logo usage page emphasizing original, ink, and primary variants.",
    logoRoles: ["system", "hero"],
  },
  "color-swatch-matrix": {
    id: "color-swatch-matrix",
    pageType: "color",
    label: "Swatch Matrix",
    description:
      "Color page with grouped primary, secondary, and accent swatches.",
    logoRoles: ["none", "badge"],
  },
  "color-usage-fields": {
    id: "color-usage-fields",
    pageType: "color",
    label: "Usage Fields",
    description:
      "Color page using larger brand-color fields to demonstrate hierarchy.",
    logoRoles: ["badge", "none"],
  },
  "typography-specimen-cards": {
    id: "typography-specimen-cards",
    pageType: "typography",
    label: "Specimen Cards",
    description:
      "Typography page with two large cards for heading and body specimens.",
    logoRoles: ["none"],
  },
  "typography-hierarchy-sheet": {
    id: "typography-hierarchy-sheet",
    pageType: "typography",
    label: "Hierarchy Sheet",
    description:
      "Typography page focused on scale, hierarchy, and usage notes.",
    logoRoles: ["none", "badge"],
  },
  "composition-grid-lab": {
    id: "composition-grid-lab",
    pageType: "composition",
    label: "Grid Lab",
    description:
      "Composition page showing grid discipline, spacing, and modular layout.",
    logoRoles: ["none", "watermark"],
  },
  "composition-shape-system": {
    id: "composition-shape-system",
    pageType: "composition",
    label: "Shape System",
    description:
      "Composition page led by brand shapes, rhythm, and structural motifs.",
    logoRoles: ["watermark", "none"],
  },
  "applications-mockup-cards": {
    id: "applications-mockup-cards",
    pageType: "applications",
    label: "Mockup Cards",
    description:
      "Applications page with three branded cards and logo placements.",
    logoRoles: ["badge", "system"],
  },
  "applications-channel-system": {
    id: "applications-channel-system",
    pageType: "applications",
    label: "Channel System",
    description:
      "Applications page organized around digital and print channel use cases.",
    logoRoles: ["badge", "system"],
  },
  "rules-dos-donts-grid": {
    id: "rules-dos-donts-grid",
    pageType: "rules",
    label: "Dos and Don'ts Grid",
    description:
      "Rules page with explicit correct and incorrect usage guidance.",
    logoRoles: ["badge", "none"],
  },
}

export function getBrandManualTemplatesForType(pageType: BrandManualPageType) {
  return Object.values(brandManualLayoutTemplates).filter(
    (template) => template.pageType === pageType
  )
}

export function templateMatchesPageType(
  templateId: BrandManualLayoutTemplateId,
  pageType: BrandManualPageType
) {
  return brandManualLayoutTemplates[templateId]?.pageType === pageType
}
