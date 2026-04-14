import { v } from "convex/values"
import { internalMutation, internalQuery } from "../_generated/server"

export const getChatExecutionState = internalQuery({
  args: { chatId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatExecutionStates")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.chatId))
      .unique()
  },
})

export const upsertChatExecutionState = internalMutation({
  args: {
    chatId: v.string(),
    projectId: v.string(),
    lineId: v.string(),
    originalInputPaths: v.array(v.string()),
    activeBasePaths: v.array(v.string()),
    lastFinalOutputPaths: v.array(v.string()),
    lastOperationKind: v.union(v.string(), v.null()),
    lastAgentId: v.union(v.string(), v.null()),
    lastToolIds: v.array(v.string()),
    lastMode: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("chatExecutionStates")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.chatId))
      .unique()

    const patch = {
      projectId: args.projectId,
      lineId: args.lineId,
      originalInputPaths: args.originalInputPaths,
      activeBasePaths: args.activeBasePaths,
      lastFinalOutputPaths: args.lastFinalOutputPaths,
      lastOperationKind: args.lastOperationKind,
      lastAgentId: args.lastAgentId,
      lastToolIds: args.lastToolIds,
      lastMode: args.lastMode,
      updatedAtMs: Date.now(),
    }

    if (existing) {
      await ctx.db.patch(existing._id, patch)
      return await ctx.db.get(existing._id)
    }

    const docId = await ctx.db.insert("chatExecutionStates", {
      chatId: args.chatId,
      ...patch,
    })
    return await ctx.db.get(docId)
  },
})
