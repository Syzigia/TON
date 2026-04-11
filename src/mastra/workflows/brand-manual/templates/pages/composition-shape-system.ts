import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, mixHex } from "../primitives"

export const compositionShapeSystemSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  principles: z.array(z.string().min(1).max(72)).min(3).max(4),
  dividerMotif: z.string().min(1).max(40),
  shapeLanguage: z.string().min(1).max(40),
  spacingLogic: z.string().min(1).max(72),
})

export type CompositionShapeSystemSlots = z.infer<typeof compositionShapeSystemSlotsSchema>

export const compositionShapeSystemTemplate: BrandManualTemplate<CompositionShapeSystemSlots> = {
  id: "composition-shape-system",
  pageType: "composition",
  name: "Shape System",
  logoRoles: ["watermark", "none"],
  slotsSchema: compositionShapeSystemSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = mixHex("#020202", palette.primary[0], 0.08)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.2)

    const layers = [
      createRectLayer({
        name: "composition background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Abstract motif
      createRectLayer({
        name: "motif giant ring",
        x: -Math.round(W * 0.1),
        y: Math.round(H * 0.2),
        width: Math.round(W * 0.5),
        height: Math.round(W * 0.5),
        fill: "transparent",
        radius: Math.round(W * 0.25),
        stroke: mixHex("#222222", palette.primary[0], 0.1),
        strokeWidth: 2,
      }),
      createRectLayer({
        name: "motif solid box",
        x: Math.round(W * 0.15),
        y: Math.round(H * 0.45),
        width: Math.round(W * 0.2),
        height: Math.round(H * 0.5),
        fill: palette.primary[0],
        radius: 0,
      }),
      createRectLayer({
        name: "motif solid accent",
        x: Math.round(W * 0.3),
        y: Math.round(H * 0.65),
        width: Math.round(W * 0.1),
        height: Math.round(W * 0.1),
        fill: palette.accent[0],
        radius: Math.round(W * 0.05),
      }),
      // Divider Motif Text floating in abstract coords
      createTextLayer({
        name: "divider motif floating",
        x: Math.round(W * 0.05),
        y: Math.round(H * 0.8),
        width: Math.round(W * 0.2),
        text: slots.dividerMotif.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.012),
        fontWeight: "900",
        letterSpacing: 200,
        fill: mixHex(textColor, bg, 0.2),
      }),
      // Content hierarchy
      createTextLayer({
        name: "composition title",
        x: Math.round(W * 0.45),
        y: mY,
        width: Math.round(W * 0.5),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        textAlign: "right",
        letterSpacing: 100,
        fill: textColor,
      }),
      createTextLayer({
        name: "composition intro",
        x: Math.round(W * 0.45),
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.5),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.35,
        textAlign: "right",
        fill: subtleColor,
      }),
    ]

    // Rules block floating on the right
    const rulesCardX = Math.round(W * 0.45)
    const cardTop = Math.round(H * 0.35)

    slots.principles.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `principle num ${index}`,
          x: rulesCardX,
          y: cardTop + index * Math.round(H * 0.12),
          width: Math.round(W * 0.05),
          text: `0${index + 1}`,
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.015),
          fontWeight: "900",
          fill: palette.accent[0],
        }),
        createTextLayer({
          name: `principle text ${index}`,
          x: rulesCardX + Math.round(W * 0.05),
          y: cardTop + index * Math.round(H * 0.12),
          width: Math.round(W * 0.45),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          lineHeight: 1.3,
          fill: textColor,
        })
      )
    })

    layers.push(
      createRectLayer({
        name: "logic divider",
        x: rulesCardX,
        y: Math.round(H * 0.8),
        width: Math.round(W * 0.5),
        height: 1,
        fill: mixHex(textColor, bg, 0.8),
      }),
      createTextLayer({
        name: "shape language",
        x: rulesCardX,
        y: Math.round(H * 0.85),
        width: Math.round(W * 0.22),
        text: `SHAPE LANGUAGE\n${slots.shapeLanguage}`,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        lineHeight: 1.4,
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "spacing logic",
        x: rulesCardX + Math.round(W * 0.25),
        y: Math.round(H * 0.85),
        width: Math.round(W * 0.22),
        text: `SPACING LOGIC\n${slots.spacingLogic}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.4,
        fill: textColor,
      })
    )

    return layers
  },
}
