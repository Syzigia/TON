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

    const hierarchyTop = Math.round(H * 0.31)
    const heroX = Math.round(W * 0.52)
    const heroW = Math.round(W * 0.38)
    const heroH = Math.round(H * 0.45)

    layers.push(
      createTextLayer({
        name: "hierarchy label",
        x: mX,
        y: hierarchyTop,
        width: Math.round(W * 0.34),
        text: "COLOR HIERARCHY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        fontWeight: "900",
        letterSpacing: 180,
        fill: textColor,
      }),
      createTextLayer({
        name: "hierarchy note",
        x: mX,
        y: hierarchyTop + Math.round(H * 0.045),
        width: Math.round(W * 0.34),
        height: Math.round(H * 0.07),
        text: slots.primaryUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.3,
        fill: subtleColor,
      }),
      createRectLayer({
        name: "primary hero field",
        x: heroX,
        y: hierarchyTop,
        width: heroW,
        height: heroH,
        fill: palette.primary[0],
        radius: 0,
      }),
      createTextLayer({
        name: "primary hero hex",
        x: heroX + Math.round(heroW * 0.06),
        y: hierarchyTop + Math.round(heroH * 0.08),
        width: Math.round(heroW * 0.8),
        text: palette.primary[0].toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 80,
        fill: "#FFFFFF",
      }),
      createTextLayer({
        name: "primary hero label",
        x: heroX + Math.round(heroW * 0.06),
        y: hierarchyTop + Math.round(heroH * 0.76),
        width: Math.round(heroW * 0.76),
        text: "PRIMARY FIELD",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        fontWeight: "900",
        letterSpacing: 200,
        fill: "#FFFFFF",
      })
    )

    palette.primary.slice(1).forEach((color, index) => {
      const chipW = Math.round(W * 0.12)
      layers.push(
        createRectLayer({
          name: `primary support chip ${index + 1}`,
          x: heroX + heroW - chipW,
          y: hierarchyTop + heroH + index * Math.round(H * 0.055) + Math.round(H * 0.02),
          width: chipW,
          height: Math.round(H * 0.04),
          fill: color,
          radius: 0,
        }),
        createTextLayer({
          name: `primary support hex ${index + 1}`,
          x: heroX,
          y: hierarchyTop + heroH + index * Math.round(H * 0.055) + Math.round(H * 0.028),
          width: Math.round(W * 0.2),
          text: color.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.009),
          fontWeight: "900",
          letterSpacing: 120,
          fill: textColor,
        })
      )
    })

    const secondaryRailX = mX
    palette.secondary.forEach((color, index) => {
      const railY = Math.round(H * 0.48) + index * Math.round(H * 0.055)
      layers.push(
        createRectLayer({
          name: `secondary rail ${index + 1}`,
          x: secondaryRailX,
          y: railY,
          width: Math.round(W * (0.18 + index * 0.025)),
          height: Math.round(H * 0.035),
          fill: color,
          radius: 0,
        }),
        createTextLayer({
          name: `secondary rail hex ${index + 1}`,
          x: secondaryRailX + Math.round(W * 0.21),
          y: railY + Math.round(H * 0.007),
          width: Math.round(W * 0.16),
          text: color.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "900",
          fill: subtleColor,
        })
      )
    })

    layers.push(
      createTextLayer({
        name: "secondary usage",
        x: secondaryRailX,
        y: Math.round(H * 0.72),
        width: Math.round(W * 0.36),
        height: Math.round(H * 0.05),
        text: slots.secondaryUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.3,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "accent usage",
        x: secondaryRailX,
        y: Math.round(H * 0.84),
        width: Math.round(W * 0.36),
        height: Math.round(H * 0.05),
        text: slots.accentUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.3,
        fill: textColor,
      })
    )

    palette.accent.forEach((color, index) => {
      layers.push(
        createRectLayer({
          name: `accent pulse ${index + 1}`,
          x: secondaryRailX + index * Math.round(W * 0.085),
          y: Math.round(H * 0.79),
          width: Math.round(W * 0.065),
          height: Math.round(H * 0.035),
          fill: color,
          radius: 0,
        })
      )
    })

    return layers
  },
}
