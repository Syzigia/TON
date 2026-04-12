import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import {
  findNearestPantone,
  formatCmyk,
  formatRgb,
  parseColor,
  rgbToCmyk,
  rgbToHex,
} from "./color-utils"

const colorFormatSchema = z.enum(["auto", "hex", "rgb", "cmyk", "pantone"])
const targetSystemSchema = z.enum(["hex", "rgb", "cmyk", "pantone"])

const convertedColorSchema = z.object({
  name: z.string().optional(),
  input: z.string(),
  sourceFormat: z.string(),
  hex: z.string().optional(),
  rgb: z
    .object({
      r: z.number(),
      g: z.number(),
      b: z.number(),
      value: z.string(),
    })
    .optional(),
  cmyk: z
    .object({
      c: z.number(),
      m: z.number(),
      y: z.number(),
      k: z.number(),
      value: z.string(),
    })
    .optional(),
  pantone: z
    .object({
      code: z.string(),
      name: z.string(),
      hex: z.string(),
      distance: z.number(),
      approximation: z.boolean(),
    })
    .optional(),
  printSeparation: z
    .object({
      processCmyk: z.object({
        c: z.number(),
        m: z.number(),
        y: z.number(),
        k: z.number(),
        value: z.string(),
      }),
      suggestedSpotColor: z
        .object({
          name: z.string(),
          hex: z.string(),
          distance: z.number(),
        })
        .optional(),
      notes: z.array(z.string()),
    })
    .optional(),
})

export const colorPaletteConverterTool = createTool({
  id: "color-palette-converter",
  description: `Convert color palettes between HEX, RGB, CMYK, and nearest Pantone-style approximations.

Use this tool when the user asks to:
- Convert brand colors or palettes between RGB, CMYK, Pantone, and HEX
- Prepare process CMYK values for print planning
- Find the nearest Pantone approximation for a palette

Pantone output is a nearest technical approximation from an RGB reference table, not an official ink formula or printer proof.`,
  inputSchema: z.object({
    colors: z
      .array(
        z.object({
          value: z
            .string()
            .describe(
              "Color value, e.g. #0F172A, rgb(15, 23, 42), cmyk(64%, 45%, 0%, 84%), or Pantone 185 C"
            ),
          name: z.string().optional().describe("Optional color label"),
          format: colorFormatSchema
            .optional()
            .default("auto")
            .describe("Input format. Use auto unless the value is ambiguous."),
        })
      )
      .min(1)
      .describe("Palette colors to convert"),
    targetSystems: z
      .array(targetSystemSchema)
      .optional()
      .default(["hex", "rgb", "cmyk", "pantone"])
      .describe("Output systems to include"),
    includePrintSeparation: z
      .boolean()
      .optional()
      .default(true)
      .describe(
        "Include process CMYK and nearest spot-color notes for print planning"
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    converted: z.array(convertedColorSchema),
    errors: z.array(
      z.object({
        input: z.string(),
        error: z.string(),
      })
    ),
    warnings: z.array(z.string()),
  }),
  execute: async ({ colors, targetSystems, includePrintSeparation }) => {
    const targets = targetSystems ?? ["hex", "rgb", "cmyk", "pantone"]
    const shouldIncludePrintSeparation = includePrintSeparation ?? true
    const converted: z.infer<typeof convertedColorSchema>[] = []
    const errors: Array<{ input: string; error: string }> = []
    const warnings = [
      "Pantone values are nearest RGB-table approximations and should be verified with a current Pantone guide and printer proof before production.",
      "CMYK conversion uses a generic formula and does not replace an ICC color-managed prepress conversion.",
    ]

    for (const color of colors) {
      try {
        const parsed = parseColor(color.value, color.format)
        const cmyk = rgbToCmyk(parsed.rgb)
        const nearestPantone = findNearestPantone(parsed.rgb)
        const result: z.infer<typeof convertedColorSchema> = {
          ...(color.name ? { name: color.name } : {}),
          input: color.value,
          sourceFormat: parsed.format,
        }

        if (targets.includes("hex")) {
          result.hex = rgbToHex(parsed.rgb)
        }

        if (targets.includes("rgb")) {
          result.rgb = {
            ...parsed.rgb,
            value: formatRgb(parsed.rgb),
          }
        }

        if (targets.includes("cmyk")) {
          result.cmyk = {
            ...cmyk,
            value: formatCmyk(cmyk),
          }
        }

        if (targets.includes("pantone")) {
          result.pantone = {
            code: nearestPantone.code,
            name: nearestPantone.name,
            hex: nearestPantone.hex,
            distance: nearestPantone.distance,
            approximation: parsed.originalPantone !== nearestPantone.name,
          }
        }

        if (shouldIncludePrintSeparation) {
          result.printSeparation = {
            processCmyk: {
              ...cmyk,
              value: formatCmyk(cmyk),
            },
            suggestedSpotColor: {
              name: nearestPantone.name,
              hex: nearestPantone.hex,
              distance: nearestPantone.distance,
            },
            notes: [
              "Use processCmyk for generic four-color process planning.",
              "Use suggestedSpotColor only as a nearest spot-color reference to confirm with the print provider.",
            ],
          }
        }

        converted.push(result)
      } catch (error) {
        errors.push({
          input: color.value,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }

    return {
      success: converted.length > 0,
      converted,
      errors,
      warnings,
    }
  },
})
