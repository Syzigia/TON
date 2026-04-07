import { createTool } from "@mastra/core/tools"
import sharp from "sharp"
import pLimit from "p-limit"
import z from "zod"
import { getFilesystem } from "../../../workspace/context"
import { runWithWorkspaceEventsSuppressed } from "../../../workspace/events"

const CONCURRENCY = 3
const BATCH_TIMEOUT_MS = 240_000

const gammaValueSchema = z.enum(["apple", "srgb", "broadcast"])

const operationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("brightness"),
    increase: z.boolean().optional(),
    percentage: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("contrast"),
    value: z.number().min(-100).max(100).optional(),
  }),
  z.object({
    type: z.literal("saturation"),
    value: z.number().min(0).max(200).optional(),
  }),
  z.object({
    type: z.literal("temperature"),
    value: z.number().min(-100).max(100).optional(),
  }),
  z.object({
    type: z.literal("tint"),
    value: z.number().min(-100).max(100).optional(),
  }),
  z.object({
    type: z.literal("sharpen"),
    sigma: z.number().min(0.3).max(10).optional(),
    flat: z.number().min(0).max(1).optional(),
    jagged: z.number().min(0).max(1).optional(),
  }),
  z.object({
    type: z.literal("blur"),
    sigma: z.number().min(0.3).max(100).optional(),
  }),
  z.object({
    type: z.literal("gamma"),
    gamma: gammaValueSchema.optional(),
  }),
  z.object({
    type: z.literal("recover-highlights"),
    value: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("recover-shadows"),
    value: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("vignette"),
    intensity: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("grain"),
    intensity: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("grayscale"),
  }),
  z.object({
    type: z.literal("sepia"),
  }),
  z.object({
    type: z.literal("negative"),
  }),
  z.object({
    type: z.literal("threshold"),
    value: z.number().min(0).max(255).optional(),
  }),
])

const gammaMap = {
  apple: 1.8,
  srgb: 2.2,
  broadcast: 2.4,
} as const

type ExpandedPipelineOperation =
  | { type: "brightness"; increase: boolean; percentage: number }
  | { type: "contrast"; value: number }
  | { type: "saturation"; value: number }
  | { type: "temperature"; value: number }
  | { type: "tint"; value: number }
  | { type: "sharpen"; sigma: number; flat?: number; jagged?: number }
  | { type: "blur"; sigma: number }
  | { type: "gamma"; gamma: keyof typeof gammaMap }
  | { type: "recover-highlights"; value: number }
  | { type: "recover-shadows"; value: number }
  | { type: "vignette"; intensity: number }
  | { type: "grain"; intensity: number }
  | { type: "grayscale" }
  | { type: "sepia" }
  | { type: "negative" }
  | { type: "threshold"; value: number }

function normalizeOutputFolder(raw?: string): string {
  if (!raw) return ""

  const normalized = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/+$/, "")

  if (!normalized) return ""
  if (normalized.includes("..") || normalized.includes("\0")) {
    throw new Error("Invalid outputFolder")
  }

  return normalized
}

function splitBaseNameAndExt(filePath: string): {
  baseName: string
  ext: string
} {
  const fileName = filePath.split("/").pop() || filePath
  const ext = fileName.includes(".") ? `.${fileName.split(".").pop()}` : ""
  const baseName = fileName.replace(ext, "")
  return { baseName, ext }
}

async function resolveUniqueOutputPath(
  fs: ReturnType<typeof getFilesystem>,
  targetPath: string
): Promise<string> {
  const exists = await fs.exists(targetPath)
  if (!exists) return targetPath

  const { baseName, ext } = splitBaseNameAndExt(targetPath)
  const folder = targetPath.includes("/")
    ? targetPath.slice(0, targetPath.lastIndexOf("/"))
    : ""

  let counter = 2
  while (counter <= 999) {
    const candidateName = `${baseName}-${counter}${ext}`
    const candidatePath = folder ? `${folder}/${candidateName}` : candidateName
    if (!(await fs.exists(candidatePath))) {
      return candidatePath
    }
    counter += 1
  }

  throw new Error("Unable to generate unique output path")
}

function mapTemperatureToChannelGains(value: number): {
  redGain: number
  greenGain: number
  blueGain: number
} {
  const normalized = value / 100
  return {
    redGain: 1 + 0.22 * normalized,
    greenGain: 1 + 0.06 * normalized,
    blueGain: 1 - 0.22 * normalized,
  }
}

function mapTintToGreenGain(value: number): number {
  return 1 + (value / 100) * 0.25
}

function mapHighlightValueToLuminanceGain(value: number): number {
  return 1 - (value / 100) * 0.35
}

function mapShadowValueToLuminanceGain(value: number): number {
  return 1 + (value / 100) * 0.35
}

function gaussianRandom(): number {
  const u = 1 - Math.random()
  const v = Math.random()
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v)
}

async function generateGrainLayer(
  width: number,
  height: number,
  intensity: number
): Promise<Buffer> {
  const channels = 4
  const buffer = Buffer.alloc(width * height * channels)
  const intensityFactor = (intensity / 100) * 0.15

  for (let i = 0; i < width * height; i++) {
    const idx = i * channels
    let noise = gaussianRandom() * intensityFactor
    noise = Math.max(-0.5, Math.min(0.5, noise))
    const grayValue = Math.round(128 + noise * 255)

    buffer[idx] = grayValue
    buffer[idx + 1] = grayValue
    buffer[idx + 2] = grayValue
    buffer[idx + 3] = 255
  }

  return sharp(buffer, {
    raw: {
      width,
      height,
      channels: 4,
    },
  })
    .png()
    .toBuffer()
}

async function generateVignetteGradient(
  width: number,
  height: number,
  intensity: number
): Promise<Buffer> {
  const channels = 4
  const buffer = Buffer.alloc(width * height * channels)
  const centerX = width / 2
  const centerY = height / 2
  const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY)
  const intensityFactor = (intensity / 100) * 0.7

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels
      const distanceX = x - centerX
      const distanceY = y - centerY
      const distance = Math.sqrt(distanceX * distanceX + distanceY * distanceY)
      const normalizedDistance = distance / maxDistance
      const alpha = Math.pow(normalizedDistance, 2) * intensityFactor * 255

      buffer[idx] = 0
      buffer[idx + 1] = 0
      buffer[idx + 2] = 0
      buffer[idx + 3] = Math.min(255, Math.max(0, Math.round(alpha)))
    }
  }

  return sharp(buffer, {
    raw: {
      width,
      height,
      channels: 4,
    },
  })
    .png()
    .toBuffer()
}

async function applyOperation(
  imageBuffer: Buffer,
  operation: ExpandedPipelineOperation
): Promise<Buffer> {
  switch (operation.type) {
    case "brightness": {
      const brightness = operation.increase
        ? 1 + operation.percentage / 100
        : 1 - operation.percentage / 100
      return sharp(imageBuffer).modulate({ brightness }).toBuffer()
    }

    case "contrast": {
      const multiplier = 1 + operation.value / 100
      return sharp(imageBuffer).linear(multiplier).toBuffer()
    }

    case "saturation": {
      return sharp(imageBuffer)
        .modulate({ saturation: operation.value / 100 })
        .toBuffer()
    }

    case "temperature": {
      const metadata = await sharp(imageBuffer).metadata()
      const hasAlpha = metadata.hasAlpha === true
      const gains = mapTemperatureToChannelGains(operation.value)
      const channelGain = hasAlpha
        ? [gains.redGain, gains.greenGain, gains.blueGain, 1]
        : [gains.redGain, gains.greenGain, gains.blueGain]
      const offsets = hasAlpha ? [0, 0, 0, 0] : [0, 0, 0]
      return sharp(imageBuffer).linear(channelGain, offsets).toBuffer()
    }

    case "tint": {
      const metadata = await sharp(imageBuffer).metadata()
      const hasAlpha = metadata.hasAlpha === true
      const greenGain = mapTintToGreenGain(operation.value)
      const channelGain = hasAlpha ? [1, greenGain, 1, 1] : [1, greenGain, 1]
      const offsets = hasAlpha ? [0, 0, 0, 0] : [0, 0, 0]
      return sharp(imageBuffer).linear(channelGain, offsets).toBuffer()
    }

    case "sharpen": {
      if (operation.flat !== undefined && operation.jagged !== undefined) {
        return sharp(imageBuffer)
          .sharpen(operation.sigma, operation.flat, operation.jagged)
          .toBuffer()
      }
      if (operation.flat !== undefined) {
        return sharp(imageBuffer)
          .sharpen(operation.sigma, operation.flat)
          .toBuffer()
      }
      return sharp(imageBuffer).sharpen(operation.sigma).toBuffer()
    }

    case "blur":
      return sharp(imageBuffer).blur(operation.sigma).toBuffer()

    case "gamma":
      return sharp(imageBuffer).gamma(gammaMap[operation.gamma]).toBuffer()

    case "recover-highlights": {
      const metadata = await sharp(imageBuffer).metadata()
      const hasAlpha = metadata.hasAlpha === true
      const gain = mapHighlightValueToLuminanceGain(operation.value)
      const channelGain = hasAlpha ? [gain, 1, 1, 1] : [gain, 1, 1]
      const offsets = hasAlpha ? [0, 0, 0, 0] : [0, 0, 0]
      return sharp(imageBuffer)
        .pipelineColourspace("lab")
        .linear(channelGain, offsets)
        .toColourspace("srgb")
        .toBuffer()
    }

    case "recover-shadows": {
      const metadata = await sharp(imageBuffer).metadata()
      const hasAlpha = metadata.hasAlpha === true
      const gain = mapShadowValueToLuminanceGain(operation.value)
      const channelGain = hasAlpha ? [gain, 1, 1, 1] : [gain, 1, 1]
      const offsets = hasAlpha ? [0, 0, 0, 0] : [0, 0, 0]
      return sharp(imageBuffer)
        .pipelineColourspace("lab")
        .linear(channelGain, offsets)
        .toColourspace("srgb")
        .toBuffer()
    }

    case "vignette": {
      const metadata = await sharp(imageBuffer).metadata()
      const width = metadata.width ?? 0
      const height = metadata.height ?? 0
      if (width <= 0 || height <= 0) {
        throw new Error("Could not determine image dimensions for vignette")
      }

      const overlay = await generateVignetteGradient(
        width,
        height,
        operation.intensity
      )
      return sharp(imageBuffer)
        .composite([{ input: overlay, blend: "multiply" }])
        .toBuffer()
    }

    case "grain": {
      if (operation.intensity === 0) {
        return imageBuffer
      }

      const metadata = await sharp(imageBuffer).metadata()
      const width = metadata.width ?? 0
      const height = metadata.height ?? 0
      if (width <= 0 || height <= 0) {
        throw new Error("Could not determine image dimensions for grain")
      }

      const overlay = await generateGrainLayer(
        width,
        height,
        operation.intensity
      )
      return sharp(imageBuffer)
        .composite([{ input: overlay, blend: "overlay" }])
        .toBuffer()
    }

    case "grayscale":
      return sharp(imageBuffer).grayscale().toBuffer()

    case "sepia":
      return sharp(imageBuffer)
        .recomb([
          [0.393, 0.769, 0.189],
          [0.349, 0.686, 0.168],
          [0.272, 0.534, 0.131],
        ])
        .toBuffer()

    case "negative":
      return sharp(imageBuffer).negate().toBuffer()

    case "threshold":
      return sharp(imageBuffer)
        .threshold(operation.value, { greyscale: true })
        .toBuffer()

    default: {
      const exhaustive: never = operation
      throw new Error(`Unsupported operation: ${JSON.stringify(exhaustive)}`)
    }
  }
}

export const photoPipelineTool = createTool({
  id: "photo-pipeline",
  description: `Apply multiple photo operations in a single sequential pipeline and produce one final output per input file.

Use this tool when the user requests 2+ edits over the same image (e.g., contrast + saturation + sharpen).
Default output location is workspace root (no extra output folder).

If the user asks for alternatives/versions, use individual tools instead of this pipeline.
`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of input image paths in the workspace"),
    operations: z
      .array(operationSchema)
      .min(1)
      .describe("Ordered list of operations to apply sequentially"),
    outputFolder: z
      .string()
      .optional()
      .describe(
        "Optional output folder. Omit or use '.' to save at workspace root"
      ),
    outputSuffix: z
      .string()
      .optional()
      .default("__final")
      .describe("Suffix appended before extension for the final output"),
    emitWorkspaceEvent: z
      .boolean()
      .optional()
      .default(true)
      .describe(
        "Whether workspace file events should be emitted for generated outputs."
      ),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    skipped: z.number(),
    remaining: z.array(z.string()),
    results: z.array(
      z.object({
        input: z.string(),
        outputPath: z.string(),
        operationsApplied: z.number(),
      })
    ),
    errors: z.array(
      z.object({
        file: z.string(),
        error: z.string(),
      })
    ),
  }),
  execute: async (
    {
      files,
      operations,
      outputFolder,
      outputSuffix,
      emitWorkspaceEvent = true,
    },
    context
  ) => {
    const fs = getFilesystem(context)
    const results: Array<{
      input: string
      outputPath: string
      operationsApplied: number
    }> = []
    const errors: Array<{ file: string; error: string }> = []
    const skipped: string[] = []

    let normalizedOutputFolder = ""
    try {
      normalizedOutputFolder = normalizeOutputFolder(outputFolder)
    } catch (error) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        skipped: 0,
        remaining: [],
        results: [],
        errors: files.map((file) => ({
          file,
          error: error instanceof Error ? error.message : String(error),
        })),
      }
    }

    const expandedOperations: ExpandedPipelineOperation[] = operations.map(
      (operation) => {
        switch (operation.type) {
          case "brightness":
            return {
              type: "brightness",
              increase: operation.increase ?? true,
              percentage: operation.percentage ?? 20,
            }
          case "contrast":
            return { type: "contrast", value: operation.value ?? 40 }
          case "saturation":
            return { type: "saturation", value: operation.value ?? 130 }
          case "temperature":
            return { type: "temperature", value: operation.value ?? 30 }
          case "tint":
            return { type: "tint", value: operation.value ?? 0 }
          case "sharpen":
            return {
              type: "sharpen",
              sigma: operation.sigma ?? 1.0,
              flat: operation.flat,
              jagged: operation.jagged,
            }
          case "blur":
            return { type: "blur", sigma: operation.sigma ?? 3.0 }
          case "gamma": {
            const gamma = operation.gamma ?? "srgb"
            return { type: "gamma", gamma }
          }
          case "recover-highlights":
            return { type: "recover-highlights", value: operation.value ?? 45 }
          case "recover-shadows":
            return { type: "recover-shadows", value: operation.value ?? 45 }
          case "vignette":
            return { type: "vignette", intensity: operation.intensity ?? 50 }
          case "grain":
            return { type: "grain", intensity: operation.intensity ?? 40 }
          case "grayscale":
          case "sepia":
          case "negative":
            return operation
          case "threshold":
            return { type: "threshold", value: operation.value ?? 128 }
          default: {
            const exhaustive: never = operation
            throw new Error(
              `Unsupported operation: ${JSON.stringify(exhaustive)}`
            )
          }
        }
      }
    )

    const limit = pLimit(CONCURRENCY)
    const start = Date.now()

    const processBatch = async () => {
      const promises = files.map((file) =>
        limit(async () => {
          if (Date.now() - start > BATCH_TIMEOUT_MS) {
            skipped.push(file)
            return
          }

          try {
            const exists = await fs.exists(file)
            if (!exists) {
              errors.push({ file, error: "File not found in workspace" })
              return
            }

            let currentBuffer = (await fs.readFile(file)) as Buffer
            for (const operation of expandedOperations) {
              currentBuffer = await applyOperation(currentBuffer, operation)
            }

            const { baseName, ext } = splitBaseNameAndExt(file)
            const safeSuffix = (outputSuffix ?? "__final").trim() || "__final"
            const fileName = `${baseName}${safeSuffix}${ext}`
            const targetPath = normalizedOutputFolder
              ? `${normalizedOutputFolder}/${fileName}`
              : fileName
            const outputPath = await resolveUniqueOutputPath(fs, targetPath)

            await fs.writeFile(outputPath, currentBuffer)
            results.push({
              input: file,
              outputPath,
              operationsApplied: expandedOperations.length,
            })
          } catch (error) {
            errors.push({
              file,
              error: error instanceof Error ? error.message : String(error),
            })
          }
        })
      )

      await Promise.all(promises)
    }

    if (emitWorkspaceEvent) {
      await processBatch()
    } else {
      await runWithWorkspaceEventsSuppressed(processBatch)
    }

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      skipped: skipped.length,
      remaining: skipped,
      results,
      errors,
    }
  },
})
