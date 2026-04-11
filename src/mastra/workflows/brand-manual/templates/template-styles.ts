export const templateStyleIds = [
  "pitch-deck",
  "brutalist",
  "swiss-editorial",
] as const

export type TemplateStyleId = (typeof templateStyleIds)[number]

export type TemplateStyleMeta = {
  id: TemplateStyleId
  label: string
  description: string
  agentHint: string
}

export const templateStyles: Record<TemplateStyleId, TemplateStyleMeta> = {
  "pitch-deck": {
    id: "pitch-deck",
    label: "Pitch Deck",
    description:
      "Dark cinematic style with oversized watermarks, monolithic shapes, and high-contrast color fields. Inspired by modern startup pitch decks.",
    agentHint:
      "Dramatic, dark backgrounds tinted from brand palette, giant watermark logos, bold split-field covers, accent lines. Best for tech, startups, and bold consumer brands.",
  },
  brutalist: {
    id: "brutalist",
    label: "Brutalista",
    description:
      "Raw, unpolished design with massive typography, broken grids, monospaced labels, and zero decoration. Inspired by brutalist architecture.",
    agentHint:
      "Stark black/white backgrounds, massive blocky type, zero border-radius, monospaced labels, grid intentionally broken, aggressive negative space. Best for disruptive, edgy, and art-forward brands.",
  },
  "swiss-editorial": {
    id: "swiss-editorial",
    label: "Swiss Editorial",
    description:
      "Strict Swiss grid system with generous whitespace, hairline dividers, clean sans-serif typography, and surgical color accents. Precision and elegance.",
    agentHint:
      "Light neutral backgrounds, strict mathematical grid, generous whitespace, hairline rules, restrained typography, color used only as precise accents. Best for luxury, corporate, editorial, and refined brands.",
  },
}

export function isTemplateStyleId(value: string): value is TemplateStyleId {
  return templateStyleIds.includes(value as TemplateStyleId)
}
