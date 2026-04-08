import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { and, desc, eq, gt, inArray, lt, sql, sum, count } from "drizzle-orm"
import {
  chatExecutionState,
  chatToolApprovals,
  chats,
  projects,
  workspaceEvents,
  usageLogs,
  fileOperationLogs,
  sessionLogs,
  errorLogs,
  bugReports,
} from "./schema"

const databaseUrl = process.env.DATABASE_URL
const databaseToken = process.env.DATABASE_TOKEN

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is required")
}

const client = createClient({
  url: databaseUrl,
  authToken: databaseToken,
})

export const db = drizzle(client)

// --- Projects ---

export async function createProject(params: {
  id: string
  userId: string
  name: string
}) {
  const s3Prefix = `users/${params.userId}/${params.id}`
  const [project] = await db
    .insert(projects)
    .values({
      id: params.id,
      userId: params.userId,
      name: params.name,
      s3Prefix,
    })
    .returning()
  return project
}

export async function getProjectsByUser(userId: string) {
  return db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt))
}

export async function getProject(projectId: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
  return project ?? null
}

export async function getProjectByS3Prefix(s3Prefix: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.s3Prefix, s3Prefix))
  return project ?? null
}

export async function deleteProject(projectId: string) {
  await db.delete(projects).where(eq(projects.id, projectId))
}

// --- Chats ---

export async function createChat(params: {
  id: string
  projectId: string
  title: string
  threadId: string
}) {
  const [chat] = await db
    .insert(chats)
    .values({
      id: params.id,
      projectId: params.projectId,
      title: params.title,
      threadId: params.threadId,
    })
    .returning()
  return chat
}

export async function getChatsByProject(projectId: string) {
  return db
    .select()
    .from(chats)
    .where(eq(chats.projectId, projectId))
    .orderBy(desc(chats.createdAt))
}

export async function getChat(chatId: string) {
  const [chat] = await db.select().from(chats).where(eq(chats.id, chatId))
  return chat ?? null
}

export async function updateChatTitle(chatId: string, title: string) {
  await db
    .update(chats)
    .set({ title, updatedAt: sql`datetime('now')` })
    .where(eq(chats.id, chatId))
}

export async function deleteChat(chatId: string) {
  await db.delete(chats).where(eq(chats.id, chatId))
}

// --- Chat Execution State ---

function safeParseArray(input: string | null): string[] {
  const parsed = safeParse<unknown>(input)
  if (!Array.isArray(parsed)) return []
  return parsed.filter((value): value is string => typeof value === "string")
}

export type PersistedChatExecutionState = Omit<
  typeof chatExecutionState.$inferSelect,
  | "originalInputPathsJson"
  | "activeBasePathsJson"
  | "lastFinalOutputPathsJson"
  | "lastToolIdsJson"
> & {
  originalInputPaths: string[]
  activeBasePaths: string[]
  lastFinalOutputPaths: string[]
  lastToolIds: string[]
}

function toPersistedChatExecutionState(
  row: typeof chatExecutionState.$inferSelect
): PersistedChatExecutionState {
  return {
    ...row,
    originalInputPaths: safeParseArray(row.originalInputPathsJson),
    activeBasePaths: safeParseArray(row.activeBasePathsJson),
    lastFinalOutputPaths: safeParseArray(row.lastFinalOutputPathsJson),
    lastToolIds: safeParseArray(row.lastToolIdsJson),
  }
}

export async function getChatExecutionState(chatId: string) {
  const [row] = await db
    .select()
    .from(chatExecutionState)
    .where(eq(chatExecutionState.chatId, chatId))

  return row ? toPersistedChatExecutionState(row) : null
}

export async function upsertChatExecutionState(params: {
  chatId: string
  projectId: string
  lineId: string
  originalInputPaths: string[]
  activeBasePaths: string[]
  lastFinalOutputPaths: string[]
  lastOperationKind?: string | null
  lastAgentId?: string | null
  lastToolIds?: string[]
  lastMode?: string | null
}) {
  const [row] = await db
    .insert(chatExecutionState)
    .values({
      chatId: params.chatId,
      projectId: params.projectId,
      lineId: params.lineId,
      originalInputPathsJson: safeSerialize(params.originalInputPaths),
      activeBasePathsJson: safeSerialize(params.activeBasePaths),
      lastFinalOutputPathsJson: safeSerialize(params.lastFinalOutputPaths),
      lastOperationKind: params.lastOperationKind ?? null,
      lastAgentId: params.lastAgentId ?? null,
      lastToolIdsJson: safeSerialize(params.lastToolIds ?? []),
      lastMode: params.lastMode ?? null,
    })
    .onConflictDoUpdate({
      target: chatExecutionState.chatId,
      set: {
        projectId: params.projectId,
        lineId: params.lineId,
        originalInputPathsJson: safeSerialize(params.originalInputPaths),
        activeBasePathsJson: safeSerialize(params.activeBasePaths),
        lastFinalOutputPathsJson: safeSerialize(params.lastFinalOutputPaths),
        lastOperationKind: params.lastOperationKind ?? null,
        lastAgentId: params.lastAgentId ?? null,
        lastToolIdsJson: safeSerialize(params.lastToolIds ?? []),
        lastMode: params.lastMode ?? null,
        updatedAt: sql`datetime('now')`,
      },
    })
    .returning()

  return toPersistedChatExecutionState(row)
}

// --- Chat Tool Approvals ---

export type ChatToolApprovalStatus =
  | "pending"
  | "approved"
  | "declined"
  | "expired"
  | "aborted"

export type DecisionStatus = "approved" | "declined"

export type ToolRiskLevel = "low" | "moderate" | "high" | "critical"

export type ToolPolicyAction = "allow" | "ask" | "deny"

function safeSerialize(input: unknown): string {
  try {
    return JSON.stringify(input)
  } catch {
    return "{}"
  }
}

function safeParse<T>(input: string | null): T | null {
  if (!input) return null
  try {
    return JSON.parse(input) as T
  } catch {
    return null
  }
}

export type PersistedApproval = Omit<
  typeof chatToolApprovals.$inferSelect,
  "suspendPayload"
> & {
  suspendPayload: Record<string, unknown> | null
}

function toPersistedApproval(
  row: typeof chatToolApprovals.$inferSelect
): PersistedApproval {
  return {
    ...row,
    suspendPayload: safeParse<Record<string, unknown>>(row.suspendPayload),
  }
}

export async function createChatToolApproval(params: {
  chatId: string
  projectId: string
  userId: string
  runId: string
  toolCallId: string
  toolName: string
  agentId: string
  riskLevel: ToolRiskLevel
  policyAction: ToolPolicyAction
  suspendPayload?: Record<string, unknown>
  requireApproval: boolean
  ttlMinutes?: number
}) {
  const ttlMinutes = params.ttlMinutes ?? 30
  const [approval] = await db
    .insert(chatToolApprovals)
    .values({
      id: crypto.randomUUID(),
      chatId: params.chatId,
      projectId: params.projectId,
      userId: params.userId,
      runId: params.runId,
      toolCallId: params.toolCallId,
      toolName: params.toolName,
      agentId: params.agentId,
      riskLevel: params.riskLevel,
      policyAction: params.policyAction,
      suspendPayload: params.suspendPayload
        ? safeSerialize(params.suspendPayload)
        : null,
      requireApproval: params.requireApproval,
      status: "pending",
      expiresAt: sql`datetime('now', '+' || ${ttlMinutes} || ' minutes')`,
    })
    .onConflictDoUpdate({
      target: [chatToolApprovals.runId, chatToolApprovals.toolCallId],
      set: {
        chatId: params.chatId,
        projectId: params.projectId,
        userId: params.userId,
        toolName: params.toolName,
        agentId: params.agentId,
        riskLevel: params.riskLevel,
        policyAction: params.policyAction,
        suspendPayload: params.suspendPayload
          ? safeSerialize(params.suspendPayload)
          : null,
        requireApproval: params.requireApproval,
        status: "pending",
        expiresAt: sql`datetime('now', '+' || ${ttlMinutes} || ' minutes')`,
        resolvedAt: null,
        updatedAt: sql`datetime('now')`,
      },
    })
    .returning()

  return toPersistedApproval(approval)
}

export async function expirePendingApprovalsForChat(chatId: string) {
  await db
    .update(chatToolApprovals)
    .set({
      status: "expired",
      resolvedAt: sql`datetime('now')`,
      updatedAt: sql`datetime('now')`,
    })
    .where(
      and(
        eq(chatToolApprovals.chatId, chatId),
        eq(chatToolApprovals.status, "pending")
      )
    )
}

export async function getLatestPendingApprovalForChat(params: {
  chatId: string
  userId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.chatId, params.chatId),
        eq(chatToolApprovals.userId, params.userId),
        eq(chatToolApprovals.status, "pending")
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestChatToolApprovalForChat(params: {
  chatId: string
  userId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.chatId, params.chatId),
        eq(chatToolApprovals.userId, params.userId)
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function getChatToolApprovalByRunAndTool(params: {
  runId: string
  toolCallId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.runId, params.runId),
        eq(chatToolApprovals.toolCallId, params.toolCallId)
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestChatToolApprovalByRun(params: {
  runId: string
  userId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.runId, params.runId),
        eq(chatToolApprovals.userId, params.userId)
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestPendingChatToolApprovalByRun(params: {
  runId: string
  userId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.runId, params.runId),
        eq(chatToolApprovals.userId, params.userId),
        eq(chatToolApprovals.status, "pending")
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function getChatToolApprovalByRunAndToolForUser(params: {
  runId: string
  toolCallId: string
  userId: string
}) {
  const [approval] = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.runId, params.runId),
        eq(chatToolApprovals.toolCallId, params.toolCallId),
        eq(chatToolApprovals.userId, params.userId)
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(1)

  return approval ? toPersistedApproval(approval) : null
}

export async function listPendingApprovalsForChat(params: {
  chatId: string
  userId: string
}) {
  const approvals = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.chatId, params.chatId),
        eq(chatToolApprovals.userId, params.userId),
        eq(chatToolApprovals.status, "pending")
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))

  return approvals.map(toPersistedApproval)
}

export async function listRecentApprovalsForChat(params: {
  chatId: string
  userId: string
  limit?: number
}) {
  const limit = Math.max(1, Math.min(params.limit ?? 20, 100))
  const approvals = await db
    .select()
    .from(chatToolApprovals)
    .where(
      and(
        eq(chatToolApprovals.chatId, params.chatId),
        eq(chatToolApprovals.userId, params.userId)
      )
    )
    .orderBy(desc(chatToolApprovals.createdAt))
    .limit(limit)

  return approvals.map(toPersistedApproval)
}

export async function markExpiredApprovals() {
  const rows = await db
    .update(chatToolApprovals)
    .set({
      status: "expired",
      resolvedAt: sql`datetime('now')`,
      updatedAt: sql`datetime('now')`,
    })
    .where(
      and(
        eq(chatToolApprovals.status, "pending"),
        lt(chatToolApprovals.expiresAt, sql`datetime('now')`)
      )
    )
    .returning({ id: chatToolApprovals.id })

  return rows.length
}

export async function resolveChatToolApproval(params: {
  id: string
  fromStatus?: ChatToolApprovalStatus[]
  toStatus: ChatToolApprovalStatus
}) {
  const fromStatus = params.fromStatus ?? ["pending"]
  const [updated] = await db
    .update(chatToolApprovals)
    .set({
      status: params.toStatus,
      resolvedAt: sql`datetime('now')`,
      updatedAt: sql`datetime('now')`,
    })
    .where(
      and(
        eq(chatToolApprovals.id, params.id),
        inArray(chatToolApprovals.status, fromStatus)
      )
    )
    .returning()

  return updated ? toPersistedApproval(updated) : null
}

export async function abortPendingApprovalsForChat(chatId: string) {
  const rows = await db
    .update(chatToolApprovals)
    .set({
      status: "aborted",
      resolvedAt: sql`datetime('now')`,
      updatedAt: sql`datetime('now')`,
    })
    .where(
      and(
        eq(chatToolApprovals.chatId, chatId),
        eq(chatToolApprovals.status, "pending")
      )
    )
    .returning({ id: chatToolApprovals.id })

  return rows.length
}

// --- Workspace Events ---

export type WorkspaceEventType =
  | "files_added"
  | "files_moved"
  | "folder_created"
  | "files_updated"

function safeSerializeWorkspacePayload(input: unknown): string | null {
  if (input === undefined) return null
  try {
    return JSON.stringify(input)
  } catch {
    return "{}"
  }
}

export async function createWorkspaceEvent(params: {
  projectId: string
  eventType: WorkspaceEventType
  payload?: unknown
}) {
  const [row] = await db
    .insert(workspaceEvents)
    .values({
      projectId: params.projectId,
      eventType: params.eventType,
      payload: safeSerializeWorkspacePayload(params.payload),
    })
    .returning()

  if (!row) return null

  return {
    id: row.id,
    projectId: row.projectId,
    eventType: row.eventType,
    payload: row.payload,
    createdAt: row.createdAt,
  }
}

export async function getWorkspaceEventsSince(
  projectId: string,
  sinceId: number
) {
  return db
    .select({
      id: workspaceEvents.id,
      projectId: workspaceEvents.projectId,
      eventType: workspaceEvents.eventType,
      payload: workspaceEvents.payload,
      createdAt: workspaceEvents.createdAt,
    })
    .from(workspaceEvents)
    .where(
      and(
        eq(workspaceEvents.projectId, projectId),
        gt(workspaceEvents.id, sinceId)
      )
    )
    .orderBy(workspaceEvents.id)
    .limit(100)
}

export async function getLatestWorkspaceEventId(projectId: string) {
  const [row] = await db
    .select({ id: workspaceEvents.id })
    .from(workspaceEvents)
    .where(eq(workspaceEvents.projectId, projectId))
    .orderBy(desc(workspaceEvents.id))
    .limit(1)

  return row?.id ?? 0
}

// --- Usage Logs (P1) ---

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
  const conditions: (typeof usageLogs.timestamp)[] = []
  if (dateFrom) conditions.push(gt(usageLogs.timestamp, dateFrom) as any)
  if (dateTo) conditions.push(lt(usageLogs.timestamp, dateTo) as any)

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

// --- File Operation Logs (P1) ---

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
  const conditions: (typeof fileOperationLogs.timestamp)[] = []
  if (dateFrom)
    conditions.push(gt(fileOperationLogs.timestamp, dateFrom) as any)
  if (dateTo) conditions.push(lt(fileOperationLogs.timestamp, dateTo) as any)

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

// --- Session Logs (P2) ---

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
  const conditions: (typeof sessionLogs.timestamp)[] = []
  if (dateFrom) conditions.push(gt(sessionLogs.timestamp, dateFrom) as any)
  if (dateTo) conditions.push(lt(sessionLogs.timestamp, dateTo) as any)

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

// --- Error Logs (P3) ---

export async function getErrors(
  dateFrom?: string,
  dateTo?: string,
  limitCount: number = 100
) {
  const conditions: (typeof errorLogs.timestamp)[] = []
  if (dateFrom) conditions.push(gt(errorLogs.timestamp, dateFrom) as any)
  if (dateTo) conditions.push(lt(errorLogs.timestamp, dateTo) as any)

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select()
    .from(errorLogs)
    .where(whereClause)
    .orderBy(desc(errorLogs.timestamp))
    .limit(limitCount)
}

export async function getErrorSummary(dateFrom?: string, dateTo?: string) {
  const conditions: (typeof errorLogs.timestamp)[] = []
  if (dateFrom) conditions.push(gt(errorLogs.timestamp, dateFrom) as any)
  if (dateTo) conditions.push(lt(errorLogs.timestamp, dateTo) as any)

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

// --- Bug Reports ---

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
