/**
 * Swiss Editorial Typography Template
 * Mathematical precision, clean specimen display, hierarchical scale.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissTypographySlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  headingExample: z.string().min(1).max(40),
  bodyExample: z.string().min(1).max(220),
  hierarchy: z.array(z.string().min(1).max(72)).min(1).max(5),
  spacingRule: z.string().min(1).max(72),
})

export type SwissTypographySlots = z.infer<typeof swissTypographySlotsSchema>

export const swissTypographyTemplate: BrandManualTemplate<SwissTypographySlots> = {
  id: "typography-specimen-cards",
  pageType: "typography",
  name: "Swiss Editorial Typography",
  logoRoles: ["none"],
  slotsSchema: swissTypographySlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    const layers = [
      createRectLayer({
        name: "typography background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Top header band
      createTextLayer({
        name: "section label",
        x: mX,
        y: mY,
        width: Math.round(W * 0.2),
        text: "TYPOGRAPHY",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "500",
        letterSpacing: 300,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "typography title",
        x: mX,
        y: mY + Math.round(H * 0.04),
        width: Math.round(W * 0.4),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.03 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      createTextLayer({
        name: "typography intro",
        x: Math.round(W * 0.45),
        y: mY + Math.round(H * 0.04),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.07),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
      // Massive horizontal hairline to separate header from 3-column body
      createLineLayer({
        name: "header hairline",
        x: mX,
        y: Math.round(H * 0.2),
        width: W - mX * 2,
        stroke: palette.primary[0],
        strokeWidth: 2,
      }),

      // 3 Strict Vertical Columns
      // COL 1: HEADING
      createTextLayer({
        name: "heading label",
        x: mX,
        y: Math.round(H * 0.24),
        width: Math.round(W * 0.25),
        text: `HEADING — ${spec.fontPair.heading}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "heading giant Aa",
        x: mX,
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.28),
        text: "Aa",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.2 * pack.headingScale),
        fontWeight: "700",
        lineHeight: 0.8,
        letterSpacing: -60,
        fill: textColor,
      }),
      createTextLayer({
        name: "heading example",
        x: mX,
        y: Math.round(H * 0.55),
        width: Math.round(W * 0.25),
        height: Math.round(H * 0.3),
        text: slots.headingExample,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.025 * pack.headingScale),
        fontWeight: "700",
        lineHeight: 1.1,
        fill: textColor,
      }),

      // Vertical Divider 1
      createLineLayer({
        name: "col 1 divider",
        x: Math.round(W * 0.33),
        y: Math.round(H * 0.24),
        width: 1,
        height: Math.round(H * 0.65),
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),

      // COL 2: BODY
      createTextLayer({
        name: "body label",
        x: Math.round(W * 0.36),
        y: Math.round(H * 0.24),
        width: Math.round(W * 0.25),
        text: `BODY — ${spec.fontPair.body}`,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createRectLayer({
        name: "body paragraph box",
        x: Math.round(W * 0.36),
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.3),
        height: Math.round(H * 0.55),
        fill: "#FFFFFF",
        stroke: "#E8E8E8",
        strokeWidth: 1,
        radius: 0,
      }),
      createTextLayer({
        name: "body example",
        x: Math.round(W * 0.38),
        y: Math.round(H * 0.33),
        width: Math.round(W * 0.26),
        height: Math.round(H * 0.5),
        text: slots.bodyExample,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.6,
        fill: textColor,
      }),

      // Vertical Divider 2
      createLineLayer({
        name: "col 2 divider",
        x: Math.round(W * 0.69),
        y: Math.round(H * 0.24),
        width: 1,
        height: Math.round(H * 0.65),
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),

      // COL 3: HIERARCHY & SPACING
      createTextLayer({
        name: "hierarchy label",
        x: Math.round(W * 0.72),
        y: Math.round(H * 0.24),
        width: Math.round(W * 0.25),
        text: "SCALE",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      ...slots.hierarchy.map((item, index) => {
        const fontSize = Math.round(H * (0.018 - index * 0.0025))
        return createTextLayer({
          name: `hierarchy ${index + 1}`,
          x: Math.round(W * 0.72),
          y: Math.round(H * 0.3) + index * Math.round(H * 0.06),
          width: Math.round(W * 0.22),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.max(fontSize, Math.round(H * 0.009)),
          fontWeight: index === 0 ? "700" : "400",
          fill: mixHex(textColor, bg, index * 0.2),
        })
      }),
      
      createLineLayer({
        name: "spacing hairline",
        x: Math.round(W * 0.72),
        y: Math.round(H * 0.7),
        width: Math.round(W * 0.22),
        stroke: palette.primary[0],
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "spacing rule",
        x: Math.round(W * 0.72),
        y: Math.round(H * 0.73),
        width: Math.round(W * 0.22),
        height: Math.round(H * 0.15),
        text: slots.spacingRule,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.009),
        lineHeight: 1.4,
        fill: subtleColor,
      }),
    ]

    return layers
  },
}
