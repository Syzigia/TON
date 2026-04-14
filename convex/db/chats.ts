import { v } from "convex/values"
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "../_generated/server"

async function deleteChatRelations(ctx: MutationCtx, chatId: string) {
  const executionState = await ctx.db
    .query("chatExecutionStates")
    .withIndex("by_chatId", (q) => q.eq("chatId", chatId))
    .unique()

  if (executionState) {
    await ctx.db.delete(executionState._id)
  }

  while (true) {
    const approvals = await ctx.db
      .query("chatToolApprovals")
      .withIndex("by_chatId", (q) => q.eq("chatId", chatId))
      .take(128)

    if (approvals.length === 0) {
      break
    }

    for (const approval of approvals) {
      await ctx.db.delete(approval._id)
    }

    if (approvals.length < 128) {
      break
    }
  }
}

export const createChat = internalMutation({
  args: {
    id: v.string(),
    projectId: v.string(),
    title: v.string(),
    threadId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("chats")
      .withIndex("by_chat_id", (q) => q.eq("id", args.id))
      .unique()

    if (existing) {
      throw new Error(`Chat ${args.id} already exists`)
    }

    const docId = await ctx.db.insert("chats", {
      id: args.id,
      projectId: args.projectId,
      title: args.title,
      threadId: args.threadId,
      updatedAtMs: Date.now(),
    })

    return await ctx.db.get(docId)
  },
})

export const getChatsByProject = internalQuery({
  args: {
    projectId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(args.limit ?? 200, 500))
    return await ctx.db
      .query("chats")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .order("desc")
      .take(limit)
  },
})

export const getChat = internalQuery({
  args: { chatId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chats")
      .withIndex("by_chat_id", (q) => q.eq("id", args.chatId))
      .unique()
  },
})

export const updateChatTitle = internalMutation({
  args: {
    chatId: v.string(),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const chat = await ctx.db
      .query("chats")
      .withIndex("by_chat_id", (q) => q.eq("id", args.chatId))
      .unique()

    if (!chat) {
      return null
    }

    await ctx.db.patch(chat._id, {
      title: args.title,
      updatedAtMs: Date.now(),
    })

    return await ctx.db.get(chat._id)
  },
})

export const deleteChat = internalMutation({
  args: { chatId: v.string() },
  handler: async (ctx, args) => {
    const chat = await ctx.db
      .query("chats")
      .withIndex("by_chat_id", (q) => q.eq("id", args.chatId))
      .unique()

    if (!chat) {
      return null
    }

    await deleteChatRelations(ctx, args.chatId)
    await ctx.db.delete(chat._id)
    return null
  },
})
