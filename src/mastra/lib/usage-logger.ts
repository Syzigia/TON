import { db } from "../db"
import { usageLogs, fileOperationLogs, sessionLogs, errorLogs } from "../db/schema"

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
  void db.insert(usageLogs).values({
    userId: data.userId,
    projectId: data.projectId ?? null,
    chatId: data.chatId ?? null,
    runId: data.runId ?? null,
    agentName: data.agentName,
    toolName: data.toolName ?? null,
    modelUsed: data.modelUsed,
    inputTokens: data.inputTokens,
    outputTokens: data.outputTokens,
    cachedTokens: data.cachedTokens ?? 0,
    durationMs: data.durationMs,
  }).catch((err) => {
    console.error("[usage-logger] Failed to log API usage:", err)
  })
}

export function logFileOperation(data: FileOperationLogInput): void {
  void db.insert(fileOperationLogs).values({
    userId: data.userId,
    projectId: data.projectId ?? null,
    chatId: data.chatId ?? null,
    runId: data.runId ?? null,
    agentName: data.agentName,
    operationType: data.operationType,
    fileCount: data.fileCount,
    totalFileSizeMb: String(data.totalFileSizeMb),
    durationMs: data.durationMs,
  }).catch((err) => {
    console.error("[usage-logger] Failed to log file operation:", err)
  })
}

export function logSession(data: SessionLogInput): void {
  void db.insert(sessionLogs).values({
    userId: data.userId,
    projectId: data.projectId ?? null,
    chatId: data.chatId,
    runId: data.runId,
    agentsUsed: JSON.stringify(data.agentsUsed),
    totalOperations: data.totalOperations,
    totalInputTokens: data.totalInputTokens,
    totalOutputTokens: data.totalOutputTokens,
    sessionDurationMinutes: String(
      Math.round((data.sessionDurationMs / 60000) * 100) / 100
    ),
  }).catch((err) => {
    console.error("[usage-logger] Failed to log session:", err)
  })
}

export function logError(data: ErrorLogInput): void {
  void db.insert(errorLogs).values({
    userId: data.userId ?? null,
    projectId: data.projectId ?? null,
    chatId: data.chatId ?? null,
    runId: data.runId ?? null,
    agentName: data.agentName ?? null,
    toolName: data.toolName ?? null,
    errorType: data.errorType,
    errorMessage: data.errorMessage,
    errorStack: data.errorStack ?? null,
  }).catch((err) => {
    console.error("[usage-logger] Failed to log error:", err)
  })
}
