/**
 * Swiss Editorial Essence Template
 * Clean asymmetric layout, tone chips as refined rectangles, generous spacing.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import type { PhotoStudioLayer } from "@/types/photo-studio"
import { createRectLayer, createTextLayer, createLineLayer, createImageLayer, mixHex } from "../../primitives"

export const swissEssenceSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  body: z.string().min(1).max(220),
  toneAttributes: z.array(z.string().min(1).max(40)).min(1).max(6),
})

export type SwissEssenceSlots = z.infer<typeof swissEssenceSlotsSchema>

export const swissEssenceTemplate: BrandManualTemplate<SwissEssenceSlots> = {
  id: "essence-tone-card",
  pageType: "essence",
  name: "Swiss Editorial Essence",
  logoRoles: ["badge", "watermark"],
  slotsSchema: swissEssenceSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    const numChips = Math.min(slots.toneAttributes.length, 6)
    const chipH = Math.round(H * 0.05)
    const chipGap = Math.round(H * 0.02)

    const layers: PhotoStudioLayer[] = [
      createRectLayer({
        name: "essence background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Section label — small, tracked
      createTextLayer({
        name: "section label",
        x: mX,
        y: mY,
        width: Math.round(W * 0.2),
        text: "BRAND ESSENCE",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "500",
        letterSpacing: 300,
        fill: subtleColor,
      }),
      // Hairline
      createLineLayer({
        name: "header hairline",
        x: mX,
        y: mY + Math.round(H * 0.03),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
      // Title
      createTextLayer({
        name: "essence title",
        x: mX,
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.5),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "700",
        lineHeight: 1.08,
        fill: textColor,
      }),
      // Intro — left column
      createTextLayer({
        name: "essence intro",
        x: mX,
        y: mY + Math.round(H * 0.18),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.12),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.45,
        fill: textColor,
      }),
      // Body — right column (Swiss asymmetric two-column)
      createTextLayer({
        name: "essence body",
        x: Math.round(W * 0.55),
        y: mY + Math.round(H * 0.18),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.12),
        text: slots.body,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
      // Vertical accent line between columns
      createLineLayer({
        name: "column divider",
        x: Math.round(W * 0.52),
        y: mY + Math.round(H * 0.18),
        width: 1,
        height: Math.round(H * 0.12),
        stroke: palette.primary[0],
        strokeWidth: 1,
      }),
      // Tone attributes label
      createTextLayer({
        name: "tone label",
        x: mX,
        y: Math.round(H * 0.45),
        width: Math.round(W * 0.2),
        text: "TONE OF VOICE",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "500",
        letterSpacing: 300,
        fill: subtleColor,
      }),
      createLineLayer({
        name: "tone hairline",
        x: mX,
        y: Math.round(H * 0.48),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
    ]

    // Tone chips — clean rectangles with subtle color fill
    slots.toneAttributes.slice(0, 6).forEach((attribute, index) => {
      const chipY = Math.round(H * 0.52) + index * (chipH + chipGap)
      const chipColor = [palette.primary[0], palette.secondary[0], palette.accent[0]][index % 3]
      layers.push(
        createRectLayer({
          name: `tone chip ${index + 1}`,
          x: mX,
          y: chipY,
          width: Math.round(W * 0.35),
          height: chipH,
          fill: chipColor,
          radius: Math.round(H * 0.004),
        }),
        createTextLayer({
          name: `tone chip label ${index + 1}`,
          x: mX + Math.round(W * 0.03),
          y: chipY + Math.round(chipH * 0.25),
          width: Math.round(W * 0.3),
          text: attribute,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "600",
          fill: "#FFFFFF",
        }),
        // Index number — right aligned
        createTextLayer({
          name: `tone index ${index + 1}`,
          x: Math.round(W * 0.55),
          y: chipY + Math.round(chipH * 0.2),
          width: Math.round(W * 0.05),
          text: `0${index + 1}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "700",
          fill: subtleColor,
        })
      )
    })

    // Logo watermark — subtle, bottom right
    layers.push(
      createImageLayer({
        name: "logo watermark",
        x: W - mX - Math.round(W * 0.12),
        y: H - mY - Math.round(H * 0.06),
        boxWidth: Math.round(W * 0.1),
        boxHeight: Math.round(H * 0.05),
        asset: assets.logo,
        tintColor: assets.logo.isSvg ? "#DDDDDD" : null,
        opacity: 30,
      })
    )

    return layers
  },
}
