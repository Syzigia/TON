import { convexApi, runConvexMutation } from "../client"

export async function insertUsageLog(params: {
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
}) {
  return runConvexMutation<null>(convexApi.db.logs.logApiUsage, {
    userId: params.userId,
    projectId: params.projectId ?? null,
    chatId: params.chatId ?? null,
    runId: params.runId ?? null,
    agentName: params.agentName,
    toolName: params.toolName ?? null,
    modelUsed: params.modelUsed,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    cachedTokens: params.cachedTokens ?? 0,
    durationMs: params.durationMs,
  })
}

export async function insertFileOperationLog(params: {
  userId: string
  projectId?: string
  chatId?: string
  runId?: string
  agentName: string
  operationType: string
  fileCount: number
  totalFileSizeMb: number
  durationMs: number
}) {
  return runConvexMutation<null>(convexApi.db.logs.logFileOperation, {
    userId: params.userId,
    projectId: params.projectId ?? null,
    chatId: params.chatId ?? null,
    runId: params.runId ?? null,
    agentName: params.agentName,
    operationType: params.operationType,
    fileCount: params.fileCount,
    totalFileSizeMb: params.totalFileSizeMb,
    durationMs: params.durationMs,
  })
}

export async function insertSessionLog(params: {
  userId: string
  projectId?: string
  chatId: string
  runId: string
  agentsUsed: string[]
  totalOperations: number
  totalInputTokens: number
  totalOutputTokens: number
  sessionDurationMinutes: number
}) {
  return runConvexMutation<null>(convexApi.db.logs.logSession, {
    userId: params.userId,
    projectId: params.projectId ?? null,
    chatId: params.chatId,
    runId: params.runId,
    agentsUsed: params.agentsUsed,
    totalOperations: params.totalOperations,
    totalInputTokens: params.totalInputTokens,
    totalOutputTokens: params.totalOutputTokens,
    sessionDurationMinutes: params.sessionDurationMinutes,
  })
}

export async function insertErrorLog(params: {
  userId?: string
  projectId?: string
  chatId?: string
  runId?: string
  agentName?: string
  toolName?: string
  errorType: string
  errorMessage: string
  errorStack?: string
}) {
  return runConvexMutation<null>(convexApi.db.logs.logError, {
    userId: params.userId ?? null,
    projectId: params.projectId ?? null,
    chatId: params.chatId ?? null,
    runId: params.runId ?? null,
    agentName: params.agentName ?? null,
    toolName: params.toolName ?? null,
    errorType: params.errorType,
    errorMessage: params.errorMessage,
    errorStack: params.errorStack ?? null,
  })
}
