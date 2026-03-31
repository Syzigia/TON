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

const AUDIO_FORMATS = ["mp3", "wav", "flac", "m4a", "aac", "ogg"] as const
const BITRATES = ["128k", "192k", "256k", "320k"] as const

function spawnWithTimeout(
  command: string,
  args: string[],
  timeoutMs: number = 300000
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

export const audioConverterTool = createTool({
  id: "audio-converter",
  description: `Convert an audio file to a different format.

Supported input formats: mp3, wav, flac, m4a, aac, ogg, avi, mkv, mp4, mov, webm
Supported output formats: mp3, wav, flac, m4a, aac, ogg

Examples:
- Convert to MP3: { inputPath: "audio.wav", outputFormat: "mp3" }
- Convert with bitrate: { inputPath: "audio.wav", outputFormat: "mp3", bitrate: "320k" }
- Custom output: { inputPath: "audio.wav", outputPath: "converted/audio.mp3" }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input audio file within the workspace"),
    outputFormat: z.enum(AUDIO_FORMATS).describe("Desired output format"),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional output path. If not provided, saves to output/ folder"
      ),
    bitrate: z
      .enum(BITRATES)
      .optional()
      .default("192k")
      .describe("Bitrate for compressed formats (default: 192k)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputFormat, outputPath, bitrate = "192k" },
    context: ToolExecutionContext
  ) => {
    const filesystem = getFilesystem(context)

    console.log("[audio-converter] Starting conversion:", {
      inputPath,
      outputFormat,
      bitrate,
    })

    const relInput = sanitizePath(inputPath)

    const exists = await filesystem.exists(relInput)
    if (!exists) {
      console.log("[audio-converter] File not found:", relInput)
      return {
        success: false,
        inputPath: relInput,
        outputPath: "",
        message: `File not found: ${inputPath}`,
      }
    }

    let destPath: string

    if (outputPath) {
      const relOutput = sanitizePath(outputPath)
      destPath = relOutput.includes(".")
        ? relOutput
        : `${relOutput}.${outputFormat}`
    } else {
      const baseName = path.basename(relInput, path.extname(relInput))
      destPath = `output/${baseName}.${outputFormat}`
    }

    const tempDir = createTempWorkspace()

    try {
      const { localPath: srcPath } = await ensureLocalFile(
        filesystem,
        relInput,
        tempDir
      )

      const localDestPath = path.join(tempDir, path.basename(destPath))

      let audioCodec: string
      switch (outputFormat) {
        case "mp3":
          audioCodec = "libmp3lame"
          break
        case "aac":
        case "m4a":
          audioCodec = "aac"
          break
        case "flac":
          audioCodec = "flac"
          break
        case "wav":
          audioCodec = "pcm_s16le"
          break
        case "ogg":
          audioCodec = "libvorbis"
          break
        default:
          audioCodec = "copy"
      }

      const args: string[] = ["-i", srcPath]

      if (audioCodec === "copy") {
        args.push("-c:a", "copy")
      } else if (outputFormat === "wav") {
        args.push("-c:a", audioCodec)
      } else if (outputFormat !== "flac") {
        args.push("-c:a", audioCodec, "-b:a", bitrate)
      } else {
        args.push("-c:a", audioCodec)
      }

      args.push("-y", localDestPath)

      await spawnWithTimeout(ffmpegInstaller.path, args)

      await uploadToS3(filesystem, localDestPath, destPath)

      console.log("[audio-converter] Conversion successful:", destPath)
      return {
        success: true,
        inputPath: relInput,
        outputPath: destPath,
        message: `Audio converted: ${path.basename(relInput)} -> ${path.basename(destPath)}`,
      }
    } catch (err: any) {
      console.log("[audio-converter] Error:", err.message)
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
export const audioConverterTool = null as any
