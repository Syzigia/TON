import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, createLineLayer, createImageLayer, mixHex } from "../primitives"

export const essenceToneCardSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  body: z.string().min(1).max(220),
  toneAttributes: z.array(z.string().min(1).max(40)).min(3).max(5),
})

export type EssenceToneCardSlots = z.infer<typeof essenceToneCardSlotsSchema>

export const essenceToneCardTemplate: BrandManualTemplate<EssenceToneCardSlots> = {
  id: "essence-tone-card",
  pageType: "essence",
  name: "Tone Card",
  logoRoles: ["badge", "watermark"],
  slotsSchema: essenceToneCardSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const baseColor = mixHex("#080808", palette.primary[0], 0.15)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.2)

    const numPillars = Math.min(slots.toneAttributes.length, 5)
    const gap = Math.round(W * 0.025)
    const availableW = (W - mX * 2) - (gap * (numPillars - 1))
    const pillarW = Math.round(availableW / numPillars)
    const pillarH = Math.round(H * 0.45)
    const pillarY = mY + Math.round(H * 0.35)

    const layers = [
      createRectLayer({
        name: "dynamic deep background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: baseColor,
      }),
      // Massive oversized watermark logo
      createImageLayer({
        name: "oversized watermark",
        x: Math.round(W * 0.5),
        y: Math.round(H * 0.1),
        boxWidth: Math.round(W * 0.6),
        boxHeight: Math.round(H * 0.8),
        asset: assets.logo,
        tintColor: palette.primary[0],
        opacity: 0.05, // Emulate opacity since Studio JSON might not support opacity natively, we'll draw it anyway if API supports, or it might just be tint
      }),
      createTextLayer({
        name: "title top center",
        x: mX,
        y: mY,
        width: W - mX * 2,
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        textAlign: "center",
        fill: textColor,
      }),
      createTextLayer({
        name: "intro text center",
        x: Math.round(W * 0.2),
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.6),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.013),
        lineHeight: 1.35,
        textAlign: "center",
        fill: subtleColor,
      }),
      createLineLayer({
        name: "divider",
        x: Math.round(W * 0.45),
        y: mY + Math.round(H * 0.2),
        width: Math.round(W * 0.1),
        stroke: palette.accent[0],
        strokeWidth: 2,
      })
    ]

    slots.toneAttributes.slice(0, 5).forEach((attribute, index) => {
      const px = mX + index * (pillarW + gap)
      layers.push(
        createRectLayer({
          name: `pillar ${index + 1}`,
          x: px,
          y: pillarY,
          width: pillarW,
          height: pillarH,
          fill: mixHex("#1A1A1A", palette.primary[0], 0.1),
          radius: 0,
          stroke: mixHex("#333333", palette.primary[0], 0.3),
          strokeWidth: 1,
        }),
        createTextLayer({
          name: `pillar bg number ${index + 1}`,
          x: px + Math.round(pillarW * 0.05),
          y: pillarY + Math.round(pillarH * 0.15),
          width: Math.round(pillarW * 0.9),
          text: `0${index + 1}`,
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.15),
          fontWeight: "900",
          fill: mixHex("#222222", palette.primary[0], 0.15),
        }),
        createLineLayer({
          name: `pillar line ${index + 1}`,
          x: px + Math.round(pillarW * 0.1),
          y: pillarY + Math.round(pillarH * 0.6),
          width: Math.round(pillarW * 0.8),
          stroke: palette.primary[0],
          strokeWidth: 2,
        }),
        createTextLayer({
          name: `pillar title ${index + 1}`,
          x: px + Math.round(pillarW * 0.1),
          y: pillarY + Math.round(pillarH * 0.7),
          width: Math.round(pillarW * 0.8),
          text: attribute.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.015),
          fontWeight: "700",
          letterSpacing: 200,
          fill: textColor,
        })
      )
    })

    return layers
  },
}
