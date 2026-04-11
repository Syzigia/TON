import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, createImageLayer, createLineLayer, mixHex } from "../primitives"

export const rulesDosDontsGridSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type RulesDosDontsGridSlots = z.infer<typeof rulesDosDontsGridSlotsSchema>

export const rulesDosDontsGridTemplate: BrandManualTemplate<RulesDosDontsGridSlots> = {
  id: "rules-dos-donts-grid",
  pageType: "rules",
  name: "Dos and Don'ts Grid",
  logoRoles: ["badge", "none"],
  slotsSchema: rulesDosDontsGridSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const dontBg = mixHex("#020202", palette.primary[0], 0.08)
    const doBg = palette.primary[0]
    const textColor = "#FFFFFF"

    const layers = [
      // Left side: DO
      createRectLayer({
        name: "do split background",
        x: 0,
        y: 0,
        width: Math.round(W * 0.5),
        height: H,
        fill: doBg,
      }),
      // Right side: DONT
      createRectLayer({
        name: "dont split background",
        x: Math.round(W * 0.5),
        y: 0,
        width: Math.round(W * 0.5),
        height: H,
        fill: dontBg,
      }),
      // Giant watermark "DO"
      createTextLayer({
        name: "do watermark",
        x: Math.round(W * 0.05),
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.45),
        text: "DO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.6),
        fontWeight: "900",
        letterSpacing: -100,
        fill: mixHex(textColor, doBg, 0.1),
      }),
      // Giant watermark "DONT"
      createTextLayer({
        name: "dont watermark",
        x: Math.round(W * 0.55),
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.45),
        text: "NO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.6),
        fontWeight: "900",
        letterSpacing: -100,
        fill: mixHex(textColor, dontBg, 0.05),
      }),
      // Header overlaying the split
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
        letterSpacing: 200,
        fill: textColor,
      }),
      createTextLayer({
        name: "rules paragraph",
        x: Math.round(W * 0.25),
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.08),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.35,
        textAlign: "center",
        fill: mixHex(textColor, dontBg, 0.7),
      }),
    ]

    // Render DOS list
    slots.dos.forEach((item, index) => {
      layers.push(
        createRectLayer({
          name: `do indicator ${index}`,
          x: mX + Math.round(W * 0.05),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.15),
          width: Math.round(H * 0.02),
          height: Math.round(H * 0.02),
          fill: textColor,
          radius: Math.round(H * 0.01),
        }),
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX + Math.round(W * 0.05) + Math.round(H * 0.05),
          y: Math.round(H * 0.31) + index * Math.round(H * 0.15),
          width: Math.round(W * 0.35),
          height: Math.round(H * 0.1),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.013),
          fontWeight: "700",
          lineHeight: 1.3,
          fill: textColor,
        })
      )
    })

    // Render DONTS list
    slots.donts.forEach((item, index) => {
      layers.push(
        createLineLayer({
          name: `dont indicator hr ${index}`,
          x: Math.round(W * 0.5) + mX + Math.round(W * 0.05),
          y: Math.round(H * 0.33) + index * Math.round(H * 0.15),
          width: Math.round(H * 0.02),
          stroke: palette.accent[0],
          strokeWidth: 4,
        }),
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.5) + mX + Math.round(W * 0.05) + Math.round(H * 0.05),
          y: Math.round(H * 0.31) + index * Math.round(H * 0.15),
          width: Math.round(W * 0.35),
          height: Math.round(H * 0.1),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.013),
          fontWeight: "700",
          lineHeight: 1.3,
          fill: textColor,
        })
      )
    })

    return layers
  },
}
