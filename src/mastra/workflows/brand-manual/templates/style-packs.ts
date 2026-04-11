export const brandManualFontFamilies = [
  "Arial",
  "Helvetica Neue",
  "Verdana",
  "Trebuchet MS",
  "Tahoma",
  "Georgia",
  "Palatino Linotype",
  "Times New Roman",
  "Garamond",
  "Courier New",
  "Lucida Console",
  "Impact",
] as const

export type BrandManualFontFamily = (typeof brandManualFontFamilies)[number]
export type BrandManualStylePackId =
  | "minimal-grid"
  | "editorial-serif"
  | "bold-contrast"
  | "dark-minimal"
  | "vivid-brand"
  | "corporate-clean"
  | "creative-bold"

export type BrandManualStylePack = {
  id: BrandManualStylePackId
  label: string
  description: string
  headingFont: BrandManualFontFamily
  bodyFont: BrandManualFontFamily
  canvasBackground: string
  pageBackground: string
  panelFill: string
  mutedFill: string
  textColor: string
  subtleTextColor: string
  dividerColor: string
  headingScale: number
  cardRadius: number
  isDark: boolean
}

export const brandManualStylePacks: Record<
  BrandManualStylePackId,
  BrandManualStylePack
> = {
  "minimal-grid": {
    id: "minimal-grid",
    label: "Minimal Grid",
    description:
      "Clean warm-neutral grid layout. Best for tech, SaaS, fintech brands that want a modern yet approachable feel.",
    headingFont: "Helvetica Neue",
    bodyFont: "Arial",
    canvasBackground: "#F6F2EA",
    pageBackground: "#FCFBF7",
    panelFill: "#F0EADF",
    mutedFill: "#E2DDD3",
    textColor: "#111111",
    subtleTextColor: "#5E5A55",
    dividerColor: "#C8C0B4",
    headingScale: 1,
    cardRadius: 22,
    isDark: false,
  },
  "editorial-serif": {
    id: "editorial-serif",
    label: "Editorial Serif",
    description:
      "Warm editorial layout with serif typography. Best for lifestyle, fashion, hospitality, and wellness brands.",
    headingFont: "Georgia",
    bodyFont: "Helvetica Neue",
    canvasBackground: "#F4EEE7",
    pageBackground: "#FBF7F2",
    panelFill: "#EFE2D2",
    mutedFill: "#E6D8C8",
    textColor: "#1F1A17",
    subtleTextColor: "#655C55",
    dividerColor: "#BFAE9A",
    headingScale: 1.06,
    cardRadius: 26,
    isDark: false,
  },
  "bold-contrast": {
    id: "bold-contrast",
    label: "Bold Contrast",
    description:
      "High-impact geometric layout with Impact headings. Best for sports, media, consumer, and events brands.",
    headingFont: "Impact",
    bodyFont: "Arial",
    canvasBackground: "#F2EFE9",
    pageBackground: "#F7F4EF",
    panelFill: "#E4DED4",
    mutedFill: "#D1C8BC",
    textColor: "#141414",
    subtleTextColor: "#5A544D",
    dividerColor: "#9D9488",
    headingScale: 1.14,
    cardRadius: 18,
    isDark: false,
  },
  "dark-minimal": {
    id: "dark-minimal",
    label: "Dark Minimal",
    description:
      "Deep dark canvas with luminous accents and clean sans-serif type. Best for premium, luxury, crypto, or night-economy brands.",
    headingFont: "Helvetica Neue",
    bodyFont: "Arial",
    canvasBackground: "#0E0E0E",
    pageBackground: "#161616",
    panelFill: "#222222",
    mutedFill: "#2C2C2C",
    textColor: "#F5F5F5",
    subtleTextColor: "#A0A0A0",
    dividerColor: "#3A3A3A",
    headingScale: 1.02,
    cardRadius: 20,
    isDark: true,
  },
  "vivid-brand": {
    id: "vivid-brand",
    label: "Vivid Brand",
    description:
      "Vibrant layout where the primary brand color dominates large fields. Best for consumer, music, entertainment, or youth-oriented brands.",
    headingFont: "Trebuchet MS",
    bodyFont: "Verdana",
    canvasBackground: "#FAFAFA",
    pageBackground: "#FFFFFF",
    panelFill: "#F0F0F0",
    mutedFill: "#E8E8E8",
    textColor: "#0A0A0A",
    subtleTextColor: "#555555",
    dividerColor: "#CCCCCC",
    headingScale: 1.08,
    cardRadius: 32,
    isDark: false,
  },
  "corporate-clean": {
    id: "corporate-clean",
    label: "Corporate Clean",
    description:
      "Pure white canvas with hairline rules and conservative structure. Best for law, finance, healthcare, and B2B enterprise brands.",
    headingFont: "Georgia",
    bodyFont: "Arial",
    canvasBackground: "#FFFFFF",
    pageBackground: "#FFFFFF",
    panelFill: "#F4F4F4",
    mutedFill: "#EBEBEB",
    textColor: "#1A1A1A",
    subtleTextColor: "#6C6C6C",
    dividerColor: "#D0D0D0",
    headingScale: 0.96,
    cardRadius: 8,
    isDark: false,
  },
  "creative-bold": {
    id: "creative-bold",
    label: "Creative Bold",
    description:
      "Asymmetric expressive layout with Garamond headlines and vivid rule breaks. Best for agencies, studios, creatives, and arts brands.",
    headingFont: "Garamond",
    bodyFont: "Trebuchet MS",
    canvasBackground: "#FAF6F0",
    pageBackground: "#FFF9F4",
    panelFill: "#F0E8DC",
    mutedFill: "#E5D9CC",
    textColor: "#1C1208",
    subtleTextColor: "#705A45",
    dividerColor: "#C0A882",
    headingScale: 1.18,
    cardRadius: 30,
    isDark: false,
  },
}

export function isBrandManualFontFamily(
  value: string
): value is BrandManualFontFamily {
  return brandManualFontFamilies.includes(value as BrandManualFontFamily)
}
