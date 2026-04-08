import { createTool } from "@mastra/core/tools"
import { z } from "zod"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { audioServiceFetch } from "@/lib/audio-service"
import {
  getProjectContext,
  resolveOutputFolder,
} from "../../../workspace/context"
import {
  emitWorkspaceEventByPrefix,
  deriveFolders,
} from "../../../workspace/events"

const AUDIO_FORMATS = ["mp3", "wav", "flac", "m4a", "aac", "ogg"] as const
const BITRATES = ["128k", "192k", "256k", "320k"] as const

type AudioConverterApiResult = {
  output?: string
  error?: string
}

type AudioConverterApiResponse = {
  error?: string
  results?: AudioConverterApiResult[]
}

export const audioConverterTool = createTool({
  id: "audio-converter",
  requireApproval: false,
  description: `Convert an audio (or video) file to a different audio format.

Supported output formats: mp3, wav, flac, m4a, aac, ogg

Examples:
- Convert to MP3: { inputPath: "audio.wav", outputFormat: "mp3" }
- Convert with bitrate: { inputPath: "audio.wav", outputFormat: "mp3", bitrate: "320k" }
- Custom output folder: { inputPath: "audio.wav", outputFormat: "mp3", outputFolder: "converted" }`,
  inputSchema: z.object({
    inputPath: z
      .string()
      .describe("Relative path to the input file within the workspace"),
    outputFormat: z.enum(AUDIO_FORMATS).describe("Desired output format"),
    outputFolder: z
      .string()
      .optional()
      .describe(
        "Optional output folder name within the workspace (default: audioConverted)"
      ),
    bitrate: z
      .enum(BITRATES)
      .optional()
      .default("192k")
      .describe("Bitrate for lossy formats like mp3/aac/ogg (default: 192k)"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    inputPath: z.string(),
    outputPath: z.string(),
    message: z.string(),
  }),
  execute: async (
    { inputPath, outputFormat, outputFolder, bitrate = "192k" },
    context: ToolExecutionContext
  ) => {
    const projectCtx = getProjectContext(context)
    if (!projectCtx) {
      return {
        success: false,
        inputPath,
        outputPath: "",
        message: "No project context",
      }
    }

    // s3Prefix is "users/{userId}/{projectId}" but the API route is /:userId/:projectId
    const { s3Prefix } = projectCtx
    const apiBase = s3Prefix.replace(/^users\//, "")
    const resolvedOutputFolder = resolveOutputFolder(
      context,
      outputFolder,
      "audioConverted"
    )

    console.log("[audio-converter] Calling API:", {
      inputPath,
      outputFormat,
      bitrate,
    })

    let res: Response
    try {
      res = await audioServiceFetch(`/${apiBase}/convert-audio`, {
        method: "POST",
        body: JSON.stringify({
          files: [inputPath],
          outputFormat,
          bitrate,
          ...(resolvedOutputFolder
            ? { outputPath: resolvedOutputFolder }
            : {}),
        }),
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown network error"
      return {
        success: false,
        inputPath,
        outputPath: "",
        message: `Network error: ${message}`,
      }
    }

    const data = (await res.json()) as AudioConverterApiResponse

    if (!res.ok) {
      return {
        success: false,
        inputPath,
        outputPath: "",
        message: data.error ?? `API error ${res.status}`,
      }
    }

    const result = data.results?.[0]
    if (!result) {
      return {
        success: false,
        inputPath,
        outputPath: "",
        message: "Empty response from API",
      }
    }

    if (result.error) {
      return {
        success: false,
        inputPath,
        outputPath: "",
        message: result.error,
      }
    }

    const outputPath = result.output as string
    void emitWorkspaceEventByPrefix({
      s3Prefix,
      eventType: "files_added",
      payload: {
        paths: [outputPath],
        folders: deriveFolders([outputPath]),
        source: "audio-converter",
      },
    })

    return {
      success: true,
      inputPath,
      outputPath,
      message: `Converted to ${outputFormat}: ${outputPath}`,
    }
  },
})
