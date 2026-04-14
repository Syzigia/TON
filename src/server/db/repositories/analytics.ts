import { convexApi, runConvexQuery } from "../client"
import { parseDateMs, toIsoString } from "../shared"

function toUsageLog(row: any) {
  return {
    userId: row.userId,
    projectId: row.projectId,
    chatId: row.chatId,
    runId: row.runId,
    agentName: row.agentName,
    toolName: row.toolName,
    modelUsed: row.modelUsed,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    cachedTokens: row.cachedTokens,
    durationMs: row.durationMs,
    timestamp: toIsoString(row.timestampMs)!,
  }
}

function toFileOperationLog(row: any) {
  return {
    userId: row.userId,
    projectId: row.projectId,
    chatId: row.chatId,
    runId: row.runId,
    agentName: row.agentName,
    operationType: row.operationType,
    fileCount: row.fileCount,
    totalFileSizeMb: row.totalFileSizeMb,
    durationMs: row.durationMs,
    timestamp: toIsoString(row.timestampMs)!,
  }
}

function toSessionLog(row: any) {
  return {
    userId: row.userId,
    projectId: row.projectId,
    chatId: row.chatId,
    runId: row.runId,
    agentsUsed: row.agentsUsed,
    totalOperations: row.totalOperations,
    totalInputTokens: row.totalInputTokens,
    totalOutputTokens: row.totalOutputTokens,
    sessionDurationMinutes: row.sessionDurationMinutes,
    timestamp: toIsoString(row.timestampMs)!,
  }
}

function toErrorLog(row: any) {
  return {
    userId: row.userId,
    projectId: row.projectId,
    chatId: row.chatId,
    runId: row.runId,
    agentName: row.agentName,
    toolName: row.toolName,
    errorType: row.errorType,
    errorMessage: row.errorMessage,
    errorStack: row.errorStack,
    timestamp: toIsoString(row.timestampMs)!,
  }
}

function groupByKey<T>(
  rows: T[],
  buildKey: (row: T) => string,
  seed: () => Record<string, number | string | null>
) {
  const groups = new Map<string, Record<string, number | string | null>>()

  for (const row of rows) {
    const key = buildKey(row)
    if (!groups.has(key)) {
      groups.set(key, seed())
    }
  }

  return groups
}

export async function getUsageByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const rows = await runConvexQuery<any[]>(convexApi.db.logs.listUsageByUser, {
    userId,
    dateFromMs: parseDateMs(dateFrom),
    dateToMs: parseDateMs(dateTo),
    limit: 500,
  })

  return rows.map(toUsageLog)
}

export async function getUsageByAgent(
  agentName: string,
  dateFrom?: string,
  dateTo?: string
) {
  const rows = await runConvexQuery<any[]>(convexApi.db.logs.listUsageByAgent, {
    agentName,
    dateFromMs: parseDateMs(dateFrom),
    dateToMs: parseDateMs(dateTo),
    limit: 500,
  })

  return rows.map(toUsageLog)
}

export async function getUsageSummary(dateFrom?: string, dateTo?: string) {
  const rows = await runConvexQuery<any[]>(convexApi.db.logs.listUsageInRange, {
    dateFromMs: parseDateMs(dateFrom),
    dateToMs: parseDateMs(dateTo),
    limit: 2000,
  })

  const grouped = new Map<
    string,
    {
      agentName: string
      modelUsed: string
      totalCalls: number
      totalInputTokens: number
      totalOutputTokens: number
      totalCachedTokens: number
      totalDurationMs: number
    }
  >()

  for (const row of rows) {
    const key = `${row.agentName}::${row.modelUsed}`
    const current = grouped.get(key) ?? {
      agentName: row.agentName,
      modelUsed: row.modelUsed,
      totalCalls: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      totalDurationMs: 0,
    }

    current.totalCalls += 1
    current.totalInputTokens += row.inputTokens
    current.totalOutputTokens += row.outputTokens
    current.totalCachedTokens += row.cachedTokens
    current.totalDurationMs += row.durationMs
    grouped.set(key, current)
  }

  return [...grouped.values()]
}

export async function getFileOperationsByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listFileOperationsByUser,
    {
      userId,
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: 500,
    }
  )

  return rows.map(toFileOperationLog)
}

export async function getFileOperationsSummary(
  dateFrom?: string,
  dateTo?: string
) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listFileOperationsInRange,
    {
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: 2000,
    }
  )

  const grouped = new Map<
    string,
    {
      operationType: string
      agentName: string
      totalOps: number
      totalFiles: number
      totalDurationMs: number
    }
  >()

  for (const row of rows) {
    const key = `${row.operationType}::${row.agentName}`
    const current = grouped.get(key) ?? {
      operationType: row.operationType,
      agentName: row.agentName,
      totalOps: 0,
      totalFiles: 0,
      totalDurationMs: 0,
    }

    current.totalOps += 1
    current.totalFiles += row.fileCount
    current.totalDurationMs += row.durationMs
    grouped.set(key, current)
  }

  return [...grouped.values()]
}

export async function getSessionsByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listSessionsByUser,
    {
      userId,
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: 200,
    }
  )

  return rows.map(toSessionLog)
}

export async function getSessionSummary(dateFrom?: string, dateTo?: string) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listSessionsInRange,
    {
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: 2000,
    }
  )

  const grouped = new Map<
    string,
    {
      userId: string
      totalSessions: number
      totalOperations: number
      totalInputTokens: number
      totalOutputTokens: number
    }
  >()

  for (const row of rows) {
    const current = grouped.get(row.userId) ?? {
      userId: row.userId,
      totalSessions: 0,
      totalOperations: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
    }

    current.totalSessions += 1
    current.totalOperations += row.totalOperations
    current.totalInputTokens += row.totalInputTokens
    current.totalOutputTokens += row.totalOutputTokens
    grouped.set(row.userId, current)
  }

  return [...grouped.values()]
}

export async function getErrors(
  dateFrom?: string,
  dateTo?: string,
  limitCount: number = 100
) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listErrorsInRange,
    {
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: limitCount,
    }
  )

  return rows.map(toErrorLog)
}

export async function getErrorSummary(dateFrom?: string, dateTo?: string) {
  const rows = await runConvexQuery<any[]>(
    convexApi.db.logs.listErrorsInRange,
    {
      dateFromMs: parseDateMs(dateFrom),
      dateToMs: parseDateMs(dateTo),
      limit: 2000,
    }
  )

  const grouped = new Map<
    string,
    {
      errorType: string
      agentName: string | null
      totalErrors: number
    }
  >()

  for (const row of rows) {
    const key = `${row.errorType}::${row.agentName ?? ""}`
    const current = grouped.get(key) ?? {
      errorType: row.errorType,
      agentName: row.agentName,
      totalErrors: 0,
    }

    current.totalErrors += 1
    grouped.set(key, current)
  }

  return [...grouped.values()]
}
