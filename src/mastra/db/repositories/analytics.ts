import { and, count, desc, eq, gt, lt, sum } from "drizzle-orm"
import { db } from "../client"
import { errorLogs, fileOperationLogs, sessionLogs, usageLogs } from "../schema"
import { buildTimestampConditions } from "../shared"

export async function getUsageByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = [eq(usageLogs.userId, userId)]
  if (dateFrom) conditions.push(gt(usageLogs.timestamp, dateFrom))
  if (dateTo) conditions.push(lt(usageLogs.timestamp, dateTo))

  return db
    .select()
    .from(usageLogs)
    .where(and(...conditions))
    .orderBy(desc(usageLogs.timestamp))
    .limit(500)
}

export async function getUsageByAgent(
  agentName: string,
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = [eq(usageLogs.agentName, agentName)]
  if (dateFrom) conditions.push(gt(usageLogs.timestamp, dateFrom))
  if (dateTo) conditions.push(lt(usageLogs.timestamp, dateTo))

  return db
    .select()
    .from(usageLogs)
    .where(and(...conditions))
    .orderBy(desc(usageLogs.timestamp))
    .limit(500)
}

export async function getUsageSummary(dateFrom?: string, dateTo?: string) {
  const conditions = buildTimestampConditions(
    usageLogs.timestamp,
    dateFrom,
    dateTo
  )
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select({
      agentName: usageLogs.agentName,
      modelUsed: usageLogs.modelUsed,
      totalCalls: count(),
      totalInputTokens: sum(usageLogs.inputTokens),
      totalOutputTokens: sum(usageLogs.outputTokens),
      totalCachedTokens: sum(usageLogs.cachedTokens),
      totalDurationMs: sum(usageLogs.durationMs),
    })
    .from(usageLogs)
    .where(whereClause)
    .groupBy(usageLogs.agentName, usageLogs.modelUsed)
}

export async function getFileOperationsByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = [eq(fileOperationLogs.userId, userId)]
  if (dateFrom) conditions.push(gt(fileOperationLogs.timestamp, dateFrom))
  if (dateTo) conditions.push(lt(fileOperationLogs.timestamp, dateTo))

  return db
    .select()
    .from(fileOperationLogs)
    .where(and(...conditions))
    .orderBy(desc(fileOperationLogs.timestamp))
    .limit(500)
}

export async function getFileOperationsSummary(
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = buildTimestampConditions(
    fileOperationLogs.timestamp,
    dateFrom,
    dateTo
  )
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select({
      operationType: fileOperationLogs.operationType,
      agentName: fileOperationLogs.agentName,
      totalOps: count(),
      totalFiles: sum(fileOperationLogs.fileCount),
      totalDurationMs: sum(fileOperationLogs.durationMs),
    })
    .from(fileOperationLogs)
    .where(whereClause)
    .groupBy(fileOperationLogs.operationType, fileOperationLogs.agentName)
}

export async function getSessionsByUser(
  userId: string,
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = [eq(sessionLogs.userId, userId)]
  if (dateFrom) conditions.push(gt(sessionLogs.timestamp, dateFrom))
  if (dateTo) conditions.push(lt(sessionLogs.timestamp, dateTo))

  return db
    .select()
    .from(sessionLogs)
    .where(and(...conditions))
    .orderBy(desc(sessionLogs.timestamp))
    .limit(200)
}

export async function getSessionSummary(dateFrom?: string, dateTo?: string) {
  const conditions = buildTimestampConditions(
    sessionLogs.timestamp,
    dateFrom,
    dateTo
  )
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select({
      userId: sessionLogs.userId,
      totalSessions: count(),
      totalOperations: sum(sessionLogs.totalOperations),
      totalInputTokens: sum(sessionLogs.totalInputTokens),
      totalOutputTokens: sum(sessionLogs.totalOutputTokens),
    })
    .from(sessionLogs)
    .where(whereClause)
    .groupBy(sessionLogs.userId)
}

export async function getErrors(
  dateFrom?: string,
  dateTo?: string,
  limitCount: number = 100
) {
  const conditions = buildTimestampConditions(
    errorLogs.timestamp,
    dateFrom,
    dateTo
  )
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select()
    .from(errorLogs)
    .where(whereClause)
    .orderBy(desc(errorLogs.timestamp))
    .limit(limitCount)
}

export async function getErrorSummary(dateFrom?: string, dateTo?: string) {
  const conditions = buildTimestampConditions(
    errorLogs.timestamp,
    dateFrom,
    dateTo
  )
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select({
      errorType: errorLogs.errorType,
      agentName: errorLogs.agentName,
      totalErrors: count(),
    })
    .from(errorLogs)
    .where(whereClause)
    .groupBy(errorLogs.errorType, errorLogs.agentName)
}
