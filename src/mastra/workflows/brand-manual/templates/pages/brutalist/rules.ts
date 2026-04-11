/**
 * Brutalist Rules Template
 * Split vertical layout — raw, confrontational DO/DON'T.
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
    const halfW = Math.round(W / 2)

    const layers = [
      // Left side — DO (primary brand color)
      createRectLayer({
        name: "do background",
        x: 0,
        y: 0,
        width: halfW,
        height: H,
        fill: palette.primary[0],
      }),
      // Right side — DON'T (pure black)
      createRectLayer({
        name: "dont background",
        x: halfW,
        y: 0,
        width: halfW,
        height: H,
        fill: "#0A0A0A",
      }),
      // Giant "YES" watermark on DO side
      createTextLayer({
        name: "yes watermark",
        x: Math.round(W * 0.02),
        y: Math.round(H * 0.25),
        width: Math.round(W * 0.48),
        text: "YES",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.35),
        fontWeight: "900",
        lineHeight: 0.85,
        fill: mixHex(palette.primary[0], "#000000", 0.15),
      }),
      // Giant "NO" watermark on DON'T side
      createTextLayer({
        name: "no watermark",
        x: Math.round(W * 0.52),
        y: Math.round(H * 0.25),
        width: Math.round(W * 0.48),
        text: "NO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.35),
        fontWeight: "900",
        lineHeight: 0.85,
        fill: "#111111",
      }),
      // Title — centered spanning both halves
      createTextLayer({
        name: "rules title",
        x: mX,
        y: mY,
        width: W - mX * 2,
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        textAlign: "center",
        letterSpacing: 300,
        fill: "#FFFFFF",
      }),
      // Intro
      createTextLayer({
        name: "rules intro",
        x: Math.round(W * 0.2),
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.6),
        height: Math.round(H * 0.06),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.5,
        textAlign: "center",
        fill: mixHex("#FFFFFF", palette.primary[0], 0.5),
      }),
    ]

    // DO items
    slots.dos.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `do indicator ${index}`,
          x: mX + Math.round(W * 0.02),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.12),
          width: Math.round(W * 0.03),
          text: "→",
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.02),
          fontWeight: "900",
          fill: "#000000",
        }),
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX + Math.round(W * 0.06),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.12),
          width: Math.round(W * 0.35),
          height: Math.round(H * 0.08),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.013),
          fontWeight: "700",
          lineHeight: 1.3,
          fill: "#000000",
        })
      )
    })

    // DON'T items
    slots.donts.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `dont indicator ${index}`,
          x: halfW + Math.round(W * 0.02),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.12),
          width: Math.round(W * 0.03),
          text: "✕",
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.02),
          fontWeight: "900",
          fill: palette.accent[0],
        }),
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: halfW + Math.round(W * 0.06),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.12),
          width: Math.round(W * 0.35),
          height: Math.round(H * 0.08),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.013),
          fontWeight: "700",
          lineHeight: 1.3,
          fill: "#FFFFFF",
        })
      )
    })

    return layers
  },
}
