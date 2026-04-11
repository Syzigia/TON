import { z } from "zod"
import type { BrandManualTemplate } from "../types"
import { createRectLayer, createImageLayer, createTextLayer, createLineLayer, mixHex } from "../primitives"

export const logoClearspaceLabSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  rules: z.object({
    clearSpace: z.string().min(1).max(72),
    minSize: z.string().min(1).max(72),
    approvedBackgrounds: z.string().min(1).max(72),
    lockupGuidance: z.string().min(1).max(72),
  })
})

export type LogoClearspaceLabSlots = z.infer<typeof logoClearspaceLabSlotsSchema>

export const logoClearspaceLabTemplate: BrandManualTemplate<LogoClearspaceLabSlots> = {
  id: "logo-clearspace-lab",
  pageType: "logo",
  name: "Clearspace Lab",
  logoRoles: ["system", "hero"],
  slotsSchema: logoClearspaceLabSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, assets, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = mixHex("#030303", palette.primary[0], 0.1)
    const textColor = "#FFFFFF"
    const subtleColor = mixHex("#888888", palette.primary[0], 0.2)
    const gridLineColor = mixHex("#1A1A1A", palette.primary[0], 0.3)
    const accentLine = palette.accent[0]

    const layers = [
      createRectLayer({
        name: "blueprint dark background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      createTextLayer({
        name: "logo title",
        x: mX,
        y: mY,
        width: W - mX * 2,
        text: slots.title.toUpperCase(),
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.035 * pack.headingScale),
        fontWeight: "900",
        textAlign: "center",
        letterSpacing: 200,
        fill: textColor,
      }),
      createTextLayer({
        name: "logo paragraph",
        x: Math.round(W * 0.25),
        y: mY + Math.round(H * 0.07),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.06),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.012),
        lineHeight: 1.35,
        textAlign: "center",
        fill: subtleColor,
      }),
      // Technological Blueprint Stage
      createLineLayer({
        name: "blueprint center vertical",
        x: Math.round(W * 0.5),
        y: Math.round(H * 0.2),
        width: 1,
        height: Math.round(H * 0.55),
        stroke: gridLineColor,
        strokeWidth: 1,
      }),
      createLineLayer({
        name: "blueprint center horizontal",
        x: mX,
        y: Math.round(H * 0.45),
        width: W - mX * 2,
        height: 1,
        stroke: gridLineColor,
        strokeWidth: 1,
      }),
      // Blueprint box
      createRectLayer({
        name: "blueprint logo bounds",
        x: Math.round(W * 0.35),
        y: Math.round(H * 0.3),
        width: Math.round(W * 0.3),
        height: Math.round(H * 0.3),
        fill: "#000000",
        radius: 0,
        stroke: accentLine,
        strokeWidth: 1,
      }),
      createImageLayer({
        name: "primary logo hero",
        x: Math.round(W * 0.4),
        y: Math.round(H * 0.35),
        boxWidth: Math.round(W * 0.2),
        boxHeight: Math.round(H * 0.2),
        asset: assets.logo,
        tintColor: assets.logo.isSvg ? "#FFFFFF" : null,
      }),
    ]

    const ruleKeys = [
      { t: "Clear space", v: slots.rules.clearSpace },
      { t: "Minimum size", v: slots.rules.minSize },
      { t: "Backgrounds", v: slots.rules.approvedBackgrounds },
      { t: "Lockup", v: slots.rules.lockupGuidance }
    ]

    const ruleW = Math.round((W - mX * 2) / 4)
    const ruleY = Math.round(H * 0.65)

    ruleKeys.forEach((rule, idx) => {
      const rx = mX + idx * ruleW
      layers.push(
        createLineLayer({
          name: `rule axis ${idx}`,
          x: rx + Math.round(ruleW * 0.1),
          y: ruleY - Math.round(H * 0.02),
          width: Math.round(ruleW * 0.8),
          height: 1,
          stroke: gridLineColor,
          strokeWidth: 1,
        }),
        createTextLayer({
          name: `rule title ${idx}`,
          x: rx + Math.round(ruleW * 0.1),
          y: ruleY + Math.round(H * 0.01),
          width: Math.round(ruleW * 0.8),
          text: rule.t.toUpperCase(),
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.009),
          fontWeight: "900",
          letterSpacing: 150,
          fill: accentLine,
        }),
        createTextLayer({
          name: `rule val ${idx}`,
          x: rx + Math.round(ruleW * 0.1),
          y: ruleY + Math.round(H * 0.04),
          width: Math.round(ruleW * 0.8),
          text: rule.v,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          lineHeight: 1.3,
          fill: textColor,
        })
      )
    })

    if (assets.logo.isSvg) {
      const variantConfigs = [
        { label: "NEGATIVE", tint: "#FFFFFF", bg: "#000000" },
        { label: "DAYLIGHT", tint: "#000000", bg: "#FFFFFF" },
        { label: "SIGNAL", tint: palette.primary[0], bg: mixHex(bg, "#FFFFFF", 0.08) },
      ]

      const variantCardW = Math.round(W * 0.11)
      const variantBaseH = Math.round(H * 0.1)
      const variantStartX = Math.round(W * 0.55)
      const variantBaseY = Math.round(H * 0.84)

      layers.push(
        createTextLayer({
          name: "variant runway label",
          x: variantStartX,
          y: variantBaseY - Math.round(H * 0.045),
          width: Math.round(W * 0.38),
          text: "SVG COLOR RUNWAY",
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.008),
          fontWeight: "900",
          letterSpacing: 220,
          fill: subtleColor,
        }),
        createLineLayer({
          name: "variant runway axis",
          x: variantStartX,
          y: variantBaseY - Math.round(H * 0.018),
          width: Math.round(W * 0.38),
          stroke: accentLine,
          strokeWidth: 1,
        })
      )

      variantConfigs.forEach((variant, index) => {
        const x = variantStartX + index * (variantCardW + Math.round(W * 0.025))
        const variantCardH = variantBaseH + index * Math.round(H * 0.018)
        const y = variantBaseY - index * Math.round(H * 0.018)
        layers.push(
          createRectLayer({
            name: `${variant.label} runway tile`,
            x,
            y,
            width: variantCardW,
            height: variantCardH,
            fill: variant.bg,
            radius: 0,
            stroke: gridLineColor,
            strokeWidth: 1,
          }),
          createImageLayer({
            name: `${variant.label} variant`,
            x: x + Math.round(variantCardW * 0.2),
            y: y + Math.round(variantCardH * 0.18),
            boxWidth: Math.round(variantCardW * 0.6),
            boxHeight: Math.round(variantCardH * 0.5),
            asset: assets.logo,
            tintColor: variant.tint,
          }),
          createTextLayer({
            name: `${variant.label} label`,
            x,
            y: y + variantCardH - Math.round(H * 0.024),
            width: variantCardW,
            text: variant.label,
            fontFamily: spec.fontPair.body,
            fontSize: Math.round(H * 0.009),
            fontWeight: "900",
            letterSpacing: 120,
            textAlign: "center",
            fill: variant.label === "DAYLIGHT" ? "#000000" : "#FFFFFF",
          })
        )
      })
    }

    return layers
  },
}
