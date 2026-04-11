/**
 * Swiss Editorial Logo Template
 * Generous whitespace, precise clearspace rules, hairline guides.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissLogoSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  rules: z.object({
    clearSpace: z.string().min(1).max(72),
    minSize: z.string().min(1).max(72),
    approvedBackgrounds: z.string().min(1).max(72),
    lockupGuidance: z.string().min(1).max(72),
  })
})

export type SwissLogoSlots = z.infer<typeof swissLogoSlotsSchema>

export const swissLogoTemplate: BrandManualTemplate<SwissLogoSlots> = {
  id: "logo-clearspace-lab",
  pageType: "logo",
  name: "Swiss Editorial Logo",
  logoRoles: ["system", "hero"],
  slotsSchema: swissLogoSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"
    const guideColor = palette.primary[0]

    const layers = [
      createRectLayer({
        name: "logo background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Section label
      createTextLayer({
        name: "section label",
        x: mX,
        y: mY,
        width: Math.round(W * 0.2),
        text: "LOGO SYSTEM",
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
      // Title
      createTextLayer({
        name: "logo title",
        x: mX,
        y: mY + Math.round(H * 0.06),
        width: Math.round(W * 0.5),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.03 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      // Intro
      createTextLayer({
        name: "logo intro",
        x: mX,
        y: mY + Math.round(H * 0.13),
        width: Math.round(W * 0.4),
        height: Math.round(H * 0.07),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
      // Logo stage — clean white card with subtle border
      createRectLayer({
        name: "logo stage",
        x: Math.round(W * 0.15),
        y: Math.round(H * 0.28),
        width: Math.round(W * 0.7),
        height: Math.round(H * 0.32),
        fill: "#FFFFFF",
        radius: Math.round(H * 0.006),
        stroke: "#E8E8E8",
        strokeWidth: 1,
      }),
      // Clearspace guide lines — hairlines
      createLineLayer({
        name: "guide top",
        x: Math.round(W * 0.15),
        y: Math.round(H * 0.34),
        width: Math.round(W * 0.7),
        stroke: guideColor,
        strokeWidth: 1,
      }),
      createLineLayer({
        name: "guide bottom",
        x: Math.round(W * 0.15),
        y: Math.round(H * 0.54),
        width: Math.round(W * 0.7),
        stroke: guideColor,
        strokeWidth: 1,
      }),
      // Logo hero — centered
      createImageLayer({
        name: "primary logo hero",
        x: Math.round(W * 0.35),
        y: Math.round(H * 0.36),
        boxWidth: Math.round(W * 0.3),
        boxHeight: Math.round(H * 0.16),
        asset: assets.logo,
      }),
    ]

    // Rules — clean two-column grid below the stage
    const ruleEntries = [
      { label: "Clear space", value: slots.rules.clearSpace },
      { label: "Minimum size", value: slots.rules.minSize },
      { label: "Backgrounds", value: slots.rules.approvedBackgrounds },
      { label: "Lockup", value: slots.rules.lockupGuidance },
    ]

    const ruleStartY = Math.round(H * 0.66)
    const col1X = mX
    const col2X = Math.round(W * 0.52)

    ruleEntries.forEach((rule, idx) => {
      const col = idx < 2 ? col1X : col2X
      const row = idx % 2
      const ruleY = ruleStartY + row * Math.round(H * 0.12)

      layers.push(
        createTextLayer({
          name: `rule label ${idx}`,
          x: col,
          y: ruleY,
          width: Math.round(W * 0.15),
          text: rule.label,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "600",
          letterSpacing: 150,
          fill: guideColor,
        }),
        createTextLayer({
          name: `rule value ${idx}`,
          x: col,
          y: ruleY + Math.round(H * 0.025),
          width: Math.round(W * 0.4),
          text: rule.value,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.011),
          lineHeight: 1.35,
          fill: textColor,
        })
      )
    })

    // SVG variants — strict vertical sidebar on the right
    if (assets.logo.isSvg) {
      const variants = [
        { label: "Master", tint: null, cardBg: "#FFFFFF" },
        { label: "Black", tint: "#000000", cardBg: "#FFFFFF" },
        { label: "Accent", tint: palette.primary[0], cardBg: mixHex(bg, palette.primary[0], 0.1) },
      ]
      const vW = Math.round(W * 0.12)
      const vH = Math.round(H * 0.1)
      const sidebarX = W - mX - vW
      const sidebarStartY = Math.round(H * 0.28)

      layers.push(
        createTextLayer({
          name: "variants label",
          x: sidebarX,
          y: sidebarStartY - Math.round(H * 0.03),
          width: vW,
          text: "VARIANTS",
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "600",
          letterSpacing: 150,
          fill: subtleColor,
        }),
        createLineLayer({
          name: "variants hairline",
          x: sidebarX,
          y: sidebarStartY - Math.round(H * 0.01),
          width: vW,
          stroke: "#DDDDDD",
          strokeWidth: 1,
        })
      )

      variants.forEach((v, i) => {
        const vY = sidebarStartY + i * (vH + Math.round(H * 0.02))
        layers.push(
          createRectLayer({
            name: `${v.label} variant card`,
            x: sidebarX,
            y: vY,
            width: vW,
            height: vH,
            fill: v.cardBg,
            radius: 0,
            stroke: "#E8E8E8",
            strokeWidth: 1,
          }),
          createImageLayer({
            name: `${v.label} variant`,
            x: sidebarX + Math.round(vW * 0.15),
            y: vY + Math.round(vH * 0.15),
            boxWidth: Math.round(vW * 0.7),
            boxHeight: Math.round(vH * 0.5),
            asset: assets.logo,
            tintColor: v.tint,
          }),
          createTextLayer({
            name: `${v.label} number`,
            x: sidebarX,
            y: vY + vH - Math.round(H * 0.025),
            width: Math.round(vW * 0.22),
            text: `0${i + 1}`,
            fontFamily: spec.fontPair.body,
            fontSize: Math.round(H * 0.007),
            fontWeight: "700",
            fill: subtleColor,
          }),
          createTextLayer({
            name: `${v.label} label`,
            x: sidebarX + Math.round(vW * 0.25),
            y: vY + vH - Math.round(H * 0.025),
            width: Math.round(vW * 0.7),
            text: v.label,
            fontFamily: spec.fontPair.body,
            fontSize: Math.round(H * 0.007),
            fontWeight: "500",
            textAlign: "right",
            fill: subtleColor,
          })
        )
      })
    }

    return layers
  },
}
