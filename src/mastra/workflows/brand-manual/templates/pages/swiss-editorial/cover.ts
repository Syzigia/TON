/**
 * Swiss Editorial Cover Template
 * Strict grid, generous whitespace, hairline accents, surgical precision.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissCoverSlotsSchema = z.object({
  eyebrow: z.string().min(1).max(72),
  title: z.string().min(1).max(80),
  subtitle: z.string().min(1).max(80),
  intro: z.string().min(1).max(220),
})

export type SwissCoverSlots = z.infer<typeof swissCoverSlotsSchema>

export const swissCoverTemplate: BrandManualTemplate<SwissCoverSlots> = {
  id: "cover-split-monolith",
  pageType: "cover",
  name: "Swiss Editorial Cover",
  logoRoles: ["hero", "badge"],
  slotsSchema: swissCoverSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    return [
      // Clean warm white background
      createRectLayer({
        name: "cover background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Top accent hairline — full width
      createLineLayer({
        name: "top hairline",
        x: 0,
        y: Math.round(H * 0.06),
        width: W,
        stroke: palette.primary[0],
        strokeWidth: 1,
      }),
      // Logo — precise, small, top-left
      createImageLayer({
        name: "cover logo",
        x: mX,
        y: Math.round(H * 0.09),
        boxWidth: Math.round(W * 0.12),
        boxHeight: Math.round(H * 0.06),
        asset: assets.logo,
        tintColor: assets.logo.isSvg ? textColor : null,
      }),
      // Eyebrow — refined, tracked
      createTextLayer({
        name: "cover eyebrow",
        x: mX,
        y: Math.round(H * 0.22),
        width: Math.round(W * 0.4),
        text: slots.eyebrow.toUpperCase(),
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "500",
        letterSpacing: 250,
        fill: subtleColor,
      }),
      // Hairline under eyebrow
      createLineLayer({
        name: "eyebrow hairline",
        x: mX,
        y: Math.round(H * 0.255),
        width: Math.round(W * 0.08),
        stroke: palette.primary[0],
        strokeWidth: 1,
      }),
      // Title — clean, elegant, generous space above
      createTextLayer({
        name: "cover title",
        x: mX,
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.65),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.055 * pack.headingScale),
        fontWeight: "700",
        lineHeight: 1.05,
        letterSpacing: -10,
        fill: textColor,
      }),
      // Subtitle
      createTextLayer({
        name: "cover subtitle",
        x: mX,
        y: Math.round(H * 0.52),
        width: Math.round(W * 0.45),
        text: slots.subtitle,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.016),
        fontWeight: "400",
        lineHeight: 1.25,
        fill: subtleColor,
      }),
      // Intro — right-aligned column for asymmetric Swiss layout
      createTextLayer({
        name: "cover intro",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.52),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.15),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: mixHex(textColor, bg, 0.4),
      }),
      // Bottom hairline
      createLineLayer({
        name: "bottom hairline",
        x: mX,
        y: H - Math.round(mY * 2),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
      // Footer
      createTextLayer({
        name: "footer brand",
        x: mX,
        y: H - Math.round(mY * 1.5),
        width: Math.round(W * 0.3),
        text: `${spec.title}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "500",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "footer year",
        x: W - mX - Math.round(W * 0.15),
        y: H - Math.round(mY * 1.5),
        width: Math.round(W * 0.15),
        text: `© ${new Date().getFullYear()}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "400",
        textAlign: "right",
        fill: subtleColor,
      }),
      // Subtle primary color bar at very bottom
      createRectLayer({
        name: "bottom color bar",
        x: 0,
        y: H - Math.round(H * 0.008),
        width: W,
        height: Math.round(H * 0.008),
        fill: palette.primary[0],
        radius: 0,
      }),
    ]
  },
}
