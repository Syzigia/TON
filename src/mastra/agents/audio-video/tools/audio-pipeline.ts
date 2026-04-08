import { createTool } from "@mastra/core/tools"
import type { ToolExecutionContext } from "@mastra/core/tools"
import { z } from "zod"
import { audioServiceFetch } from "@/lib/audio-service"
import {
  getProjectContext,
  resolveOutputFolder,
} from "../../../workspace/context"
import {
  deriveFolders,
  emitWorkspaceEventByPrefix,
  runWithWorkspaceEventsSuppressed,
} from "../../../workspace/events"

function sortUnique(values: string[]): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b))
}

function collectOutputPaths(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") {
    return []
  }

  const record = payload as Record<string, unknown>
  const results = Array.isArray(record.results) ? record.results : []
  const outputs: string[] = []

  for (const item of results) {
    if (!item || typeof item !== "object") {
      continue
    }
    const entry = item as Record<string, unknown>

    if (typeof entry.output === "string") {
      outputs.push(entry.output)
    }

    if (Array.isArray(entry.clips)) {
      for (const clip of entry.clips) {
        if (
          clip &&
          typeof clip === "object" &&
          typeof (clip as Record<string, unknown>).output === "string"
        ) {
          outputs.push((clip as Record<string, string>).output)
        }
      }
    }
  }

  return sortUnique(outputs)
}

export const audioPipelineTool = createTool({
  id: "audio-pipeline",
  requireApproval: false,
  description: `Run multiple audio/video operations sequentially as one pipeline.

Use this tool when the user asks for chained processing over the same file,
for example: remove silence, then normalize, then transcribe.

It returns final outputs and can emit a single consolidated workspace event.
`,
  inputSchema: z.object({
    files: z
      .array(z.string())
      .min(1)
      .describe("Array of relative audio/video paths in workspace"),
    steps: z
      .array(
        z.discriminatedUnion("type", [
          z.object({
            type: z.literal("remove-silence"),
            silenceDuration: z.number().positive().optional().default(2),
            threshold: z.number().max(0).optional().default(-50),
          }),
          z.object({
            type: z.literal("normalize-audio"),
          }),
          z.object({
            type: z.literal("transcribe"),
            locale: z.string().optional(),
          }),
        ])
      )
      .min(1)
      .describe("Ordered list of operations to execute sequentially"),
    outputFolder: z
      .string()
      .optional()
      .describe(
        "Optional output folder for final step results. Omit to use defaults."
      ),
    keepIntermediates: z
      .boolean()
      .optional()
      .default(false)
      .describe(
        "When false, suppress workspace events for intermediate outputs."
      ),
    emitWorkspaceEvent: z
      .boolean()
      .optional()
      .default(true)
      .describe("Emit one consolidated workspace event at the end."),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    processed: z.number(),
    failed: z.number(),
    finalStep: z.string().optional(),
    finalOutputs: z.array(z.string()),
    stepSummaries: z.array(
      z.object({
        step: z.string(),
        processed: z.number(),
        failed: z.number(),
        outputs: z.array(z.string()),
      })
    ),
    errors: z.array(
      z.object({
        step: z.string(),
        file: z.string(),
        error: z.string(),
      })
    ),
  }),
  execute: async (
    {
      files,
      steps,
      outputFolder,
      keepIntermediates = false,
      emitWorkspaceEvent = true,
    },
    context: ToolExecutionContext
  ) => {
    const projectCtx = getProjectContext(context)
    if (!projectCtx) {
      return {
        success: false,
        processed: 0,
        failed: files.length,
        finalStep: undefined,
        finalOutputs: [],
        stepSummaries: [],
        errors: files.map((file) => ({
          step: "init",
          file,
          error: "No project context",
        })),
      }
    }

    const { s3Prefix } = projectCtx
    const apiBase = s3Prefix.replace(/^users\//, "")
    const resolvedOutputFolder = resolveOutputFolder(context, outputFolder)

    let currentInputs = [...files]
    const stepSummaries: Array<{
      step: string
      processed: number
      failed: number
      outputs: string[]
    }> = []
    const aggregatedErrors: Array<{
      step: string
      file: string
      error: string
    }> = []

    const executeCore = async () => {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]
        const isFinal = i === steps.length - 1

        let endpoint = ""
        let body: Record<string, unknown> = { files: currentInputs }

        if (step.type === "remove-silence") {
          endpoint = "remove-silence"
          body = {
            files: currentInputs,
            silenceDuration: step.silenceDuration ?? 2,
            threshold: step.threshold ?? -50,
            ...(isFinal && resolvedOutputFolder
              ? { outputPath: resolvedOutputFolder }
              : {}),
          }
        } else if (step.type === "normalize-audio") {
          endpoint = "normalize"
          body = {
            files: currentInputs,
            ...(isFinal && resolvedOutputFolder
              ? { outputPath: resolvedOutputFolder }
              : {}),
          }
        } else if (step.type === "transcribe") {
          endpoint = "transcribe"
          body = {
            files: currentInputs,
            ...(step.locale ? { locale: step.locale } : {}),
            ...(isFinal && resolvedOutputFolder
              ? { outputPath: resolvedOutputFolder }
              : {}),
          }
        }

        let response: Response
        try {
          response = await audioServiceFetch(`/${apiBase}/${endpoint}`, {
            method: "POST",
            body: JSON.stringify(body),
          })
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Unknown network error"
          for (const file of currentInputs) {
            aggregatedErrors.push({
              step: step.type,
              file,
              error: `Network error: ${message}`,
            })
          }
          break
        }

        const data = (await response.json()) as Record<string, unknown>
        if (!response.ok) {
          const errorMessage =
            typeof data.error === "string"
              ? data.error
              : `API error ${response.status}`
          for (const file of currentInputs) {
            aggregatedErrors.push({
              step: step.type,
              file,
              error: errorMessage,
            })
          }
          break
        }

        const outputs = collectOutputPaths(data)
        const apiResults = Array.isArray(data.results) ? data.results : []
        const processed = apiResults.filter((r) => {
          if (!r || typeof r !== "object") return false
          return !(r as Record<string, unknown>).error
        }).length
        const failed = apiResults.length - processed

        for (const item of apiResults) {
          if (!item || typeof item !== "object") continue
          const record = item as Record<string, unknown>
          if (typeof record.error === "string") {
            const file =
              typeof record.input === "string"
                ? record.input
                : (currentInputs[0] ?? "unknown")
            aggregatedErrors.push({
              step: step.type,
              file,
              error: record.error,
            })
          }
        }

        stepSummaries.push({
          step: step.type,
          processed,
          failed,
          outputs,
        })

        if (!outputs.length) {
          break
        }

        currentInputs = outputs
      }
    }

    if (keepIntermediates) {
      await executeCore()
    } else {
      await runWithWorkspaceEventsSuppressed(executeCore)
    }

    const finalOutputs =
      stepSummaries.length > 0
        ? stepSummaries[stepSummaries.length - 1]!.outputs
        : []
    const finalStep =
      stepSummaries.length > 0
        ? stepSummaries[stepSummaries.length - 1]!.step
        : undefined

    if (emitWorkspaceEvent && finalOutputs.length > 0) {
      void emitWorkspaceEventByPrefix({
        s3Prefix,
        eventType: "files_added",
        payload: {
          paths: finalOutputs,
          folders: deriveFolders(finalOutputs),
          source: "audio-pipeline",
        },
      })
    }

    return {
      success: finalOutputs.length > 0,
      processed: finalOutputs.length,
      failed: aggregatedErrors.length,
      finalStep,
      finalOutputs,
      stepSummaries,
      errors: aggregatedErrors,
    }
  },
})
