/**
 * Brutalist Typography Template
 * Extreme type scale, raw specimen display, no decoration.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, mixHex } from "../../primitives"

export const brutalistTypographySlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  headingExample: z.string().min(1).max(40),
  bodyExample: z.string().min(1).max(220),
  hierarchy: z.array(z.string().min(1).max(72)).min(1).max(5),
  spacingRule: z.string().min(1).max(72),
})

export type BrutalistTypographySlots = z.infer<typeof brutalistTypographySlotsSchema>

export const brutalistTypographyTemplate: BrandManualTemplate<BrutalistTypographySlots> = {
  id: "typography-specimen-cards",
  pageType: "typography",
  name: "Brutalist Typography",
  logoRoles: ["none"],
  slotsSchema: brutalistTypographySlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"

    const layers = [
      createRectLayer({
        name: "typography background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Giant "Aa" specimen — bleeds off page
      createTextLayer({
        name: "giant specimen",
        x: Math.round(W * 0.5),
        y: Math.round(H * 0.15),
        width: Math.round(W * 0.6),
        text: "Aa",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 1.4),
        fontWeight: "900",
        lineHeight: 0.75,
        letterSpacing: -300,
        fill: "#111111",
      }),
      // Title
      createTextLayer({
        name: "typography title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.5),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 200,
        fill: textColor,
      }),
      // Intro
      createTextLayer({
        name: "typography intro",
        x: mX,
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.4),
        height: Math.round(H * 0.08),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.5,
        fill: "#666666",
      }),
      // Heading system label
      createTextLayer({
        name: "heading system label",
        x: mX,
        y: Math.round(H * 0.28),
        width: Math.round(W * 0.4),
        text: `HEADING — ${spec.fontPair.heading.toUpperCase()}`,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: palette.primary[0],
      }),
      // Heading example — massive
      createTextLayer({
        name: "heading example",
        x: mX,
        y: Math.round(H * 0.32),
        width: Math.round(W * 0.85),
        text: slots.headingExample.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.08 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.9,
        letterSpacing: -40,
        fill: textColor,
      }),
      // Body system label
      createTextLayer({
        name: "body system label",
        x: mX,
        y: Math.round(H * 0.52),
        width: Math.round(W * 0.4),
        text: `BODY — ${spec.fontPair.body.toUpperCase()}`,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 200,
        fill: palette.secondary[0],
      }),
      // Body example
      createTextLayer({
        name: "body example",
        x: mX,
        y: Math.round(H * 0.56),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.12),
        text: slots.bodyExample,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.013),
        lineHeight: 1.4,
        fill: textColor,
      }),
      // Thick accent divider
      createRectLayer({
        name: "thick divider",
        x: mX,
        y: Math.round(H * 0.72),
        width: W - mX * 2,
        height: Math.round(H * 0.005),
        fill: palette.primary[0],
        radius: 0,
      }),
      // Hierarchy — monospaced list
      createTextLayer({
        name: "hierarchy label",
        x: mX,
        y: Math.round(H * 0.76),
        width: Math.round(W * 0.3),
        text: "HIERARCHY",
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 300,
        fill: "#666666",
      }),
      ...slots.hierarchy.map((item, index) =>
        createTextLayer({
          name: `hierarchy ${index + 1}`,
          x: mX,
          y: Math.round(H * 0.8) + index * Math.round(H * 0.04),
          width: Math.round(W * 0.45),
          text: `${String(index + 1).padStart(2, "0")}  ${item}`,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.012),
          fontWeight: "700",
          fill: mixHex(textColor, bg, index * 0.2),
        })
      ),
      createRectLayer({
        name: "spacing rule block",
        x: Math.round(W * 0.58),
        y: Math.round(H * 0.76),
        width: Math.round(W * 0.34),
        height: Math.round(H * 0.16),
        fill: "#111111",
        radius: 0,
        stroke: palette.primary[0],
        strokeWidth: 3,
      }),
      createTextLayer({
        name: "spacing rule label",
        x: Math.round(W * 0.6),
        y: Math.round(H * 0.79),
        width: Math.round(W * 0.3),
        text: "SPACING ORDER",
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 300,
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "spacing rule",
        x: Math.round(W * 0.6),
        y: Math.round(H * 0.83),
        width: Math.round(W * 0.28),
        height: Math.round(H * 0.07),
        text: slots.spacingRule.toUpperCase(),
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.012),
        fontWeight: "700",
        lineHeight: 1.35,
        fill: textColor,
      }),
    ]

    return layers
  },
}
