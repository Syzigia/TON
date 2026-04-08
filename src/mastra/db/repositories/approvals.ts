import { and, desc, eq, inArray, lt, sql } from "drizzle-orm"
import { db } from "../client"
import { chatToolApprovals } from "../schema"
import { safeParse, safeSerialize } from "../shared"

export type ChatToolApprovalStatus =
  | "pending"
  | "approved"
  | "declined"
  | "expired"
  | "aborted"

export type DecisionStatus = "approved" | "declined"

export type ToolRiskLevel = "low" | "moderate" | "high" | "critical"

export type ToolPolicyAction = "allow" | "ask" | "deny"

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
