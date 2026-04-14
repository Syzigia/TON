import {
  insertErrorLog,
  insertFileOperationLog,
  insertSessionLog,
  insertUsageLog,
} from "@/src/server/db"

type UsageLogInput = {
  userId: string
  projectId?: string
  chatId?: string
  runId?: string
  agentName: string
  toolName?: string
  modelUsed: string
  inputTokens: number
  outputTokens: number
  cachedTokens?: number
  durationMs: number
}

type FileOperationLogInput = {
  userId: string
  projectId?: string
  chatId?: string
  runId?: string
  agentName: string
  operationType: string
  fileCount: number
  totalFileSizeMb: number
  durationMs: number
}

type SessionLogInput = {
  userId: string
  projectId?: string
  chatId: string
  runId: string
  agentsUsed: string[]
  totalOperations: number
  totalInputTokens: number
  totalOutputTokens: number
  sessionDurationMs: number
}

type ErrorLogInput = {
  userId?: string
  projectId?: string
  chatId?: string
  runId?: string
  agentName?: string
  toolName?: string
  errorType: string
  errorMessage: string
  errorStack?: string
}

export function logApiUsage(data: UsageLogInput): void {
  void insertUsageLog(data).catch((err) => {
    console.error("[usage-logger] Failed to log API usage:", err)
  })
}

export function logFileOperation(data: FileOperationLogInput): void {
  void insertFileOperationLog(data).catch((err) => {
    console.error("[usage-logger] Failed to log file operation:", err)
  })
}

export function logSession(data: SessionLogInput): void {
  void insertSessionLog({
    userId: data.userId,
    projectId: data.projectId,
    chatId: data.chatId,
    runId: data.runId,
    agentsUsed: data.agentsUsed,
    totalOperations: data.totalOperations,
    totalInputTokens: data.totalInputTokens,
    totalOutputTokens: data.totalOutputTokens,
    sessionDurationMinutes:
      Math.round((data.sessionDurationMs / 60000) * 100) / 100,
  }).catch((err) => {
    console.error("[usage-logger] Failed to log session:", err)
  })
}

export function logError(data: ErrorLogInput): void {
  void insertErrorLog(data).catch((err) => {
    console.error("[usage-logger] Failed to log error:", err)
  })
}
