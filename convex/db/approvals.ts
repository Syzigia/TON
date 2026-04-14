import { v } from "convex/values"
import { internalMutation, internalQuery } from "../_generated/server"

function clampLimit(input: number | undefined, fallback: number, max: number) {
  return Math.max(1, Math.min(input ?? fallback, max))
}

export const createChatToolApproval = internalMutation({
  args: {
    chatId: v.string(),
    projectId: v.string(),
    userId: v.string(),
    runId: v.string(),
    toolCallId: v.string(),
    toolName: v.string(),
    agentId: v.string(),
    riskLevel: v.string(),
    policyAction: v.string(),
    suspendPayload: v.union(v.string(), v.null()),
    requireApproval: v.boolean(),
    ttlMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const ttlMinutes = Math.max(1, Math.min(args.ttlMinutes ?? 30, 24 * 60))
    const now = Date.now()
    const expiresAtMs = now + ttlMinutes * 60_000

    const existing = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_runId_and_toolCallId", (q) =>
        q.eq("runId", args.runId).eq("toolCallId", args.toolCallId)
      )
      .unique()

    if (existing) {
      await ctx.db.patch(existing._id, {
        chatId: args.chatId,
        projectId: args.projectId,
        userId: args.userId,
        toolName: args.toolName,
        agentId: args.agentId,
        riskLevel: args.riskLevel,
        policyAction: args.policyAction,
        suspendPayload: args.suspendPayload,
        requireApproval: args.requireApproval,
        status: "pending",
        expiresAtMs,
        resolvedAtMs: null,
        updatedAtMs: now,
      })

      return await ctx.db.get(existing._id)
    }

    const docId = await ctx.db.insert("chatToolApprovals", {
      id: crypto.randomUUID(),
      chatId: args.chatId,
      projectId: args.projectId,
      userId: args.userId,
      runId: args.runId,
      toolCallId: args.toolCallId,
      toolName: args.toolName,
      agentId: args.agentId,
      status: "pending",
      riskLevel: args.riskLevel,
      policyAction: args.policyAction,
      suspendPayload: args.suspendPayload,
      requireApproval: args.requireApproval,
      expiresAtMs,
      resolvedAtMs: null,
      updatedAtMs: now,
    })

    return await ctx.db.get(docId)
  },
})

export const expirePendingApprovalsForChat = internalMutation({
  args: { chatId: v.string() },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_status", (q) =>
        q.eq("chatId", args.chatId).eq("status", "pending")
      )
      .take(128)

    const now = Date.now()
    for (const approval of approvals) {
      await ctx.db.patch(approval._id, {
        status: "expired",
        resolvedAtMs: now,
        updatedAtMs: now,
      })
    }

    return approvals.length
  },
})

export const getLatestPendingApprovalForChat = internalQuery({
  args: {
    chatId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_userId_and_status", (q) =>
        q
          .eq("chatId", args.chatId)
          .eq("userId", args.userId)
          .eq("status", "pending")
      )
      .order("desc")
      .take(1)

    return approvals[0] ?? null
  },
})

export const getLatestChatToolApprovalForChat = internalQuery({
  args: {
    chatId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_userId", (q) =>
        q.eq("chatId", args.chatId).eq("userId", args.userId)
      )
      .order("desc")
      .take(1)

    return approvals[0] ?? null
  },
})

export const getChatToolApprovalByRunAndTool = internalQuery({
  args: {
    runId: v.string(),
    toolCallId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_runId_and_toolCallId", (q) =>
        q.eq("runId", args.runId).eq("toolCallId", args.toolCallId)
      )
      .unique()
  },
})

export const getLatestChatToolApprovalByRun = internalQuery({
  args: {
    runId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_runId_and_userId", (q) =>
        q.eq("runId", args.runId).eq("userId", args.userId)
      )
      .order("desc")
      .take(1)

    return approvals[0] ?? null
  },
})

export const getLatestPendingChatToolApprovalByRun = internalQuery({
  args: {
    runId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_runId_and_userId_and_status", (q) =>
        q
          .eq("runId", args.runId)
          .eq("userId", args.userId)
          .eq("status", "pending")
      )
      .order("desc")
      .take(1)

    return approvals[0] ?? null
  },
})

export const getChatToolApprovalByRunAndToolForUser = internalQuery({
  args: {
    runId: v.string(),
    toolCallId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const approval = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_runId_and_toolCallId", (q) =>
        q.eq("runId", args.runId).eq("toolCallId", args.toolCallId)
      )
      .unique()

    if (!approval || approval.userId !== args.userId) {
      return null
    }

    return approval
  },
})

export const listPendingApprovalsForChat = internalQuery({
  args: {
    chatId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_userId_and_status", (q) =>
        q
          .eq("chatId", args.chatId)
          .eq("userId", args.userId)
          .eq("status", "pending")
      )
      .order("desc")
      .take(100)
  },
})

export const listRecentApprovalsForChat = internalQuery({
  args: {
    chatId: v.string(),
    userId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_userId", (q) =>
        q.eq("chatId", args.chatId).eq("userId", args.userId)
      )
      .order("desc")
      .take(clampLimit(args.limit, 20, 100))
  },
})

export const markExpiredApprovals = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now()
    let total = 0

    while (true) {
      const approvals = await ctx.db
        .query("chatToolApprovals")
        .withIndex("by_status_and_expiresAtMs", (q) =>
          q.eq("status", "pending").lt("expiresAtMs", now)
        )
        .take(128)

      if (approvals.length === 0) {
        break
      }

      for (const approval of approvals) {
        await ctx.db.patch(approval._id, {
          status: "expired",
          resolvedAtMs: now,
          updatedAtMs: now,
        })
      }

      total += approvals.length

      if (approvals.length < 128) {
        break
      }
    }

    return total
  },
})

export const resolveChatToolApproval = internalMutation({
  args: {
    id: v.string(),
    fromStatuses: v.optional(v.array(v.string())),
    toStatus: v.string(),
  },
  handler: async (ctx, args) => {
    const approval = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_approval_id", (q) => q.eq("id", args.id))
      .unique()

    if (!approval) {
      return null
    }

    const fromStatuses = args.fromStatuses ?? ["pending"]
    if (!fromStatuses.includes(approval.status)) {
      return null
    }

    const now = Date.now()
    await ctx.db.patch(approval._id, {
      status: args.toStatus,
      resolvedAtMs: now,
      updatedAtMs: now,
    })

    return await ctx.db.get(approval._id)
  },
})

export const abortPendingApprovalsForChat = internalMutation({
  args: { chatId: v.string() },
  handler: async (ctx, args) => {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId_and_status", (q) =>
        q.eq("chatId", args.chatId).eq("status", "pending")
      )
      .take(128)

    const now = Date.now()
    for (const approval of approvals) {
      await ctx.db.patch(approval._id, {
        status: "aborted",
        resolvedAtMs: now,
        updatedAtMs: now,
      })
    }

    return approvals.length
  },
})
