import { and, desc, eq } from "drizzle-orm"
import { db } from "../client"
import { bugReports, errorLogs, usageLogs } from "../schema"

export async function createBugReport(params: {
  userId: string
  projectId: string
  chatId?: string
  description: string
  category: string
  severity: string
  context?: Record<string, unknown>
  browserInfo?: Record<string, unknown>
}) {
  const [report] = await db
    .insert(bugReports)
    .values({
      id: crypto.randomUUID(),
      userId: params.userId,
      projectId: params.projectId,
      chatId: params.chatId ?? null,
      description: params.description,
      category: params.category,
      severity: params.severity,
      context: params.context ? JSON.stringify(params.context) : null,
      browserInfo: params.browserInfo
        ? JSON.stringify(params.browserInfo)
        : null,
    })
    .returning()

  return report
}

export async function getBugReportsByUser(userId: string) {
  return db
    .select()
    .from(bugReports)
    .where(eq(bugReports.userId, userId))
    .orderBy(desc(bugReports.createdAt))
    .limit(100)
}

export async function getBugReportsByProject(projectId: string) {
  return db
    .select()
    .from(bugReports)
    .where(eq(bugReports.projectId, projectId))
    .orderBy(desc(bugReports.createdAt))
    .limit(100)
}

export async function getRecentBugReports(limitCount: number = 50) {
  return db
    .select()
    .from(bugReports)
    .orderBy(desc(bugReports.createdAt))
    .limit(limitCount)
}

export async function getBugReportContext(params: {
  projectId: string
  chatId?: string
  limit?: number
}) {
  const limit = params.limit ?? 20

  const recentUsage = params.chatId
    ? await db
        .select({
          agentName: usageLogs.agentName,
          toolName: usageLogs.toolName,
          modelUsed: usageLogs.modelUsed,
          durationMs: usageLogs.durationMs,
          timestamp: usageLogs.timestamp,
        })
        .from(usageLogs)
        .where(
          and(
            eq(usageLogs.projectId, params.projectId),
            eq(usageLogs.chatId, params.chatId)
          )
        )
        .orderBy(desc(usageLogs.timestamp))
        .limit(limit)
    : []

  const recentErrors = await db
    .select({
      errorType: errorLogs.errorType,
      errorMessage: errorLogs.errorMessage,
      agentName: errorLogs.agentName,
      toolName: errorLogs.toolName,
      timestamp: errorLogs.timestamp,
    })
    .from(errorLogs)
    .where(eq(errorLogs.projectId, params.projectId))
    .orderBy(desc(errorLogs.timestamp))
    .limit(5)

  return { recentUsage, recentErrors }
}
