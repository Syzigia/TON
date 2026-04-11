/**
 * Brutalist Composition Template
 * Overlapping asymmetric blocks, raw shapes, grid-breaking motifs.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, mixHex } from "../../primitives"

export const brutalistCompositionSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  principles: z.array(z.string().min(1).max(72)).min(1).max(6),
  dividerMotif: z.string().min(1).max(40),
  shapeLanguage: z.string().min(1).max(40),
  spacingLogic: z.string().min(1).max(72),
})

export type BrutalistCompositionSlots = z.infer<typeof brutalistCompositionSlotsSchema>

export const brutalistCompositionTemplate: BrandManualTemplate<BrutalistCompositionSlots> = {
  id: "composition-shape-system",
  pageType: "composition",
  name: "Brutalist Composition",
  logoRoles: ["watermark", "none"],
  slotsSchema: brutalistCompositionSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"

    const layers = [
      createRectLayer({
        name: "composition background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Abstract brutalist shapes — overlapping, raw
      createRectLayer({
        name: "shape block primary",
        x: -Math.round(W * 0.05),
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.35),
        height: Math.round(H * 0.7),
        fill: palette.primary[0],
        radius: 0,
      }),
      createRectLayer({
        name: "shape block dark overlap",
        x: Math.round(W * 0.1),
        y: Math.round(H * 0.55),
        width: Math.round(W * 0.2),
        height: Math.round(H * 0.45),
        fill: "#000000",
        radius: 0,
      }),
      createRectLayer({
        name: "shape accent square",
        x: Math.round(W * 0.22),
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.08),
        height: Math.round(W * 0.08),
        fill: palette.accent[0],
        radius: 0,
      }),
      // Divider motif — floating in shape area
      createTextLayer({
        name: "divider motif",
        x: Math.round(W * 0.02),
        y: Math.round(H * 0.85),
        width: Math.round(W * 0.25),
        text: slots.dividerMotif.toUpperCase(),
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        letterSpacing: 300,
        fill: "#000000",
      }),
      // Right side — content
      createTextLayer({
        name: "composition title",
        x: Math.round(W * 0.4),
        y: mY,
        width: Math.round(W * 0.55),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 200,
        fill: textColor,
      }),
      createTextLayer({
        name: "composition intro",
        x: Math.round(W * 0.4),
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

    // Principles — numbered list, stark
    slots.principles.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `principle num ${index}`,
          x: Math.round(W * 0.4),
          y: Math.round(H * 0.3) + index * Math.round(H * 0.09),
          width: Math.round(W * 0.05),
          text: `${String(index + 1).padStart(2, "0")}`,
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.018),
          fontWeight: "900",
          fill: palette.accent[0],
        }),
        createTextLayer({
          name: `principle text ${index}`,
          x: Math.round(W * 0.46),
          y: Math.round(H * 0.3) + index * Math.round(H * 0.09),
          width: Math.round(W * 0.48),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          lineHeight: 1.35,
          fill: textColor,
        })
      )
    })

    // Bottom section — shape language + spacing
    layers.push(
      createRectLayer({
        name: "bottom divider",
        x: Math.round(W * 0.4),
        y: Math.round(H * 0.84),
        width: Math.round(W * 0.55),
        height: Math.round(H * 0.003),
        fill: palette.primary[0],
        radius: 0,
      }),
      createTextLayer({
        name: "shape language",
        x: Math.round(W * 0.4),
        y: Math.round(H * 0.87),
        width: Math.round(W * 0.25),
        text: `SHAPE: ${slots.shapeLanguage.toUpperCase()}`,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 100,
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "spacing logic",
        x: Math.round(W * 0.68),
        y: Math.round(H * 0.87),
        width: Math.round(W * 0.27),
        text: `SPACING: ${slots.spacingLogic}`,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        letterSpacing: 100,
        fill: textColor,
      })
    )

    return layers
  },
}
