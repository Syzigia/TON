import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { toIsoString } from "../shared"

function toBugReport(row: any) {
  return {
    id: row.id,
    userId: row.userId,
    projectId: row.projectId,
    chatId: row.chatId,
    description: row.description,
    category: row.category,
    severity: row.severity,
    context: row.context,
    browserInfo: row.browserInfo,
    status: row.status,
    createdAt: toIsoString(row._creationTime)!,
    updatedAt: toIsoString(row.updatedAtMs)!,
  }
}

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
  const report = await runConvexMutation<any>(
    convexApi.db.bugReports.createBugReport,
    {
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
    }
  )

  if (!report) {
    throw new Error("Failed to create bug report")
  }

  return toBugReport(report)
}

export async function getBugReportsByUser(userId: string) {
  const reports = await runConvexQuery<any[]>(
    convexApi.db.bugReports.getBugReportsByUser,
    {
      userId,
      limit: 100,
    }
  )

  return reports.map(toBugReport)
}

export async function getBugReportsByProject(projectId: string) {
  const reports = await runConvexQuery<any[]>(
    convexApi.db.bugReports.getBugReportsByProject,
    {
      projectId,
      limit: 100,
    }
  )

  return reports.map(toBugReport)
}

export async function getRecentBugReports(limitCount: number = 50) {
  const reports = await runConvexQuery<any[]>(
    convexApi.db.bugReports.getRecentBugReports,
    {
      limit: limitCount,
    }
  )

  return reports.map(toBugReport)
}

export async function getBugReportContext(params: {
  projectId: string
  chatId?: string
  limit?: number
}) {
  const recentUsage = params.chatId
    ? (
        await runConvexQuery<any[]>(
          convexApi.db.logs.listUsageByProjectAndChat,
          {
            projectId: params.projectId,
            chatId: params.chatId,
            limit: params.limit ?? 20,
          }
        )
      ).map((row) => ({
        agentName: row.agentName,
        toolName: row.toolName,
        modelUsed: row.modelUsed,
        durationMs: row.durationMs,
        timestamp: toIsoString(row.timestampMs)!,
      }))
    : []

  const recentErrors = (
    await runConvexQuery<any[]>(convexApi.db.logs.listErrorsByProject, {
      projectId: params.projectId,
      limit: 5,
    })
  ).map((row) => ({
    errorType: row.errorType,
    errorMessage: row.errorMessage,
    agentName: row.agentName,
    toolName: row.toolName,
    timestamp: toIsoString(row.timestampMs)!,
  }))

  return { recentUsage, recentErrors }
}
