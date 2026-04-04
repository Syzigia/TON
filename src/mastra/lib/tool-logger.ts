import type { ToolExecutionContext } from "@mastra/core/tools"
import { getProjectContext } from "../workspace/context"
import { logFileOperation } from "./usage-logger"

type AnyTool = {
  id?: string
  execute?: (...args: any[]) => Promise<any>
  [key: string]: unknown
}

type ToolsMap = Record<string, AnyTool>

export function wrapToolsWithLogging(
  tools: Record<string, any>,
  agentName: string
): Record<string, any> {
  const wrapped: Record<string, any> = {}

  for (const [key, tool] of Object.entries(tools)) {
    if (!tool || typeof tool.execute !== "function") {
      wrapped[key] = tool
      continue
    }

    const originalExecute = tool.execute.bind(tool)
    const toolId = tool.id ?? key

    wrapped[key] = {
      ...tool,
      execute: async (input: any, context: ToolExecutionContext) => {
        const start = Date.now()

        try {
          const result = await originalExecute(input, context)
          const durationMs = Date.now() - start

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
        } catch (err) {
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

          throw err
        }
      },
    }
  }

  return wrapped
}

function extractFileCount(input: any, result: any): number {
  if (Array.isArray(input?.files)) return input.files.length
  if (typeof input?.files === "string") return 1
  if (typeof result?.processed === "number") return result.processed
  if (typeof result?.converted === "number") return result.converted
  if (Array.isArray(result?.results)) return result.results.length
  if (typeof input?.inputPath === "string") return 1
  return 0
}

function extractTotalSizeMb(input: any, result: any): number {
  let totalBytes = 0

  if (Array.isArray(result?.results)) {
    for (const r of result.results) {
      if (typeof r.sizeOriginal === "number") totalBytes += r.sizeOriginal
      else if (typeof r.sizeWebp === "number") totalBytes += r.sizeWebp
      else if (typeof r.size === "number") totalBytes += r.size
    }
  }

  if (typeof result?.sizeOriginal === "number") totalBytes += result.sizeOriginal
  if (typeof input?.fileSize === "number") totalBytes += input.fileSize

  return totalBytes / (1024 * 1024)
}

function extractProjectId(s3Prefix: string): string | undefined {
  const parts = s3Prefix.split("/")
  if (parts.length >= 2) return parts[1]
  return undefined
}
