import type { ToolExecutionContext } from "@mastra/core/tools"
import { executeWithPolicy } from "../agents/tool-execution"
import { getToolRuntimePolicy } from "../tools/tool-runtime-policy"
import { getProjectContext } from "../workspace/context"
import { logFileOperation } from "./usage-logger"

type ToolWithExecute = {
  id?: string
  execute?: (
    input: unknown,
    context: ToolExecutionContext
  ) => Promise<unknown>
  [key: string]: unknown
}

type ToolCollection = Record<string, unknown>

export function wrapToolsWithLogging<T extends ToolCollection>(
  tools: T,
  agentName: string
): T {
  const wrapped: ToolCollection = {}

  for (const [key, rawTool] of Object.entries(tools)) {
    const tool = rawTool as ToolWithExecute
    if (!tool || typeof tool.execute !== "function") {
      wrapped[key] = rawTool
      continue
    }

    const originalExecute = tool.execute.bind(tool)
    const toolId = tool.id ?? key

    wrapped[key] = {
      ...tool,
      execute: async (input: unknown, context: ToolExecutionContext) => {
        const start = Date.now()
        const runtimePolicy = getToolRuntimePolicy(toolId)

        try {
          const execution = await executeWithPolicy({
            run: () => originalExecute(input, context),
            options: {
              timeoutMs: runtimePolicy.timeoutMs,
              retries: runtimePolicy.retries,
              concurrencyKey: runtimePolicy.concurrencyKey,
              concurrencySize: runtimePolicy.concurrencySize,
            },
          })

          if (!execution.success) {
            throw new Error(execution.message)
          }

          const result = execution.data
          const durationMs = execution.meta.durationMs

          const fileCount = extractFileCount(input, result)
          const totalFileSizeMb = extractTotalSizeMb(input, result)

          const projectCtx = getProjectContext(context)

          if (fileCount > 0 && projectCtx) {
            logFileOperation({
              userId: projectCtx.userId,
              projectId: extractProjectId(projectCtx.s3Prefix),
              agentName,
              operationType: toolId,
              fileCount,
              totalFileSizeMb,
              durationMs,
            })
          }

          return result
        } catch (error) {
          const durationMs = Date.now() - start
          const projectCtx = getProjectContext(context)

          const fileCount = extractFileCount(input, null)

          if (projectCtx) {
            logFileOperation({
              userId: projectCtx.userId,
              projectId: extractProjectId(projectCtx.s3Prefix),
              agentName,
              operationType: toolId,
              fileCount,
              totalFileSizeMb: 0,
              durationMs,
            })
          }

          throw error
        }
      },
    }
  }

  return wrapped as T
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null
  }

  return value as Record<string, unknown>
}

function extractFileCount(input: unknown, result: unknown): number {
  const inputRecord = asRecord(input)
  const resultRecord = asRecord(result)

  if (Array.isArray(inputRecord?.files)) return inputRecord.files.length
  if (typeof inputRecord?.files === "string") return 1
  if (typeof resultRecord?.processed === "number") return resultRecord.processed
  if (typeof resultRecord?.converted === "number") return resultRecord.converted
  if (Array.isArray(resultRecord?.results)) return resultRecord.results.length
  if (typeof inputRecord?.inputPath === "string") return 1
  return 0
}

function extractTotalSizeMb(input: unknown, result: unknown): number {
  const inputRecord = asRecord(input)
  const resultRecord = asRecord(result)
  let totalBytes = 0

  if (Array.isArray(resultRecord?.results)) {
    for (const item of resultRecord.results) {
      const record = asRecord(item)
      if (!record) continue

      if (typeof record.sizeOriginal === "number") totalBytes += record.sizeOriginal
      else if (typeof record.sizeWebp === "number") totalBytes += record.sizeWebp
      else if (typeof record.size === "number") totalBytes += record.size
    }
  }

  if (typeof resultRecord?.sizeOriginal === "number") totalBytes += resultRecord.sizeOriginal
  if (typeof inputRecord?.fileSize === "number") totalBytes += inputRecord.fileSize

  return totalBytes / (1024 * 1024)
}

function extractProjectId(s3Prefix: string): string | undefined {
  const parts = s3Prefix.split("/")
  if (parts.length >= 2) return parts[1]
  return undefined
}
