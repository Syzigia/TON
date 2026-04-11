/**
 * Brutalist Essence Template
 * Massive numerals, raw pillars without borders, stark text, grid-breaking layout.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, createImageLayer, mixHex } from "../../primitives"

export const brutalistEssenceSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  body: z.string().min(1).max(220),
  toneAttributes: z.array(z.string().min(1).max(40)).min(1).max(6),
})

export type BrutalistEssenceSlots = z.infer<typeof brutalistEssenceSlotsSchema>

export const brutalistEssenceTemplate: BrandManualTemplate<BrutalistEssenceSlots> = {
  id: "essence-tone-card",
  pageType: "essence",
  name: "Brutalist Essence",
  logoRoles: ["badge", "watermark"],
  slotsSchema: brutalistEssenceSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"
    const subtleColor = "#666666"

    const numPillars = Math.min(slots.toneAttributes.length, 6)
    const gap = Math.round(W * 0.015)
    const availableW = W - mX * 2 - gap * (numPillars - 1)
    const pillarW = Math.round(availableW / numPillars)
    const pillarH = Math.round(H * 0.5)
    const pillarY = Math.round(H * 0.42)

    const layers = [
      createRectLayer({
        name: "essence background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Giant oversized page number — bleeds
      createTextLayer({
        name: "giant page number",
        x: Math.round(W * 0.6),
        y: -Math.round(H * 0.05),
        width: Math.round(W * 0.5),
        text: "02",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.7),
        fontWeight: "900",
        lineHeight: 0.8,
        fill: "#111111",
      }),
      // Title — uppercase, stark
      createTextLayer({
        name: "essence title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.6),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.045 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 200,
        fill: textColor,
      }),
      // Raw horizontal rule
      createLineLayer({
        name: "raw divider",
        x: mX,
        y: mY + Math.round(H * 0.09),
        width: Math.round(W * 0.25),
        stroke: palette.primary[0],
        strokeWidth: 4,
      }),
      // Intro text — monospaced
      createTextLayer({
        name: "essence intro",
        x: mX,
        y: mY + Math.round(H * 0.14),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.1),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.5,
        fill: subtleColor,
      }),
      // Body text
      createTextLayer({
        name: "essence body",
        x: Math.round(W * 0.55),
        y: mY + Math.round(H * 0.14),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.1),
        text: slots.body,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.4,
        fill: subtleColor,
      }),
    ]

    // Tone attribute pillars — raw, no border-radius, just stark blocks
    slots.toneAttributes.slice(0, 6).forEach((attribute, index) => {
      const px = mX + index * (pillarW + gap)
      layers.push(
        createRectLayer({
          name: `pillar ${index + 1}`,
          x: px,
          y: pillarY,
          width: pillarW,
          height: pillarH,
          fill: index === 0 ? palette.primary[0] : "#141414",
          radius: 0,
        }),
        // Giant index number
        createTextLayer({
          name: `pillar index ${index + 1}`,
          x: px + Math.round(pillarW * 0.1),
          y: pillarY + Math.round(pillarH * 0.08),
          width: Math.round(pillarW * 0.8),
          text: `${index + 1}`,
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.12),
          fontWeight: "900",
          fill: index === 0 ? mixHex(palette.primary[0], "#000000", 0.3) : "#1C1C1C",
        }),
        // Attribute name
        createTextLayer({
          name: `pillar label ${index + 1}`,
          x: px + Math.round(pillarW * 0.1),
          y: pillarY + Math.round(pillarH * 0.75),
          width: Math.round(pillarW * 0.8),
          text: attribute.toUpperCase(),
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.011),
          fontWeight: "700",
          letterSpacing: 200,
          fill: index === 0 ? "#000000" : textColor,
        })
      )
    })

    return layers
  },
}
