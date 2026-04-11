/**
 * Brutalist Cover Template
 * Raw dark background, massive blocky title, monospaced labels, zero radius.
 * Inspired by brutalist architecture — raw concrete, structural honesty.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const brutalistCoverSlotsSchema = z.object({
  eyebrow: z.string().min(1).max(72),
  title: z.string().min(1).max(80),
  subtitle: z.string().min(1).max(80),
  intro: z.string().min(1).max(220),
})

export type BrutalistCoverSlots = z.infer<typeof brutalistCoverSlotsSchema>

export const brutalistCoverTemplate: BrandManualTemplate<BrutalistCoverSlots> = {
  id: "cover-split-monolith",
  pageType: "cover",
  name: "Brutalist Cover",
  logoRoles: ["hero", "badge"],
  slotsSchema: brutalistCoverSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"

    return [
      // Pure black background — no tinting, raw
      createRectLayer({
        name: "cover background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Massive primary color block — bottom-left, raw geometric
      createRectLayer({
        name: "brutalist color slab",
        x: 0,
        y: Math.round(H * 0.7),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.3),
        fill: palette.primary[0],
        radius: 0,
      }),
      // Thin accent bar — top edge
      createRectLayer({
        name: "top accent bar",
        x: 0,
        y: 0,
        width: W,
        height: Math.round(H * 0.008),
        fill: palette.accent[0],
        radius: 0,
      }),
      // Logo — small, monospaced position at top-left
      createImageLayer({
        name: "cover logo badge",
        x: mX,
        y: mY,
        boxWidth: Math.round(W * 0.1),
        boxHeight: Math.round(H * 0.05),
        asset: assets.logo,
        tintColor: assets.logo.isSvg ? textColor : null,
      }),
      // Eyebrow — monospaced, raw
      createTextLayer({
        name: "cover eyebrow",
        x: mX,
        y: Math.round(H * 0.18),
        width: Math.round(W * 0.5),
        text: slots.eyebrow.toUpperCase(),
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.011),
        fontWeight: "700",
        letterSpacing: 300,
        fill: palette.accent[0],
      }),
      // MASSIVE title — takes up ~40% of the page height
      createTextLayer({
        name: "cover title",
        x: mX,
        y: Math.round(H * 0.24),
        width: Math.round(W * 0.85),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.12 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.88,
        letterSpacing: -60,
        fill: textColor,
      }),
      // Subtitle — stark, left-aligned
      createTextLayer({
        name: "cover subtitle",
        x: mX,
        y: Math.round(H * 0.62),
        width: Math.round(W * 0.5),
        text: slots.subtitle,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.018),
        fontWeight: "500",
        lineHeight: 1.15,
        fill: mixHex(textColor, bg, 0.3),
      }),
      // Intro — monospaced feel, right column
      createTextLayer({
        name: "cover intro",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.62),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.15),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.5,
        fill: mixHex(textColor, bg, 0.5),
      }),
      // Bottom-right metadata
      createTextLayer({
        name: "footer brand",
        x: Math.round(W * 0.55),
        y: H - mY - Math.round(H * 0.02),
        width: Math.round(W * 0.4),
        text: `${spec.title} — ${new Date().getFullYear()}`,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        textAlign: "right",
        fill: mixHex(textColor, bg, 0.6),
      }),
    ]
  },
}
