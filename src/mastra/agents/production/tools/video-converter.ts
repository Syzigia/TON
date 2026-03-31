// Tool disabled - requires @ffmpeg-installer/ffmpeg
// TODO: Re-enable when FFmpeg is needed

/*
import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import * as path from "path"
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg"
import { spawn } from "child_process"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { sanitizePath } from "../../../workspace"
import {
  getFilesystem,
  createTempWorkspace,
  ensureLocalFile,
  uploadToS3,
  cleanupTempWorkspace,
} from "../../../workspace/context"

const VIDEO_FORMATS = ["mp4", "mov", "avi", "mkv", "webm", "flv"] as const
const CODECS = ["copy", "h264", "h265", "vp9"] as const
const QUALITY_PRESETS = ["low", "medium", "high"] as const

const CRF_VALUES = {
  low: 28,
  medium: 23,
  high: 18,
}

function spawnWithTimeout(
  command: string,
  args: string[],
  timeoutMs: number = 600000
): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args)

    const timeout = setTimeout(() => {
      proc.kill("SIGKILL")
      reject(new Error(`Process exceeded ${timeoutMs}ms timeout`))
    }, timeoutMs)

    proc.on("close", (code) => {
      clearTimeout(timeout)
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg exited with code ${code}`))
    })

    proc.on("error", (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

function getCodecArgs(
  codec: string | undefined,
  quality: string
): { videoCodec: string; extraArgs: string[] } {
  if (!codec || codec === "copy") {
    return { videoCodec: "copy", extraArgs: [] }
  }

  const crf =
    CRF_VALUES[quality as keyof typeof CRF_VALUES] || CRF_VALUES.medium

  switch (codec) {
    case "h264":
      return {
        videoCodec: "libx264",
        extraArgs: ["-crf", crf.toString(), "-preset", "medium"],
      }
    case "h265":
      return {
        videoCodec: "libx265",
        extraArgs: ["-crf", crf.toString(), "-preset", "medium"],
      }
    case "vp9":
      return {
        videoCodec: "libvpx-vp9",
        extraArgs: ["-crf", crf.toString(), "-b:v", "0"],
      }
    default:
      return { videoCodec: "copy", extraArgs: [] }
  }
}

export const videoConverterTool = createTool({
  id: "video-converter",
  description: `Convert a video file to a different format.

Supported input formats: mp4, mov, avi, mkv, webm, flv, wmv, ogv
Supported output formats: mp4, mov, avi, mkv, webm, flv

Codec options:
- copy: Copy streams without re-encoding (fastest)
- h264: H.264/AVC codec (best compatibility)
- h265: H.265/HEVC codec (better compression)
- vp9: VP9 codec (good for web)

Quality presets (CRF values):
- low: 28 (smaller file, lower quality)
- medium: 23 (balanced, default)
- high: 18 (larger file, better quality)

If codec is not specified, it will be auto-detected based on output format.
If quality is not specified, it defaults to medium.

Examples:
- Convert to MP4: { inputPath: "video.mov", outputFormat: "mp4" }
- Convert with specific codec: { inputPath: "video.mov", outputFormat: "mp4", codec: "h264", quality: "high" }
- Custom output: { inputPath: "video.mov", outputPath: "converted/video.mp4" }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input video file within the workspace"),
    outputFormat: z
      .enum(VIDEO_FORMATS)
      .optional()
      .describe(
        "Desired output format. If not provided, auto-detects from outputPath or defaults to mp4"
      ),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path. If not provided, saves to output/ folder"
      ),
    codec: z
      .enum(CODECS)
      .optional()
      .describe(
        "Video codec: copy (fast), h264, h265, vp9. Auto-detected if not specified"
      ),
    quality: z
      .enum(QUALITY_PRESETS)
      .optional()
      .default("medium")
      .describe("Quality: low, medium (default), high"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputFormat, outputPath, codec, quality = "medium" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[video-converter] Starting conversion:", {
      inputPath,
      outputFormat,
      codec,
      quality,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[video-converter] File not found:", relInput)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    let finalOutputFormat = outputFormat
    let finalOutputPath = ""

    if (outputPath) {
      const relOutput = sanitizePath(outputPath)
      finalOutputPath = relOutput.includes(".") ? relOutput : `${relOutput}.mp4`
      if (!finalOutputFormat) {
        const ext = path.extname(finalOutputPath).toLowerCase().slice(1)
        if (VIDEO_FORMATS.includes(ext as any)) {
          finalOutputFormat = ext as (typeof VIDEO_FORMATS)[number]
        } else {
          finalOutputFormat = "mp4"
        }
      }
    } else {
      if (!finalOutputFormat) {
        finalOutputFormat = "mp4"
      }
      const baseName = path.basename(relInput, path.extname(relInput))
      finalOutputPath = `output/${baseName}.${finalOutputFormat}`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const localDestPath = path.join(tempDir, path.basename(finalOutputPath))

      const args: string[] = ["-i", srcPath]

      const { videoCodec, extraArgs } = getCodecArgs(codec, quality)

      if (videoCodec !== "copy") {
        args.push("-c:v", videoCodec)
        args.push(...extraArgs)
      } else {
        args.push("-c:v", "copy")
      }

      args.push("-c:a", "copy", "-y", localDestPath)

      await spawnWithTimeout(ffmpegInstaller.path, args)

      await uploadToS3(filesystem, localDestPath, finalOutputPath)

      console.log("[video-converter] Conversion successful:", finalOutputPath)
      return {
        success: true,
        inputPath: relInput,
        outputPath: finalOutputPath,
        message: `Video converted: ${path.basename(relInput)} -> ${path.basename(finalOutputPath)} (${videoCodec}${videoCodec !== "copy" ? `, CRF ${CRF_VALUES[quality as keyof typeof CRF_VALUES]}` : ""})`,
      }
    } catch (err: any) {
      console.log("[video-converter] Error:", err.message)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `Error converting: ${err.message}`,
      }
    } finally {
      cleanupTempWorkspace(tempDir)
    }
  },
})
*/

// Placeholder export to prevent import errors
export const videoConverterTool = null as any
