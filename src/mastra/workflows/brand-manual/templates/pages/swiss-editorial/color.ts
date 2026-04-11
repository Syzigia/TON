/**
 * Swiss Editorial Color Template
 * Perfect modular grid of color swatches, precise hex labels, clean grouping.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissColorSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  primaryUsage: z.string().min(1).max(72),
  secondaryUsage: z.string().min(1).max(72),
  accentUsage: z.string().min(1).max(72),
})

export type SwissColorSlots = z.infer<typeof swissColorSlotsSchema>

export const swissColorTemplate: BrandManualTemplate<SwissColorSlots> = {
  id: "color-swatch-matrix",
  pageType: "color",
  name: "Swiss Editorial Color",
  logoRoles: ["none", "badge"],
  slotsSchema: swissColorSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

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
        name: "section label",
        x: mX,
        y: mY,
        width: Math.round(W * 0.2),
        text: "COLOR SYSTEM",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "500",
        letterSpacing: 300,
        fill: subtleColor,
      }),
      createLineLayer({
        name: "header hairline",
        x: mX,
        y: mY + Math.round(H * 0.03),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "color title",
        x: mX,
        y: mY + Math.round(H * 0.06),
        width: Math.round(W * 0.35),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.03 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      createTextLayer({
        name: "color intro",
        x: mX,
        y: mY + Math.round(H * 0.13),
        width: Math.round(W * 0.35),
        height: Math.round(H * 0.07),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
    ]

    // Asymmetric Layout: Primary colors are giant overlapping rectangles on the left.
    // Secondary & Accent are tiny strict Pantone grid cards on the right.
    const primaryW = Math.round(W * 0.45)
    // Primary Group
    layers.push(
      createTextLayer({
        name: "primary label",
        x: mX,
        y: Math.round(H * 0.28),
        width: primaryW,
        text: "PRIMARY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 200,
        fill: subtleColor,
      })
    )
    
    // Stack primaries horizontally
    const primaryH = Math.round(H * 0.45)
    const pWidthPerSwatch = Math.round(primaryW / palette.primary.length)
    palette.primary.forEach((color, ci) => {
      const pX = mX + ci * pWidthPerSwatch
      layers.push(
        createRectLayer({
          name: \`primary swatch \${ci + 1}\`,
          x: pX,
          y: Math.round(H * 0.32),
          width: pWidthPerSwatch,
          height: primaryH,
          fill: color,
          radius: 0,
        }),
        createTextLayer({
          name: \`primary hex \${ci + 1}\`,
          x: pX + Math.round(pWidthPerSwatch * 0.05),
          y: Math.round(H * 0.32) + primaryH + Math.round(H * 0.015),
          width: Math.round(pWidthPerSwatch * 0.9),
          text: color.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "700",
          fill: textColor,
        })
      )
    })

    layers.push(
      createTextLayer({
        name: "primary usage",
        x: mX,
        y: Math.round(H * 0.85),
        width: primaryW,
        height: Math.round(H * 0.08),
        text: slots.primaryUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.4,
        fill: textColor,
      })
    )

    // Secondary & Accent on right side in highly strict tiny grids
    const rightColX = Math.round(W * 0.58)
    const smallSwatchW = Math.round(W * 0.1)
    const smallSwatchH = Math.round(H * 0.06)

    // Secondary
    layers.push(
      createTextLayer({
        name: "secondary label",
        x: rightColX,
        y: Math.round(H * 0.15),
        width: Math.round(W * 0.3),
        text: "SECONDARY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 200,
        fill: subtleColor,
      }),
      createLineLayer({
        name: "secondary hairline",
        x: rightColX,
        y: Math.round(H * 0.18),
        width: Math.round(W * 0.35),
        stroke: "#EEEEEE",
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "secondary usage",
        x: rightColX,
        y: Math.round(H * 0.2),
        width: Math.round(W * 0.3),
        height: Math.round(H * 0.06),
        text: slots.secondaryUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.4,
        fill: subtleColor,
      })
    )

    palette.secondary.forEach((color, ci) => {
      const row = Math.floor(ci / 3)
      const col = ci % 3
      const sX = rightColX + col * (smallSwatchW + Math.round(W * 0.02))
      const sY = Math.round(H * 0.28) + row * (smallSwatchH + Math.round(H * 0.06))
      
      layers.push(
        createRectLayer({
          name: \`secondary \${ci + 1}\`,
          x: sX,
          y: sY,
          width: smallSwatchW,
          height: smallSwatchH,
          fill: color,
          radius: Math.round(H * 0.003),
        }),
        createTextLayer({
          name: \`secondary hex \${ci + 1}\`,
          x: sX,
          y: sY + smallSwatchH + Math.round(H * 0.006),
          width: smallSwatchW,
          text: color.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "500",
          letterSpacing: 100,
          fill: textColor,
        })
      )
    })

    // Accent
    const accentStartY = Math.round(H * 0.58)
    layers.push(
      createTextLayer({
        name: "accent label",
        x: rightColX,
        y: accentStartY,
        width: Math.round(W * 0.3),
        text: "ACCENT",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 200,
        fill: subtleColor,
      }),
      createLineLayer({
        name: "accent hairline",
        x: rightColX,
        y: accentStartY + Math.round(H * 0.03),
        width: Math.round(W * 0.35),
        stroke: palette.primary[0],
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "accent usage",
        x: rightColX,
        y: accentStartY + Math.round(H * 0.05),
        width: Math.round(W * 0.3),
        height: Math.round(H * 0.06),
        text: slots.accentUsage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.4,
        fill: subtleColor,
      })
    )

    palette.accent.forEach((color, ci) => {
      const row = Math.floor(ci / 3)
      const col = ci % 3
      const aX = rightColX + col * (smallSwatchW + Math.round(W * 0.02))
      const aY = accentStartY + Math.round(H * 0.13) + row * (smallSwatchH + Math.round(H * 0.06))
      
      layers.push(
        createRectLayer({
          name: \`accent \${ci + 1}\`,
          x: aX,
          y: aY,
          width: smallSwatchW,
          height: smallSwatchH,
          fill: color,
          radius: Math.round(H * 0.003),
        }),
        createTextLayer({
          name: \`accent hex \${ci + 1}\`,
          x: aX,
          y: aY + smallSwatchH + Math.round(H * 0.006),
          width: smallSwatchW,
          text: color.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "500",
          letterSpacing: 100,
          fill: palette.primary[0],
        })
      )
    })

    return layers
  },
}
