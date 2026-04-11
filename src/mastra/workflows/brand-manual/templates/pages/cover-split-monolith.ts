import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../primitives"

export const coverSplitMonolithSlotsSchema = z.object({
  eyebrow: z.string().min(1).max(72),
  title: z.string().min(1).max(80),
  subtitle: z.string().min(1).max(80),
  intro: z.string().min(1).max(220),
})

export type CoverSplitMonolithSlots = z.infer<typeof coverSplitMonolithSlotsSchema>

export const coverSplitMonolithTemplate: BrandManualTemplate<CoverSplitMonolithSlots> = {
  id: "cover-split-monolith",
  pageType: "cover",
  name: "Split Monolith",
  logoRoles: ["hero", "badge"],
  slotsSchema: coverSplitMonolithSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const isLogoSvg = assets.logo.isSvg
    // Deep dark base
    const bg = mixHex("#0A0A0A", palette.primary[0], 0.1)
    const textColor = "#FFFFFF"

    return [
      createRectLayer({
        name: "cover background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // The Oversized Hero Split Circle
      createRectLayer({
        name: "hero split bleed",
        x: Math.round(W * 0.55),
        y: -Math.round(H * 0.2),
        width: Math.round(W * 0.8),
        height: Math.round(H * 1.4),
        fill: palette.primary[0],
        radius: Math.round(W * 0.4), // Massive circle
      }),
      // Watermark in the right
      createImageLayer({
        name: "cover logo watermark",
        x: Math.round(W * 0.6),
        y: Math.round(H * 0.2),
        boxWidth: Math.round(W * 0.3),
        boxHeight: Math.round(H * 0.6),
        asset: assets.logo,
        tintColor: bg,
        opacity: 0.2,
      }),
      createImageLayer({
        name: "cover logo hero minimal",
        x: mX,
        y: mY,
        boxWidth: Math.round(W * 0.12),
        boxHeight: Math.round(H * 0.06),
        asset: assets.logo,
        tintColor: isLogoSvg ? textColor : null,
      }),
      createTextLayer({
        name: "cover eyebrow",
        x: mX,
        y: Math.round(H * 0.28),
        width: Math.round(W * 0.4),
        text: slots.eyebrow.toUpperCase(),
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        fontWeight: "700",
        letterSpacing: 160,
        fill: palette.accent[0], // Pop of color
      }),
      createTextLayer({
        name: "cover title",
        x: mX,
        y: Math.round(H * 0.32),
        width: Math.round(W * 0.5),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.08 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.95,
        letterSpacing: -20,
        fill: textColor,
      }),
      createTextLayer({
        name: "cover subtitle",
        x: mX,
        y: Math.round(H * 0.58),
        width: Math.round(W * 0.45),
        text: slots.subtitle,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.022),
        fontWeight: "500",
        lineHeight: 1.1,
        fill: mixHex(textColor, bg, 0.2),
      }),
      createTextLayer({
        name: "cover intro",
        x: mX,
        y: Math.round(H * 0.66),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.15),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.013),
        lineHeight: 1.4,
        fill: mixHex(textColor, bg, 0.4),
      }),
      createLineLayer({
        name: "footer divider",
        x: mX,
        y: H - Math.round(mY * 1.5),
        width: W - mX * 2,
        stroke: mixHex(textColor, bg, 0.6),
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "footer brand",
        x: mX,
        y: H - Math.round(mY * 1.2),
        width: Math.round(W * 0.3),
        text: `${spec.title} — © ${new Date().getFullYear()}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        letterSpacing: 100,
        fill: mixHex(textColor, bg, 0.5),
      }),
    ]
  },
}
