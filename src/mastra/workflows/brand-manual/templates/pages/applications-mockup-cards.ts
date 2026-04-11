import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createTextLayer, createImageLayer, createLineLayer, mixHex } from "../primitives"

export const applicationsMockupCardsSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  cards: z.array(z.object({
    title: z.string().min(1).max(40),
    description: z.string().min(1).max(72),
  })).min(1).max(4),
  dos: z.array(z.string().min(1).max(72)).min(1).max(5),
  donts: z.array(z.string().min(1).max(72)).min(1).max(5),
})

export type ApplicationsMockupCardsSlots = z.infer<typeof applicationsMockupCardsSlotsSchema>

export const applicationsMockupCardsTemplate: BrandManualTemplate<ApplicationsMockupCardsSlots> = {
  id: "applications-mockup-cards",
  pageType: "applications",
  name: "Mockup Cards",
  logoRoles: ["badge", "system"],
  slotsSchema: applicationsMockupCardsSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = mixHex("#080808", palette.primary[0], 0.1)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.3)

    const cardW = Math.round(W * 0.25)
    const cardH = Math.round(H * 0.4)
    const cardsY = Math.round(H * 0.25)

    const layers: any[] = [
      createRectLayer({
        name: "white override background", // keep name for schema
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
        width: Math.round(W * 0.44),
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        letterSpacing: 100,
        fill: textColor,
      }),
      createTextLayer({
        name: "applications paragraph",
        x: mX,
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.45),
        height: Math.round(H * 0.09),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.35,
        fill: subtleColor,
      }),
      createLineLayer({
        name: "header divider app",
        x: mX,
        y: mY + Math.round(H * 0.17),
        width: Math.round(W * 0.3),
        stroke: palette.primary[0],
        strokeWidth: 2,
      }),
    ]

    slots.cards.forEach((card, index) => {
      const x = mX + index * (cardW + Math.round(W * 0.04))
      const y = cardsY
      const headerH = Math.round(cardH * 0.25)
      layers.push(
        createRectLayer({
          name: `application card ${index + 1}`,
          x,
          y,
          width: cardW,
          height: cardH,
          fill: mixHex("#1A1A1A", palette.primary[0], 0.1),
          radius: Math.round(W * 0.01),
          stroke: mixHex("#333333", palette.primary[0], 0.2),
          strokeWidth: 1,
        }),
        createRectLayer({
          name: `application header ${index + 1}`,
          x: x + Math.round(cardW * 0.05),
          y: y + Math.round(cardH * 0.05),
          width: Math.round(cardW * 0.9),
          height: headerH,
          fill: index % 2 === 0 ? palette.primary[0] : palette.accent[0],
          radius: Math.round(W * 0.005),
        }),
        createImageLayer({
          name: `application logo ${index + 1}`,
          x: x + Math.round(cardW * 0.15),
          y: y + Math.round(cardH * 0.08),
          boxWidth: Math.round(cardW * 0.7),
          boxHeight: Math.round(headerH * 0.7),
          asset: assets.logo,
          tintColor: assets.logo.isSvg ? "#FFFFFF" : null,
        }),
        createTextLayer({
          name: `application title ${index + 1}`,
          x: x + Math.round(cardW * 0.1),
          y: y + Math.round(cardH * 0.45),
          width: Math.round(cardW * 0.8),
          text: card.title.toUpperCase(),
          fontFamily: spec.fontPair.heading,
          fontSize: Math.round(H * 0.015),
          fontWeight: "900",
          letterSpacing: 100,
          fill: textColor,
        }),
        createTextLayer({
          name: `application description ${index + 1}`,
          x: x + Math.round(cardW * 0.1),
          y: y + Math.round(cardH * 0.55),
          width: Math.round(cardW * 0.8),
          height: Math.round(cardH * 0.4),
          text: card.description,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          lineHeight: 1.35,
          fill: subtleColor,
        })
      )
    })

    const checklistY = Math.round(H * 0.75)

    layers.push(
      createRectLayer({
        name: "dos card",
        x: mX,
        y: checklistY,
        width: Math.round(W * 0.4),
        height: Math.round(H * 0.2),
        fill: mixHex(bg, palette.primary[0], 0.05),
      }),
      createRectLayer({
        name: "donts card",
        x: Math.round(W * 0.5),
        y: checklistY,
        width: Math.round(W * 0.4),
        height: Math.round(H * 0.2),
        fill: mixHex(bg, palette.accent[0], 0.05),
      }),
      createTextLayer({
        name: "dos title",
        x: mX + Math.round(W * 0.03),
        y: checklistY + Math.round(H * 0.03),
        width: Math.round(W * 0.3),
        text: "DO",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.015),
        fontWeight: "900",
        fill: palette.primary[0],
      }),
      createTextLayer({
        name: "donts title",
        x: Math.round(W * 0.53),
        y: checklistY + Math.round(H * 0.03),
        width: Math.round(W * 0.3),
        text: "DONT",
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.015),
        fontWeight: "900",
        fill: palette.accent[0],
      })
    )

    slots.dos.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `do item ${index + 1}`,
          x: mX + Math.round(W * 0.03),
          y: checklistY + Math.round(H * 0.08) + index * Math.round(H * 0.035),
          width: Math.round(W * 0.35),
          text: `✓ ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fontWeight: "700",
          fill: textColor,
        })
      )
    })

    slots.donts.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `dont item ${index + 1}`,
          x: Math.round(W * 0.53),
          y: checklistY + Math.round(H * 0.08) + index * Math.round(H * 0.035),
          width: Math.round(W * 0.35),
          text: `✕ ${item}`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fontWeight: "700",
          fill: subtleColor,
        })
      )
    })

    return layers
  },
}
