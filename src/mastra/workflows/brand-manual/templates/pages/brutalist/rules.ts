/**
 * Brutalist Rules Template
 * Horizontal mandate bands, raw command labeling, and hard strike marks.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const brutalistRulesSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type BrutalistRulesSlots = z.infer<typeof brutalistRulesSlotsSchema>

export const brutalistRulesTemplate: BrandManualTemplate<BrutalistRulesSlots> = {
  id: "rules-dos-donts-grid",
  pageType: "rules",
  name: "Brutalist Rules",
  logoRoles: ["badge", "none"],
  slotsSchema: brutalistRulesSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"
    const doBandY = Math.round(H * 0.28)
    const doBandH = Math.round(H * 0.24)
    const dontBandY = Math.round(H * 0.6)
    const dontBandH = Math.round(H * 0.27)

    const layers = [
      createRectLayer({
        name: "rules background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      createRectLayer({
        name: "top mandate bar",
        x: 0,
        y: 0,
        width: W,
        height: Math.round(H * 0.018),
        fill: palette.accent[0],
        radius: 0,
      }),
      createTextLayer({
        name: "rules title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.58),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.05 * pack.headingScale),
        fontWeight: "900",
        lineHeight: 0.95,
        letterSpacing: 180,
        fill: textColor,
      }),
      createTextLayer({
        name: "rules intro",
        x: Math.round(W * 0.62),
        y: mY + Math.round(H * 0.01),
        width: Math.round(W * 0.3),
        height: Math.round(H * 0.12),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.5,
        fill: "#666666",
      }),
      createTextLayer({
        name: "manifest label",
        x: mX,
        y: Math.round(H * 0.2),
        width: Math.round(W * 0.5),
        text: "MANDATORY / PROHIBITED",
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.009),
        fontWeight: "700",
        letterSpacing: 300,
        fill: palette.primary[0],
      }),
      createLineLayer({
        name: "manifest divider",
        x: mX,
        y: Math.round(H * 0.235),
        width: W - mX * 2,
        stroke: "#333333",
        strokeWidth: 1,
      }),
      createRectLayer({
        name: "do command band",
        x: 0,
        y: doBandY,
        width: W,
        height: doBandH,
        fill: palette.primary[0],
        radius: 0,
      }),
      createRectLayer({
        name: "dont command band",
        x: Math.round(W * 0.08),
        y: dontBandY,
        width: Math.round(W * 0.84),
        height: dontBandH,
        fill: "#111111",
        radius: 0,
        stroke: palette.accent[0],
        strokeWidth: 4,
      }),
      createTextLayer({
        name: "do command label",
        x: mX,
        y: doBandY + Math.round(H * 0.045),
        width: Math.round(W * 0.18),
        text: "DO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.13),
        fontWeight: "900",
        lineHeight: 0.8,
        fill: mixHex(palette.primary[0], "#000000", 0.24),
      }),
      createTextLayer({
        name: "dont command label",
        x: mX,
        y: dontBandY + Math.round(H * 0.04),
        width: Math.round(W * 0.18),
        text: "NO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.13),
        fontWeight: "900",
        lineHeight: 0.8,
        fill: "#242424",
      }),
    ]

    const doRowStep = Math.round(doBandH / Math.max(1, slots.dos.length))
    slots.dos.forEach((item, index) => {
      const rowY = doBandY + Math.round(H * 0.035) + index * doRowStep
      layers.push(
        createTextLayer({
          name: `do number ${index}`,
          x: Math.round(W * 0.28),
          y: rowY,
          width: Math.round(W * 0.05),
          text: String(index + 1).padStart(2, "0"),
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.018),
          fontWeight: "900",
          fill: "#000000",
        }),
        createTextLayer({
          name: `do item ${index + 1}`,
          x: Math.round(W * 0.36),
          y: rowY,
          width: Math.round(W * 0.54),
          height: Math.round(H * 0.04),
          text: item.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.014),
          fontWeight: "700",
          lineHeight: 1.3,
          letterSpacing: 80,
          fill: "#000000",
        })
      )
    })

    const dontRowStep = Math.round(dontBandH / Math.max(1, slots.donts.length))
    slots.donts.forEach((item, index) => {
      const rowY = dontBandY + Math.round(H * 0.035) + index * dontRowStep
      layers.push(
        createLineLayer({
          name: `dont strike ${index}`,
          x: Math.round(W * 0.29),
          y: rowY + Math.round(H * 0.014),
          width: Math.round(W * 0.05),
          stroke: palette.accent[0],
          strokeWidth: 5,
        }),
        createTextLayer({
          name: `dont number ${index}`,
          x: Math.round(W * 0.36),
          y: rowY,
          width: Math.round(W * 0.05),
          text: String(index + 1).padStart(2, "0"),
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.018),
          fontWeight: "900",
          fill: palette.accent[0],
        }),
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.44),
          y: rowY,
          width: Math.round(W * 0.42),
          height: Math.round(H * 0.04),
          text: item.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.013),
          fontWeight: "700",
          lineHeight: 1.3,
          letterSpacing: 80,
          fill: textColor,
        })
      )
    })

    return layers
  },
}
