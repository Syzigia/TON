import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../primitives"

export const colorSwatchMatrixSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  primaryUsage: z.string().min(1).max(72),
  secondaryUsage: z.string().min(1).max(72),
  accentUsage: z.string().min(1).max(72),
})

export type ColorSwatchMatrixSlots = z.infer<typeof colorSwatchMatrixSlotsSchema>

export const colorSwatchMatrixTemplate: BrandManualTemplate<ColorSwatchMatrixSlots> = {
  id: "color-swatch-matrix",
  pageType: "color",
  name: "Swatch Matrix",
  logoRoles: ["none", "badge"],
  slotsSchema: colorSwatchMatrixSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = mixHex("#0A0A0A", palette.primary[0], 0.15)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.2)

    const layers = [
      createRectLayer({
        name: "color background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      createTextLayer({
        name: "color title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.38),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        fill: textColor,
      }),
      createLineLayer({
        name: "header divider",
        x: mX,
        y: Math.round(H * 0.12),
        width: W - mX * 2,
        stroke: palette.accent[0], // Dynamic accent line
        strokeWidth: 2,
      }),
      createTextLayer({
        name: "color paragraph",
        x: mX,
        y: Math.round(H * 0.155),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.09),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.013),
        lineHeight: 1.35,
        fill: subtleColor,
      }),
    ]

    const swatchGroupW = Math.round(W * 0.25)
    const startY = Math.round(H * 0.3)
    const bandStartY = Math.round(H * 0.45)
    const bandH = Math.round(H * 0.6) // Bleed to bottom

    const swatchGroups = [
      {
        title: "Primary",
        colors: palette.primary,
        note: slots.primaryUsage,
        x: mX,
      },
      {
        title: "Secondary",
        colors: palette.secondary,
        note: slots.secondaryUsage,
        x: mX + swatchGroupW + Math.round(W * 0.03),
      },
      {
        title: "Accent",
        colors: palette.accent,
        note: slots.accentUsage,
        x: mX + (swatchGroupW + Math.round(W * 0.03)) * 2,
      },
    ]

    swatchGroups.forEach((group) => {
      layers.push(
        createTextLayer({
          name: `${group.title} group title`,
          x: group.x,
          y: startY,
          width: swatchGroupW,
          text: group.title.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "900",
          letterSpacing: 180,
          fill: textColor,
        }),
        createTextLayer({
          name: `${group.title} usage note`,
          x: group.x,
          y: startY + Math.round(H * 0.05),
          width: swatchGroupW,
          height: Math.round(H * 0.08),
          text: group.note,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.01),
          lineHeight: 1.3,
          fill: subtleColor,
        })
      )

      const numColors = group.colors.length
      const bandW = swatchGroupW / numColors

      group.colors.forEach((color, index) => {
        const bx = Math.round(group.x + index * bandW)
        layers.push(
          createRectLayer({
            name: `${group.title} band ${index + 1}`,
            x: bx,
            y: bandStartY,
            width: Math.ceil(bandW), // Avoid pixel gaps
            height: bandH,
            fill: color,
            radius: 0,
          }),
          createTextLayer({
            name: `${group.title} hex label ${index + 1}`,
            x: bx + Math.round(bandW * 0.1),
            y: bandStartY + Math.round(H * 0.02),
            width: Math.round(bandW * 0.8),
            text: color.toUpperCase(),
            fontFamily: spec.fontPair.body,
            fontSize: Math.round(H * 0.011),
            fontWeight: "900",
            fill: "#FFFFFF", // Usually visible enough if we assume mixed colors, or can be dark depending on logic.
          })
        )
      })
    })

    return layers
  },
}
