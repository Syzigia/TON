/**
 * Swiss Editorial Composition Template
 * Grid-visible layout, modular spacing, geometric shapes with subtle color.
 */
import { z } from "zod"
import type { BrandManualTemplate } from "../../types"
import { createRectLayer, createTextLayer, createLineLayer, mixHex } from "../../primitives"

export const swissCompositionSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  intro: z.string().min(1).max(220),
  principles: z.array(z.string().min(1).max(72)).min(1).max(6),
  dividerMotif: z.string().min(1).max(40),
  shapeLanguage: z.string().min(1).max(40),
  spacingLogic: z.string().min(1).max(72),
})

export type SwissCompositionSlots = z.infer<typeof swissCompositionSlotsSchema>

export const swissCompositionTemplate: BrandManualTemplate<SwissCompositionSlots> = {
  id: "composition-shape-system",
  pageType: "composition",
  name: "Swiss Editorial Composition",
  logoRoles: ["watermark", "none"],
  slotsSchema: swissCompositionSlotsSchema,
  compileToPhotoStudio: ({ slots, dimensions, theme: pack, palette, spec }) => {
    const { W, H, mX, mY } = dimensions
    const bg = "#FAFAF8"
    const textColor = "#111111"
    const subtleColor = "#888888"

    const layers = [
      createRectLayer({
        name: "composition background",
        x: 0,
        y: 0,
        width: W,
        height: H,
        fill: bg,
      }),
      // Abstract Swiss shapes — geometric, restrained
      createRectLayer({
        name: "shape primary rect",
        x: Math.round(W * 0.05),
        y: Math.round(H * 0.35),
        width: Math.round(W * 0.28),
        height: Math.round(H * 0.35),
        fill: mixHex(palette.primary[0], bg, 0.15),
        radius: 0,
      }),
      createRectLayer({
        name: "shape accent circle",
        x: Math.round(W * 0.2),
        y: Math.round(H * 0.6),
        width: Math.round(W * 0.12),
        height: Math.round(W * 0.12),
        fill: mixHex(palette.accent[0], bg, 0.2),
        radius: Math.round(W * 0.06),
      }),
      // Grid overlay lines (subtle)
      ...Array.from({ length: 3 }, (_, i) =>
        createLineLayer({
          name: `grid line ${i}`,
          x: Math.round(W * (0.05 + i * 0.12)),
          y: Math.round(H * 0.35),
          width: 1,
          height: Math.round(H * 0.35),
          stroke: "#E8E8E8",
          strokeWidth: 1,
        })
      ),
      // Section label
      createTextLayer({
        name: "section label",
        x: mX,
        y: mY,
        width: Math.round(W * 0.2),
        text: "COMPOSITION",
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
      // Title + intro — right side
      createTextLayer({
        name: "composition title",
        x: Math.round(W * 0.42),
        y: mY + Math.round(H * 0.06),
        width: Math.round(W * 0.52),
        text: slots.title,
        fontFamily: spec.fontPair.heading,
        fontSize: Math.round(H * 0.03 * pack.headingScale),
        fontWeight: "700",
        fill: textColor,
      }),
      createTextLayer({
        name: "composition intro",
        x: Math.round(W * 0.42),
        y: mY + Math.round(H * 0.13),
        width: Math.round(W * 0.5),
        height: Math.round(H * 0.07),
        text: slots.intro,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.011),
        lineHeight: 1.45,
        fill: subtleColor,
      }),
    ]

    // Principles — numbered cleanly
    slots.principles.forEach((item, index) => {
      layers.push(
        createTextLayer({
          name: `principle num ${index}`,
          x: Math.round(W * 0.42),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.08),
          width: Math.round(W * 0.04),
          text: `${index + 1}.`,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          fontWeight: "700",
          fill: palette.primary[0],
        }),
        createTextLayer({
          name: `principle text ${index}`,
          x: Math.round(W * 0.46),
          y: Math.round(H * 0.32) + index * Math.round(H * 0.08),
          width: Math.round(W * 0.48),
          text: item,
          fontFamily: spec.fontPair.body,
          fontSize: Math.round(H * 0.012),
          lineHeight: 1.4,
          fill: textColor,
        })
      )
    })

    // Bottom metadata — shape language + spacing logic
    layers.push(
      createLineLayer({
        name: "bottom hairline",
        x: mX,
        y: Math.round(H * 0.86),
        width: W - mX * 2,
        stroke: "#DDDDDD",
        strokeWidth: 1,
      }),
      createTextLayer({
        name: "shape language label",
        x: mX,
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.1),
        text: "Shape",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "shape language value",
        x: mX + Math.round(W * 0.1),
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.25),
        text: slots.shapeLanguage,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fill: textColor,
      }),
      createTextLayer({
        name: "divider label",
        x: Math.round(W * 0.4),
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.1),
        text: "Motif",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "divider value",
        x: Math.round(W * 0.5),
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.2),
        text: slots.dividerMotif,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fill: textColor,
      }),
      createTextLayer({
        name: "spacing label",
        x: Math.round(W * 0.72),
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.08),
        text: "Spacing",
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.008),
        fontWeight: "600",
        letterSpacing: 150,
        fill: subtleColor,
      }),
      createTextLayer({
        name: "spacing value",
        x: Math.round(W * 0.8),
        y: Math.round(H * 0.88),
        width: Math.round(W * 0.15),
        text: slots.spacingLogic,
        fontFamily: spec.fontPair.body,
        fontSize: Math.round(H * 0.01),
        fill: textColor,
      })
    )

    return layers
  },
}
