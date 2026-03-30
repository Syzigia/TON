import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import * as fs from "fs"
import Replicate from "replicate"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { sanitizePath } from "../../../workspace"
import {
  getFilesystem,
  createTempWorkspace,
  ensureLocalFile,
  uploadToS3,
  cleanupTempWorkspace,
} from "../../../workspace/context"

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_KEY || process.env.REPLICATE_API_TOKEN || "",
})

const OUTPUT_FORMATS = ["png", "webp", "jpeg"] as const

export const imageEnhancerTool = createTool({
  id: "image-enhancer",
  description: `Upscale and enhance images using AI-powered Real-ESRGAN model.

This tool uses the Real-ESRGAN AI model via Replicate to upscale images with high quality. It provides much better results than traditional interpolation methods.

Supported scales: 2x, 3x, 4x

Examples:
- Upscale 2x: { files: ["small-photo.jpg"], scale: 2 }
- Upscale 4x: { files: ["photo.jpg"], scale: 4 }
- Upscale and convert to WebP: { files: ["photo.jpg"], scale: 2, outputFormat: "webp" }
- Custom output: { files: ["image.png"], scale: 2, outputFolder: "upscaled/" }`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of image file paths to upscale"),
    scale: z
      .number()
      .positive()
      .max(4)
      .default(2)
      .describe("Upscale factor (2, 3, or 4)"),
    outputFormat: z
      .enum(OUTPUT_FORMATS)
      .optional()
      .describe("Output format (default: preserve original)"),
    outputFolder: z
      .string()
      .optional()
      .default("output/enhanced")
      .describe("Output folder for enhanced files"),
    quality: z
      .number()
      .min(1)
      .max(100)
      .optional()
      .default(90)
      .describe("Output quality for lossy formats (1-100)"),
    faceEnhance: z
      .boolean()
      .optional()
      .default(false)
      .describe("Apply face enhancement for portraits (slower)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    results: z.array(
      z.object({
        original: z.string(),
        outputPath: z.string(),
        originalWidth: z.number(),
        originalHeight: z.number(),
        newWidth: z.number(),
        newHeight: z.number(),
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
      scale = 2,
      outputFormat,
      outputFolder = "output/enhanced",
      quality = 90,
      faceEnhance = false,
    },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[image-enhancer] Starting:", { files, scale, outputFolder })

    if (![2, 3, 4].includes(scale)) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: `Scale must be 2, 3, or 4. Got: ${scale}`,
        })),
      }
    }

    const apiKey =
      process.env.REPLICATE_API_KEY || process.env.REPLICATE_API_TOKEN
    if (!apiKey) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        results: [],
        errors: files.map((f) => ({
          file: f,
          error: "REPLICATE_API_KEY not configured",
        })),
      }
    }

    const results: Array<{
      original: string
      outputPath: string
      originalWidth: number
      originalHeight: number
      newWidth: number
      newHeight: number
    }> = []
    const errors: Array<{ file: string; error: string }> = []

    for (const file of files) {
      const relFile = sanitizePath(file)
      const exists = await filesystem.exists(relFile)

      if (!exists) {
        errors.push({ file: relFile, error: "File not found" })
        continue
      }

      const tempDir = createTempWorkspace()

      try {
        const { localPath: srcPath } = await ensureLocalFile(
          filesystem,
          relFile,
          tempDir
        )

        const inputBuffer = fs.readFileSync(srcPath)
        const base64Image = inputBuffer.toString("base64")
        const mimeType = getMimeType(srcPath)
        const dataUrl = `data:${mimeType};base64,${base64Image}`

        const originalWidth = await getImageWidth(srcPath)

        let originalHeight: number
        try {
          const sharp = (await import("sharp")).default
          const metadata = await sharp(srcPath).metadata()
          originalHeight = metadata.height || 0
        } catch {
          originalHeight = Math.round(originalWidth * 0.75)
        }

        if (!originalWidth || !originalHeight) {
          errors.push({
            file: relFile,
            error: "Could not read image dimensions",
          })
          continue
        }

        const newWidth = Math.round(originalWidth * scale)
        const newHeight = Math.round(originalHeight * scale)

        const originalExt = path.extname(relFile).toLowerCase()
        const format = outputFormat || originalExt.replace(".", "") || "png"
        const outputExt = format === "jpeg" ? ".jpeg" : `.${format}`

        const outputName = `${path.basename(relFile, originalExt)}_${scale}x${outputExt}`
        const outputPath = `${outputFolder}/${outputName}`
        const localDestPath = path.join(tempDir, outputName)

        console.log(
          `[image-enhancer] Processing ${relFile} with scale ${scale}x`
        )

        const output = await replicate.run("nightmareai/real-esrgan:f121d640", {
          input: {
            image: dataUrl,
            scale: scale,
            face_enhance: faceEnhance,
          },
        })

        const outputUrl = (output as { url: () => string }).url()

        const response = await fetch(outputUrl)
        if (!response.ok) {
          throw new Error(
            `Failed to download enhanced image: ${response.status}`
          )
        }

        const arrayBuffer = await response.arrayBuffer()
        const enhancedBuffer = Buffer.from(arrayBuffer)

        let sharp = (await import("sharp")).default

        switch (format) {
          case "png":
            await sharp(enhancedBuffer).png({ quality }).toFile(localDestPath)
            break
          case "webp":
            await sharp(enhancedBuffer).webp({ quality }).toFile(localDestPath)
            break
          case "jpeg":
            await sharp(enhancedBuffer).jpeg({ quality }).toFile(localDestPath)
            break
        }

        await uploadToS3(filesystem, localDestPath, outputPath)

        results.push({
          original: relFile,
          outputPath,
          originalWidth,
          originalHeight,
          newWidth,
          newHeight,
        })
      } catch (err: any) {
        console.error(
          `[image-enhancer] Error processing ${relFile}:`,
          err.message
        )
        errors.push({ file: relFile, error: err.message })
      } finally {
        cleanupTempWorkspace(tempDir)
      }
    }

    console.log("[image-enhancer] Complete:", {
      processed: results.length,
      failed: errors.length,
    })

    return {
      success: results.length > 0,
      processed: results.length,
      failed: errors.length,
      results,
      errors,
    }
  },
})

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  const mimeTypes: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".tiff": "image/tiff",
    ".tif": "image/tiff",
  }
  return mimeTypes[ext] || "image/jpeg"
}

async function getImageWidth(filePath: string): Promise<number> {
  const sharp = (await import("sharp")).default
  const metadata = await sharp(filePath).metadata()
  return metadata.width || 0
}
