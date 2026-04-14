import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { safeParse, safeSerialize, toIsoString } from "../shared"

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
  {
    id: string
    chatId: string
    projectId: string
    userId: string
    runId: string
    toolCallId: string
    toolName: string
    agentId: string
    status: ChatToolApprovalStatus
    riskLevel: ToolRiskLevel
    policyAction: ToolPolicyAction
    requireApproval: boolean
    expiresAt: string
    resolvedAt: string | null
    createdAt: string
    updatedAt: string
  },
  "suspendPayload"
> & {
  suspendPayload: Record<string, unknown> | null
}

function toPersistedApproval(row: any): PersistedApproval {
  return {
    id: row.id,
    chatId: row.chatId,
    projectId: row.projectId,
    userId: row.userId,
    runId: row.runId,
    toolCallId: row.toolCallId,
    toolName: row.toolName,
    agentId: row.agentId,
    status: row.status,
    riskLevel: row.riskLevel,
    policyAction: row.policyAction,
    requireApproval: row.requireApproval,
    expiresAt: toIsoString(row.expiresAtMs)!,
    resolvedAt: toIsoString(row.resolvedAtMs),
    createdAt: toIsoString(row._creationTime)!,
    updatedAt: toIsoString(row.updatedAtMs)!,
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
  const approval = await runConvexMutation<any>(
    convexApi.db.approvals.createChatToolApproval,
    {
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
      ttlMinutes: params.ttlMinutes ?? 30,
    }
  )

  return toPersistedApproval(approval)
}

export async function expirePendingApprovalsForChat(chatId: string) {
  await runConvexMutation<number>(
    convexApi.db.approvals.expirePendingApprovalsForChat,
    {
      chatId,
    }
  )
}

export async function getLatestPendingApprovalForChat(params: {
  chatId: string
  userId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getLatestPendingApprovalForChat,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestChatToolApprovalForChat(params: {
  chatId: string
  userId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getLatestChatToolApprovalForChat,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function getChatToolApprovalByRunAndTool(params: {
  runId: string
  toolCallId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getChatToolApprovalByRunAndTool,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestChatToolApprovalByRun(params: {
  runId: string
  userId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getLatestChatToolApprovalByRun,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function getLatestPendingChatToolApprovalByRun(params: {
  runId: string
  userId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getLatestPendingChatToolApprovalByRun,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function getChatToolApprovalByRunAndToolForUser(params: {
  runId: string
  toolCallId: string
  userId: string
}) {
  const approval = await runConvexQuery<any | null>(
    convexApi.db.approvals.getChatToolApprovalByRunAndToolForUser,
    params
  )

  return approval ? toPersistedApproval(approval) : null
}

export async function listPendingApprovalsForChat(params: {
  chatId: string
  userId: string
}) {
  const approvals = await runConvexQuery<any[]>(
    convexApi.db.approvals.listPendingApprovalsForChat,
    params
  )

  return approvals.map(toPersistedApproval)
}

export async function listRecentApprovalsForChat(params: {
  chatId: string
  userId: string
  limit?: number
}) {
  const approvals = await runConvexQuery<any[]>(
    convexApi.db.approvals.listRecentApprovalsForChat,
    {
      ...params,
      limit: Math.max(1, Math.min(params.limit ?? 20, 100)),
    }
  )

  return approvals.map(toPersistedApproval)
}

export async function markExpiredApprovals() {
  return runConvexMutation<number>(
    convexApi.db.approvals.markExpiredApprovals,
    {}
  )
}

export async function resolveChatToolApproval(params: {
  id: string
  fromStatus?: ChatToolApprovalStatus[]
  toStatus: ChatToolApprovalStatus
}) {
  const updated = await runConvexMutation<any | null>(
    convexApi.db.approvals.resolveChatToolApproval,
    {
      id: params.id,
      fromStatuses: params.fromStatus ?? ["pending"],
      toStatus: params.toStatus,
    }
  )

  return updated ? toPersistedApproval(updated) : null
}

export async function abortPendingApprovalsForChat(chatId: string) {
  return runConvexMutation<number>(
    convexApi.db.approvals.abortPendingApprovalsForChat,
    {
      chatId,
    }
  )
}
