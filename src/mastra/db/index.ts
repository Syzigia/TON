import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { and, desc, eq, gt, inArray, lt, sql } from "drizzle-orm"
import { chatToolApprovals, chats, projects, workspaceEvents } from "./schema"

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
