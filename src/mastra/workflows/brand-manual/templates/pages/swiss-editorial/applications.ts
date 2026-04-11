/**
 * Swiss Editorial Applications Template
 * Clean cards with subtle shadows, precise layout, refined dos/donts.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createImageLayer, createLineLayer, mixHex } from "../../primitives"

export const swissApplicationsSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  cards: z.array(z.object({
    title: z.string().min(1).max(40),
    description: z.string().min(1).max(72),
  })).min(1).max(4),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type SwissApplicationsSlots = z.infer<typeof swissApplicationsSlotsSchema>

export const swissApplicationsTemplate: BrandManualTemplate<SwissApplicationsSlots> = {
  id: "applications-mockup-cards",
  pageType: "applications",
  name: "Swiss Editorial Applications",
  logoRoles: ["badge", "system"],
  slotsSchema: swissApplicationsSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    const numCards = slots.cards.length
    const cardGap = Math.round(W * 0.025)
    const totalGap = cardGap * (numCards - 1)
    const cardW = Math.round((W - mX * 2 - totalGap) / numCards)
    const cardH = Math.round(H * 0.32)
    const cardsY = Math.round(H * 0.26)

    const layers: any[] = [
      createRectLayer({
        name: "applications background",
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
        text: "APPLICATIONS",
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
        name: "applications title",
        x: mX,
        y: mY + Math.round(H * 0.06),
        width: Math.round(W * 0.5),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.03 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      createTextLayer({
        name: "applications intro",
        x: Math.round(W * 0.55),
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.38),
        height: Math.round(H * 0.06),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
    ]

    // Application cards — clean, subtle
    slots.cards.forEach((card, index) => {
      const x = mX + index * (cardW + cardGap)
      const headerH = Math.round(cardH * 0.35)
      const chipColor = [palette.primary[0], palette.secondary[0], palette.accent[0]][index % 3]

      layers.push(
        // Card background
        createRectLayer({
          name: `app card ${index + 1}`,
          x,
          y: cardsY,
          width: cardW,
          height: cardH,
          fill: "#FFFFFF",
          radius: Math.round(H * 0.008),
          stroke: "#E8E8E8",
          strokeWidth: 1,
        }),
        // Color header strip
        createRectLayer({
          name: `app header ${index + 1}`,
          x: x + 1,
          y: cardsY + 1,
          width: cardW - 2,
          height: headerH,
          fill: chipColor,
          radius: Math.round(H * 0.007),
        }),
        // Logo in header
        createImageLayer({
          name: `app logo ${index + 1}`,
          x: x + Math.round(cardW * 0.2),
          y: cardsY + Math.round(headerH * 0.15),
          boxWidth: Math.round(cardW * 0.6),
          boxHeight: Math.round(headerH * 0.7),
          asset: assets.logo,
          tintColor: assets.logo.isSvg ? "#FFFFFF" : null,
        }),
        // Card title
        createTextLayer({
          name: `app title ${index + 1}`,
          x: x + Math.round(cardW * 0.08),
          y: cardsY + headerH + Math.round(cardH * 0.08),
          width: Math.round(cardW * 0.84),
          text: card.title,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "700",
          fill: textColor,
        }),
        // Card description
        createTextLayer({
          name: `app desc ${index + 1}`,
          x: x + Math.round(cardW * 0.08),
          y: cardsY + headerH + Math.round(cardH * 0.22),
          width: Math.round(cardW * 0.84),
          height: Math.round(cardH * 0.35),
          text: card.description,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.009),
          lineHeight: 1.45,
          fill: subtleColor,
        })
      )
    })

    // Dos / Donts — clean two-column
    const listY = Math.round(H * 0.66)
    layers.push(
      createTextLayer({
        name: "do heading",
        x: mX,
        y: listY,
        width: Math.round(W * 0.1),
        text: "Do",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.018),
        fontWeight: "700",
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "dont heading",
        x: Math.round(W * 0.52),
        y: listY,
        width: Math.round(W * 0.15),
        text: "Don't",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.018),
        fontWeight: "700",
        fill: subtleColor,
      }),
      createLineLayer({
        name: "list hairline",
        x: mX,
        y: listY + Math.round(H * 0.04),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      })
    )

    slots.dos.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX + Math.round(W * 0.02),
          y: listY + Math.round(H * 0.06) + index * Math.round(H * 0.04),
          width: Math.round(W * 0.4),
          text: `● ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.01),
          fontWeight: "500",
          fill: textColor,
        })
      )
    })

    slots.donts.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.52) + Math.round(W * 0.02),
          y: listY + Math.round(H * 0.06) + index * Math.round(H * 0.04),
          width: Math.round(W * 0.4),
          text: `✕ ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.01),
          fontWeight: "500",
          fill: subtleColor,
        })
      )
    })

    return layers
  },
}
