import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../primitives"

export const typographySpecimenCardsSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  headingExample: z.string().min(1).max(40),
  bodyExample: z.string().min(1).max(220),
  hierarchy: z.array(z.string().min(1).max(72)).min(1).max(5),
  spacingRule: z.string().min(1).max(72),
})

export type TypographySpecimenCardsSlots = z.infer<typeof typographySpecimenCardsSlotsSchema>

export const typographySpecimenCardsTemplate: BrandManualTemplate<TypographySpecimenCardsSlots> = {
  id: "typography-specimen-cards",
  pageType: "typography",
  name: "Specimen Cards",
  logoRoles: ["none"],
  slotsSchema: typographySpecimenCardsSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = mixHex("#080808", palette.primary[0], 0.1)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.3)
    const watermarkColor = mixHex(bg, palette.primary[0], 0.08)

    const layers = [
      createRectLayer({
        name: "typography background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // The Giant Watermark Specimen "Aa" on the right side
      createTextLayer({
        name: "giant specimen background",
        x: Math.round(W * 0.45),
        y: Math.round(H * 0.3), // Bleeds off bottom and right
        width: Math.round(W * 0.6), // Allows it to cut off
        text: "Aa",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 1.2), // Masive
        fontWeight: "900",
        lineHeight: 0.8,
        letterSpacing: -200,
        fill: watermarkColor,
      }),
      createTextLayer({
        name: "typography title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.38),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 100,
        fill: textColor,
      }),
      // Divider
      createLineLayer({
        name: "header divider",
        x: mX,
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.8),
        stroke: palette.accent[0],
        strokeWidth: 2,
      }),
      createTextLayer({
        name: "typography paragraph",
        x: mX,
        y: mY + Math.round(H * 0.12),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.09),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.35,
        fill: subtleColor,
      }),
      
      // Cinematic specimen: a large editorial sample on the left, scale ladder on the right.
      createTextLayer({
        name: "heading font label",
        x: mX,
        y: Math.round(H * 0.31),
        width: Math.round(W * 0.42),
        text: `HEADING SYSTEM — ${spec.fontPair.heading}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "heading sample",
        x: mX,
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.48),
        height: Math.round(H * 0.22),
        text: slots.headingExample,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.06 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.95,
        letterSpacing: -50,
        fill: textColor,
      }),
      createTextLayer({
        name: "body font label",
        x: mX,
        y: Math.round(H * 0.62),
        width: Math.round(W * 0.42),
        text: `BODY SYSTEM — ${spec.fontPair.body}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: palette.secondary[0],
      }),
      createTextLayer({
        name: "body sample",
        x: mX,
        y: Math.round(H * 0.66),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.12),
        text: slots.bodyExample,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.3,
        fill: textColor,
      }),
      createLineLayer({
        name: "scale rail",
        x: Math.round(W * 0.52),
        y: Math.round(H * 0.28),
        width: 1,
        height: Math.round(H * 0.54),
        stroke: mixHex(textColor, bg, 0.75),
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "scale ladder title",
        x: Math.round(W * 0.57),
        y: Math.round(H * 0.29),
        width: Math.round(W * 0.34),
        text: "TYPE SCALE / HIERARCHY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: subtleColor,
      }),
      ...slots.hierarchy.flatMap((item, index) => {
        const rowY = Math.round(H * 0.35) + index * Math.round(H * 0.075)
        const rowW = Math.round(W * (0.34 - index * 0.035))
        const chipColor = [palette.primary[0], palette.secondary[0], palette.accent[0]][
          index % 3
        ]
        return [
          createRectLayer({
            name: `scale rung ${index + 1}`,
            x: Math.round(W * 0.57) + index * Math.round(W * 0.02),
            y: rowY,
            width: Math.max(Math.round(W * 0.2), rowW),
            height: Math.round(H * 0.045),
            fill: mixHex(bg, chipColor, 0.28 + index * 0.08),
            radius: 0,
          }),
          createTextLayer({
            name: `scale item ${index + 1}`,
            x: Math.round(W * 0.59) + index * Math.round(W * 0.02),
            y: rowY + Math.round(H * 0.012),
            width: Math.max(Math.round(W * 0.16), rowW - Math.round(W * 0.04)),
            text: item.toUpperCase(),
            fontFamily: spec.fontPair.body,
            fontSize: Math.round(H * (0.013 - index * 0.0009)),
            fontWeight: "900",
            letterSpacing: 90,
            fill: textColor,
          }),
        ]
      }),
      createRectLayer({
        name: "spacing rule marker",
        x: Math.round(W * 0.57),
        y: Math.round(H * 0.78),
        width: Math.round(W * 0.34),
        height: Math.round(H * 0.0025),
        fill: palette.accent[0],
        radius: 0,
      }),
      createTextLayer({
        name: "spacing rule",
        x: Math.round(W * 0.57),
        y: Math.round(H * 0.81),
        width: Math.round(W * 0.34),
        height: Math.round(H * 0.08),
        text: slots.spacingRule,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fontWeight: "700",
        lineHeight: 1.35,
        fill: subtleColor,
      }),
    ]

    return layers
  },
}
