/**
 * Brutalist Logo Template
 * Technical blueprint feel — raw grid, dashed clearspace, stark rules.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const brutalistLogoSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  rules: z.object({
    clearSpace: z.string().min(1).max(72),
    minSize: z.string().min(1).max(72),
    approvedBackgrounds: z.string().min(1).max(72),
    lockupGuidance: z.string().min(1).max(72),
  })
})

export type BrutalistLogoSlots = z.infer<typeof brutalistLogoSlotsSchema>

export const brutalistLogoTemplate: BrandManualTemplate<BrutalistLogoSlots> = {
  id: "logo-clearspace-lab",
  pageType: "logo",
  name: "Brutalist Logo Lab",
  logoRoles: ["system", "hero"],
  slotsSchema: brutalistLogoSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#0A0A0A"
    const textColor = "#FFFFFF"
    const gridColor = "#1A1A1A"

    const layers = [
      createRectLayer({
        name: "logo background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Technical grid lines
      ...Array.from({ length: 5 }, (_, i) =>
        createLineLayer({
          name: `grid vertical ${i}`,
          x: Math.round(W * (0.2 + i * 0.15)),
          y: 0,
          width: 1,
          height: H,
          stroke: gridColor,
          strokeWidth: 1,
        })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        createLineLayer({
          name: `grid horizontal ${i}`,
          x: 0,
          y: Math.round(H * (0.2 + i * 0.2)),
          width: W,
          height: 1,
          stroke: gridColor,
          strokeWidth: 1,
        })
      ),
      // Title — stark uppercase
      createTextLayer({
        name: "logo title",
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
      // Intro — monospaced
      createTextLayer({
        name: "logo intro",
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
      // Logo stage — raw box with accent border
      createRectLayer({
        name: "logo stage",
        x: Math.round(W * 0.25),
        y: Math.round(H * 0.28),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.35),
        fill: "#000000",
        radius: 0,
        stroke: palette.primary[0],
        strokeWidth: 2,
      }),
      // Crosshair center — vertical
      createLineLayer({
        name: "crosshair vertical",
        x: Math.round(W * 0.5),
        y: Math.round(H * 0.28),
        width: 1,
        height: Math.round(H * 0.35),
        stroke: mixHex(palette.primary[0], bg, 0.6),
        strokeWidth: 1,
      }),
      // Crosshair center — horizontal
      createLineLayer({
        name: "crosshair horizontal",
        x: Math.round(W * 0.25),
        y: Math.round(H * 0.455),
        width: Math.round(W * 0.5),
        stroke: mixHex(palette.primary[0], bg, 0.6),
        strokeWidth: 1,
      }),
      // Logo hero
      createImageLayer({
        name: "primary logo hero",
        x: Math.round(W * 0.35),
        y: Math.round(H * 0.35),
        boxWidth: Math.round(W * 0.3),
        boxHeight: Math.round(H * 0.2),
        asset: assets.logo,
        tintColor: assets.logo.isSvg ? textColor : null,
      }),
    ]

    // Rules — raw list at bottom, monospaced
    const ruleEntries = [
      { label: "CLEARSPACE", value: slots.rules.clearSpace },
      { label: "MIN SIZE", value: slots.rules.minSize },
      { label: "BACKGROUNDS", value: slots.rules.approvedBackgrounds },
      { label: "LOCKUP", value: slots.rules.lockupGuidance },
    ]

    ruleEntries.forEach((rule, idx) => {
      const ruleY = Math.round(H * 0.72) + idx * Math.round(H * 0.06)
      layers.push(
        createTextLayer({
          name: `rule label ${idx}`,
          x: mX,
          y: ruleY,
          width: Math.round(W * 0.2),
          text: rule.label,
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.009),
          fontWeight: "700",
          letterSpacing: 200,
          fill: palette.primary[0],
        }),
        createTextLayer({
          name: `rule value ${idx}`,
          x: mX + Math.round(W * 0.22),
          y: ruleY,
          width: Math.round(W * 0.7),
          text: rule.value,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          fill: textColor,
        })
      )
    })

    // SVG variants
    if (assets.logo.isSvg) {
      const variants = [
        { label: "WHITE", tint: "#FFFFFF", bg: "#0A0A0A" },
        { label: "BLACK", tint: "#000000", bg: "#FFFFFF" },
        { label: "BLAST", tint: palette.primary[0], bg: "#0A0A0A" },
      ]
      const vW = Math.round(W * 0.15)
      const vH = Math.round(H * 0.1)
      const vX = Math.round(W * 0.78)
      const vStartY = Math.round(H * 0.28)

      layers.push(
        createTextLayer({
          name: "variants brutal label",
          x: vX,
          y: vStartY - Math.round(H * 0.05),
          width: vW,
          text: "SVG STAMPS",
          fontFamily: "Courier New",
          fontSize: Math.round(H * 0.009),
          fontWeight: "700",
          letterSpacing: 300,
          fill: palette.primary[0],
        })
      )

      variants.forEach((v, i) => {
        const vY = vStartY + i * (vH + Math.round(H * 0.035))
        layers.push(
          createRectLayer({
            name: `${v.label} stamp box`,
            x: vX,
            y: vY,
            width: vW,
            height: vH,
            fill: v.bg,
            radius: 0,
            stroke: "#333333",
            strokeWidth: 1,
          }),
          createImageLayer({
            name: `${v.label} variant`,
            x: vX + Math.round(vW * 0.25),
            y: vY + Math.round(vH * 0.18),
            boxWidth: Math.round(vW * 0.5),
            boxHeight: Math.round(vH * 0.46),
            asset: assets.logo,
            tintColor: v.tint,
          }),
          createTextLayer({
            name: `${v.label} stamp number`,
            x: vX + Math.round(W * 0.008),
            y: vY + Math.round(H * 0.01),
            width: Math.round(vW * 0.2),
            text: `0${i + 1}`,
            fontFamily: spec.fontPair.heading,
            fontSize: Math.round(H * 0.018),
            fontWeight: "900",
            fill: v.label === "BLACK" ? "#000000" : palette.primary[0],
          }),
          createTextLayer({
            name: `${v.label} stamp label`,
            x: vX + Math.round(vW * 0.08),
            y: vY + Math.round(vH * 0.72),
            width: vW,
            text: v.label,
            fontFamily: "Courier New",
            fontSize: Math.round(H * 0.008),
            fontWeight: "700",
            letterSpacing: 200,
            fill: v.label === "BLACK" ? "#000000" : "#FFFFFF",
          })
        )
      })
    }

    return layers
  },
}
