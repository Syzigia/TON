/**
 * Brutalist Applications Template
 * Heavy-bordered cards, raw layout, monospaced descriptions.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createImageLayer, createLineLayer, mixHex } from "../../primitives"

export const brutalistApplicationsSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  cards: z.array(z.object({
    title: z.string().min(1).max(40),
    description: z.string().min(1).max(72),
  })).min(1).max(4),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type BrutalistApplicationsSlots = z.infer<typeof brutalistApplicationsSlotsSchema>

export const brutalistApplicationsTemplate: BrandManualTemplate<BrutalistApplicationsSlots> = {
  id: "applications-mockup-cards",
  pageType: "applications",
  name: "Brutalist Applications",
  logoRoles: ["badge", "system"],
  slotsSchema: brutalistApplicationsSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"

    const numCards = slots.cards.length
    const cardGap = Math.round(W * 0.02)
    const totalGap = cardGap * (numCards - 1)
    const cardW = Math.round((W - mX * 2 - totalGap) / numCards)
    const cardH = Math.round(H * 0.35)
    const cardsY = Math.round(H * 0.24)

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
        name: "applications title",
        x: mX,
        y: mY,
        width: Math.round(W * 0.6),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.04 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 200,
        fill: textColor,
      }),
      createTextLayer({
        name: "applications intro",
        x: mX,
        y: mY + Math.round(H * 0.08),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.06),
        text: slots.intro,
        fontFamily: "Courier New",
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.5,
        fill: "#666666",
      }),
    ]

    // Application cards — heavy border, zero radius
    slots.cards.forEach((card, index) => {
      const x = mX + index * (cardW + cardGap)
      const headerH = Math.round(cardH * 0.3)
      layers.push(
        createRectLayer({
          name: `app card ${index + 1}`,
          x,
          y: cardsY,
          width: cardW,
          height: cardH,
          fill: "#111111",
          radius: 0,
          stroke: "#333333",
          strokeWidth: 3,
        }),
        createRectLayer({
          name: `app header ${index + 1}`,
          x,
          y: cardsY,
          width: cardW,
          height: headerH,
          fill: index === 0 ? palette.primary[0] : palette.accent[0],
          radius: 0,
        }),
        createImageLayer({
          name: `app logo ${index + 1}`,
          x: x + Math.round(cardW * 0.2),
          y: cardsY + Math.round(headerH * 0.15),
          boxWidth: Math.round(cardW * 0.6),
          boxHeight: Math.round(headerH * 0.7),
          asset: assets.logo,
          tintColor: assets.logo.isSvg ? "#FFFFFF" : null,
        }),
        createTextLayer({
          name: `app title ${index + 1}`,
          x: x + Math.round(cardW * 0.08),
          y: cardsY + headerH + Math.round(cardH * 0.08),
          width: Math.round(cardW * 0.84),
          text: card.title.toUpperCase(),
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.011),
          fontWeight: "700",
          letterSpacing: 200,
          fill: textColor,
        }),
        createTextLayer({
          name: `app desc ${index + 1}`,
          x: x + Math.round(cardW * 0.08),
          y: cardsY + headerH + Math.round(cardH * 0.22),
          width: Math.round(cardW * 0.84),
          height: Math.round(cardH * 0.35),
          text: card.description,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.01),
          lineHeight: 1.4,
          fill: "#666666",
        })
      )
    })

    // Dos / Donts — minimal stark list
    const listY = Math.round(H * 0.68)

    layers.push(
      createTextLayer({
        name: "do label",
        x: mX,
        y: listY,
        width: Math.round(W * 0.1),
        text: "DO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.025),
        fontWeight: "900",
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "dont label",
        x: Math.round(W * 0.5),
        y: listY,
        width: Math.round(W * 0.15),
        text: "DON'T",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.025),
        fontWeight: "900",
        fill: palette.accent[0],
      })
    )

    slots.dos.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX,
          y: listY + Math.round(H * 0.055) + index * Math.round(H * 0.04),
          width: Math.round(W * 0.4),
          text: `→ ${item}`,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.01),
          fontWeight: "700",
          fill: textColor,
        })
      )
    })

    slots.donts.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.5),
          y: listY + Math.round(H * 0.055) + index * Math.round(H * 0.04),
          width: Math.round(W * 0.44),
          text: `✕ ${item}`,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.01),
          fontWeight: "700",
          fill: "#666666",
        })
      )
    })

    return layers
  },
}
