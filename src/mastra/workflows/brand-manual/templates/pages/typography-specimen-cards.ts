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
      
      // Pure clean text without cards
      createTextLayer({
        name: "heading font label",
        x: mX,
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.4),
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
        y: Math.round(H * 0.39),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.15),
        text: slots.headingExample,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.045 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.95,
        letterSpacing: -50,
        fill: textColor,
      }),
      createTextLayer({
        name: "body font label",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.4),
        text: `BODY SYSTEM — ${spec.fontPair.body}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: palette.secondary[0],
      }),
      createTextLayer({
        name: "body sample",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.4),
        width: Math.round(W * 0.35),
        height: Math.round(H * 0.15),
        text: slots.bodyExample,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.3,
        fill: textColor,
      }),

      // Hierarchy mapped cleanly to the bottom
      createTextLayer({
        name: "hierarchy title",
        x: mX,
        y: Math.round(H * 0.7),
        width: Math.round(W * 0.4),
        text: "TYPESETTING HIERARCHY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: subtleColor,
      }),
      ...slots.hierarchy.map((item, index) =>
        createTextLayer({
          name: `hierarchy item ${index + 1}`,
          x: mX,
          y: Math.round(H * 0.75) + index * Math.round(H * 0.05),
          width: Math.round(W * 0.8),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fontWeight: "700",
          letterSpacing: 50,
          fill: [textColor, mixHex(textColor, bg, 0.4), mixHex(textColor, bg, 0.6)][index % 3], // Fades nicely down
        })
      ),
    ]

    return layers
  },
}
