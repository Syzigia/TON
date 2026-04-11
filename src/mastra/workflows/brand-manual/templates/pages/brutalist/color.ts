/**
 * Brutalist Color Template
 * Full-width color bands with no borders, monospaced hex overlay, stark grouping.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const brutalistColorSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  primaryUsage: z.string().min(1).max(72),
  secondaryUsage: z.string().min(1).max(72),
  accentUsage: z.string().min(1).max(72),
})

export type BrutalistColorSlots = z.infer<typeof brutalistColorSlotsSchema>

export const brutalistColorTemplate: BrandManualTemplate<BrutalistColorSlots> = {
  id: "color-swatch-matrix",
  pageType: "color",
  name: "Brutalist Color",
  logoRoles: ["none", "badge"],
  slotsSchema: brutalistColorSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"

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
        width: Math.round(W * 0.6),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 200,
        fill: textColor,
      }),
      createTextLayer({
        name: "color intro",
        x: mX,
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.08),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.5,
        fill: "#666666",
      }),
    ]

    // Color bands — full-width stark bands from the left
    const bandStartY = Math.round(H * 0.28)
    const groups = [
      { title: "PRIMARY", colors: palette.primary, usage: slots.primaryUsage },
      { title: "SECONDARY", colors: palette.secondary, usage: slots.secondaryUsage },
      { title: "ACCENT", colors: palette.accent, usage: slots.accentUsage },
    ]

    let currentY = bandStartY
    groups.forEach((group) => {
      // Group label
      layers.push(
        createTextLayer({
          name: `${group.title} label`,
          x: mX,
          y: currentY,
          width: Math.round(W * 0.3),
          text: group.title,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.009),
          fontWeight: "700",
          letterSpacing: 300,
          fill: "#666666",
        })
      )
      currentY += Math.round(H * 0.035)

      // Color bands — full width, stacked
      const bandH = Math.round(H * 0.08)
      group.colors.forEach((color, ci) => {
        layers.push(
          createRectLayer({
            name: `${group.title} band ${ci + 1}`,
            x: mX,
            y: currentY,
            width: W - mX * 2,
            height: bandH,
            fill: color,
            radius: 0,
          }),
          // Hex label overlay — monospaced, pinned right
          createTextLayer({
            name: `${group.title} hex ${ci + 1}`,
            x: W - mX - Math.round(W * 0.15),
            y: currentY + Math.round(bandH * 0.3),
            width: Math.round(W * 0.14),
            text: color.toUpperCase(),
            fontFamily: "Courier New",
            fontSize: Math.round(H * 0.014),
            fontWeight: "900",
            textAlign: "right",
            fill: "#FFFFFF",
          })
        )
        currentY += bandH + Math.round(H * 0.008)
      })

      // Usage note
      layers.push(
        createTextLayer({
          name: `${group.title} usage`,
          x: mX,
          y: currentY,
          width: Math.round(W * 0.6),
          text: group.usage,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.009),
          lineHeight: 1.4,
          fill: "#666666",
        })
      )
      currentY += Math.round(H * 0.05)
    })

    return layers
  },
}
