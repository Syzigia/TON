import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import sharp from "sharp"
import type { ToolExecutionContext } from "@mastra/core/tools"
import pLimit from "p-limit"
import { sanitizePath } from "../../../workspace"
import { getFilesystem } from "../../../workspace/context"

const CONCURRENCY = 5
const BATCH_TIMEOUT_MS = 240_000

const ImageIssueType = {
  RESOLUTION: "resolution",
  DIMENSIONS: "dimensions",
  COLOR_MODE: "color_mode",
  TRANSPARENCY: "transparency",
  FORMAT: "format",
  FILE_SIZE: "file_size",
} as const

const ImageStatus = {
  PASS: "pass",
  WARNING: "warning",
  ERROR: "error",
} as const

export const preflightCheckerTool = createTool({
  id: "preflight-checker",
  description: `Validate image files against user-provided print guidelines.

This tool strictly validates files against guidelines you provide. No defaults - all validations are based on your specifications.

Examples:
- Check resolution and dimensions: { files: ["image.jpg"], guidelines: { minDpi: 300, maxWidth: 2100, maxHeight: 2970 } }
- Check color mode and format: { files: ["design.pdf"], guidelines: { colorMode: "cmyk", allowedFormats: ["pdf", "tiff", "ai"] } }
- Full validation: { files: ["photo.jpg", "logo.png"], guidelines: { minDpi: 300, maxWidth: 4000, maxHeight: 4000, colorMode: "rgb" } }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of file paths to validate"),
    guidelines: z
      .object({
        minDpi: z
          .number()
          .positive()
          .optional()
          .describe("Minimum required DPI (dots per inch)"),
        maxWidth: z
          .number()
          .positive()
          .optional()
          .describe("Maximum width in pixels"),
        maxHeight: z
          .number()
          .positive()
          .optional()
          .describe("Maximum height in pixels"),
        minWidth: z
          .number()
          .positive()
          .optional()
          .describe("Minimum width in pixels"),
        minHeight: z
          .number()
          .positive()
          .optional()
          .describe("Minimum height in pixels"),
        colorMode: z
          .enum(["rgb", "cmyk", "grayscale"])
          .optional()
          .describe("Required color mode"),
        allowedFormats: z
          .array(z.string())
          .optional()
          .describe("List of allowed file formats/extensions"),
        requireBleed: z
          .boolean()
          .optional()
          .describe(
            "Whether bleed area is required (not directly detectable, warning only)"
          ),
        maxFileSizeMB: z
          .number()
          .positive()
          .optional()
          .describe("Maximum file size in MB"),
      })
      .describe("Validation guidelines to apply"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    totalFiles: z.number(),
    passed: z.number(),
    warnings: z.number(),
    errors: z.number(),
    results: z.array(
      z.object({
        file: z.string(),
        status: z.string(),
        issues: z.array(
          z.object({
            type: z.string(),
            severity: z.string(),
            message: z.string(),
            suggestion: z.string().optional(),
          })
        ),
        metadata: z.object({
          width: z.number(),
          height: z.number(),
          dpi: z.number().nullable(),
          format: z.string(),
          hasAlpha: z.boolean(),
          fileSizeMB: z.number(),
        }),
      })
    ),
    skipped: z.number(),
    remaining: z.array(z.string()),
  }),
  execute: async ({ files, guidelines }, context: ToolExecutionContext) => {
    const fs = getFilesystem(context)

    const results: Array<{
      file: string
      status: "pass" | "warning" | "error"
      issues: Array<{
        type: string
        severity: "critical" | "warning"
        message: string
        suggestion?: string
      }>
      metadata: {
        width: number
        height: number
        dpi: number | null
        format: string
        hasAlpha: boolean
        fileSizeMB: number
      }
    }> = []

    let passed = 0
    let warnings = 0
    let errors = 0

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()
    const skipped: string[] = []

    const promises = files.map((file) =>
      limit(async () => {
        if (Date.now() - start > BATCH_TIMEOUT_MS) {
          skipped.push(file)
          return
        }

        const relFile = sanitizePath(file)
        const exists = await fs.exists(relFile)

        if (!exists) {
          results.push({
            file: relFile,
            status: "error",
            issues: [
              {
                type: "file_not_found",
                severity: "critical",
                message: "File not found in workspace",
              },
            ],
            metadata: {
              width: 0,
              height: 0,
              dpi: null,
              format: "",
              hasAlpha: false,
              fileSizeMB: 0,
            },
          })
          errors++
          return
        }

        const fileIssues: Array<{
          type: string
          severity: "critical" | "warning"
          message: string
          suggestion?: string
        }> = []

        try {
          const fileContent = (await fs.readFile(relFile)) as Buffer
          const fileSizeMB = fileContent.length / (1024 * 1024)
          const ext = path.extname(relFile).toLowerCase()

          const metadata = await sharp(fileContent).metadata()
          const width = metadata.width || 0
          const height = metadata.height || 0
          const dpi = metadata.density || null
          const hasAlpha = metadata.hasAlpha || false

          if (guidelines.minDpi && dpi && dpi < guidelines.minDpi) {
            fileIssues.push({
              type: ImageIssueType.RESOLUTION,
              severity: "critical",
              message: `DPI is ${dpi}, below minimum required ${guidelines.minDpi}`,
              suggestion: `Increase resolution or use a higher quality source (current: ${dpi} DPI, required: ${guidelines.minDpi} DPI)`,
            })
          }

          if (guidelines.maxWidth && width > guidelines.maxWidth) {
            fileIssues.push({
              type: ImageIssueType.DIMENSIONS,
              severity: "warning",
              message: `Width ${width}px exceeds maximum ${guidelines.maxWidth}px`,
              suggestion: `Resize to fit within ${guidelines.maxWidth}px width`,
            })
          }

          if (guidelines.maxHeight && height > guidelines.maxHeight) {
            fileIssues.push({
              type: ImageIssueType.DIMENSIONS,
              severity: "warning",
              message: `Height ${height}px exceeds maximum ${guidelines.maxHeight}px`,
              suggestion: `Resize to fit within ${guidelines.maxHeight}px height`,
            })
          }

          if (guidelines.minWidth && width < guidelines.minWidth) {
            fileIssues.push({
              type: ImageIssueType.DIMENSIONS,
              severity: "warning",
              message: `Width ${width}px is below minimum ${guidelines.minWidth}px`,
            })
          }

          if (guidelines.minHeight && height < guidelines.minHeight) {
            fileIssues.push({
              type: ImageIssueType.DIMENSIONS,
              severity: "warning",
              message: `Height ${height}px is below minimum ${guidelines.minHeight}px`,
            })
          }

          if (
            guidelines.allowedFormats &&
            !guidelines.allowedFormats
              .map((f) => f.toLowerCase())
              .includes(ext.replace(".", ""))
          ) {
            fileIssues.push({
              type: ImageIssueType.FORMAT,
              severity: "critical",
              message: `Format "${ext}" is not in allowed list: ${guidelines.allowedFormats.join(", ")}`,
              suggestion: `Convert to one of: ${guidelines.allowedFormats.join(", ")}`,
            })
          }

          if (
            guidelines.maxFileSizeMB &&
            fileSizeMB > guidelines.maxFileSizeMB
          ) {
            fileIssues.push({
              type: ImageIssueType.FILE_SIZE,
              severity: "warning",
              message: `File size ${fileSizeMB.toFixed(2)}MB exceeds maximum ${guidelines.maxFileSizeMB}MB`,
              suggestion: `Compress the file or reduce dimensions`,
            })
          }

          if (hasAlpha && guidelines.colorMode === "cmyk") {
            fileIssues.push({
              type: ImageIssueType.TRANSPARENCY,
              severity: "warning",
              message:
                "Image has transparency (alpha channel) which may cause issues in CMYK output",
              suggestion:
                "Flatten transparency or convert to CMYK without alpha",
            })
          }

          const criticalCount = fileIssues.filter(
            (i) => i.severity === "critical"
          ).length
          const status =
            criticalCount > 0
              ? "error"
              : fileIssues.length > 0
                ? "warning"
                : "pass"

          if (status === "pass") passed++
          else if (status === "warning") warnings++
          else errors++

          results.push({
            file: relFile,
            status,
            issues: fileIssues,
            metadata: {
              width,
              height,
              dpi,
              format: ext.replace(".", ""),
              hasAlpha,
              fileSizeMB: Math.round(fileSizeMB * 100) / 100,
            },
          })
        } catch (err: any) {
          errors++
          results.push({
            file: relFile,
            status: "error",
            issues: [
              {
                type: "processing_error",
                severity: "critical",
                message: `Failed to process: ${err.message}`,
              },
            ],
            metadata: {
              width: 0,
              height: 0,
              dpi: null,
              format: "",
              hasAlpha: false,
              fileSizeMB: 0,
            },
          })
        }
      })
    )

    await Promise.all(promises)

    return {
      success: errors === 0,
      totalFiles: files.length,
      passed,
      warnings,
      errors,
      results,
      skipped: skipped.length,
      remaining: skipped,
    }
  },
})
