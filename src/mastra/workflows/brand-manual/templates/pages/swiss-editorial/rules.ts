/**
 * Swiss Editorial Rules Template
 * Clean symmetrical two-column layout, ● and ✕ indicators, refined design.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissRulesSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type SwissRulesSlots = z.infer<typeof swissRulesSlotsSchema>

export const swissRulesTemplate: BrandManualTemplate<SwissRulesSlots> = {
  id: "rules-dos-donts-grid",
  pageType: "rules",
  name: "Swiss Editorial Rules",
  logoRoles: ["badge", "none"],
  slotsSchema: swissRulesSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    const layers = [
      createRectLayer({
        name: "rules background",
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
        text: "GUIDELINES",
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
        name: "rules title",
        x: mX,
        y: mY + Math.round(H * 0.06),
        width: Math.round(W * 0.5),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      createTextLayer({
        name: "rules intro",
        x: mX,
        y: mY + Math.round(H * 0.14),
        width: Math.round(W * 0.6),
        height: Math.round(H * 0.06),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
      // Two large panels — Do and Don't
      createRectLayer({
        name: "do panel",
        x: mX,
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.42),
        height: Math.round(H * 0.58),
        fill: mixHex(palette.primary[0], bg, 0.08),
        radius: Math.round(H * 0.008),
      }),
      createRectLayer({
        name: "dont panel",
        x: Math.round(W * 0.52),
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.42),
        height: Math.round(H * 0.58),
        fill: "#F2F2F0",
        radius: Math.round(H * 0.008),
      }),
      // Panel headers
      createTextLayer({
        name: "do panel title",
        x: mX + Math.round(W * 0.03),
        y: Math.round(H * 0.34),
        width: Math.round(W * 0.3),
        text: "Do",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.025),
        fontWeight: "700",
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "dont panel title",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.34),
        width: Math.round(W * 0.3),
        text: "Don't",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.025),
        fontWeight: "700",
        fill: "#999999",
      }),
      // Hairlines under panel headers
      createLineLayer({
        name: "do panel hairline",
        x: mX + Math.round(W * 0.03),
        y: Math.round(H * 0.4),
        width: Math.round(W * 0.36),
        stroke: mixHex(palette.primary[0], bg, 0.3),
        strokeWidth: 1,
      }),
      createLineLayer({
        name: "dont panel hairline",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.4),
        width: Math.round(W * 0.36),
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
    ]

    // Do items
    slots.dos.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX + Math.round(W * 0.03),
          y: Math.round(H * 0.44) + index * Math.round(H * 0.08),
          width: Math.round(W * 0.36),
          height: Math.round(H * 0.06),
          text: `● ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fontWeight: "500",
          lineHeight: 1.4,
          fill: textColor,
        })
      )
    })

    // Don't items
    slots.donts.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.55),
          y: Math.round(H * 0.44) + index * Math.round(H * 0.08),
          width: Math.round(W * 0.36),
          height: Math.round(H * 0.06),
          text: `✕ ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fontWeight: "500",
          lineHeight: 1.4,
          fill: subtleColor,
        })
      )
    })

    return layers
  },
}
