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

export const createProject = internalMutation({
  args: {
    id: v.string(),
    userId: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_project_id", (q) => q.eq("id", args.id))
      .unique()

    if (existing) {
      throw new Error(`Project ${args.id} already exists`)
    }

    const now = Date.now()
    const s3Prefix = `users/${args.userId}/${args.id}`
    const docId = await ctx.db.insert("projects", {
      id: args.id,
      userId: args.userId,
      name: args.name,
      s3Prefix,
      workspaceEventCursor: 0,
      updatedAtMs: now,
    })

    return await ctx.db.get(docId)
  },
})

export const getProjectsByUser = internalQuery({
  args: {
    userId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(args.limit ?? 200, 500))
    return await ctx.db
      .query("projects")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(limit)
  },
})

export const getProject = internalQuery({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_project_id", (q) => q.eq("id", args.projectId))
      .unique()
  },
})

export const getProjectByS3Prefix = internalQuery({
  args: { s3Prefix: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_s3Prefix", (q) => q.eq("s3Prefix", args.s3Prefix))
      .unique()
  },
})

export const deleteProject = internalMutation({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    const project = await ctx.db
      .query("projects")
      .withIndex("by_project_id", (q) => q.eq("id", args.projectId))
      .unique()

    if (!project) {
      return null
    }

    while (true) {
      const chats = await ctx.db
        .query("chats")
        .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
        .take(64)

      if (chats.length === 0) {
        break
      }

      for (const chat of chats) {
        await deleteChatRelations(ctx, chat.id)
        await ctx.db.delete(chat._id)
      }

      if (chats.length < 64) {
        break
      }
    }

    while (true) {
      const events = await ctx.db
        .query("workspaceEvents")
        .withIndex("by_projectId_and_sequence", (q) =>
          q.eq("projectId", args.projectId)
        )
        .take(256)

      if (events.length === 0) {
        break
      }

      for (const event of events) {
        await ctx.db.delete(event._id)
      }

      if (events.length < 256) {
        break
      }
    }

    while (true) {
      const bugReports = await ctx.db
        .query("bugReports")
        .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
        .take(128)

      if (bugReports.length === 0) {
        break
      }

      for (const report of bugReports) {
        await ctx.db.delete(report._id)
      }

      if (bugReports.length < 128) {
        break
      }
    }

    while (true) {
      const usageLogs = await ctx.db
        .query("usageLogs")
        .withIndex("by_projectId_and_timestampMs", (q) =>
          q.eq("projectId", args.projectId)
        )
        .take(256)

      if (usageLogs.length === 0) {
        break
      }

      for (const row of usageLogs) {
        await ctx.db.delete(row._id)
      }

      if (usageLogs.length < 256) {
        break
      }
    }

    while (true) {
      const fileOperationLogs = await ctx.db
        .query("fileOperationLogs")
        .withIndex("by_projectId_and_timestampMs", (q) =>
          q.eq("projectId", args.projectId)
        )
        .take(256)

      if (fileOperationLogs.length === 0) {
        break
      }

      for (const row of fileOperationLogs) {
        await ctx.db.delete(row._id)
      }

      if (fileOperationLogs.length < 256) {
        break
      }
    }

    while (true) {
      const sessionLogs = await ctx.db
        .query("sessionLogs")
        .withIndex("by_projectId_and_timestampMs", (q) =>
          q.eq("projectId", args.projectId)
        )
        .take(256)

      if (sessionLogs.length === 0) {
        break
      }

      for (const row of sessionLogs) {
        await ctx.db.delete(row._id)
      }

      if (sessionLogs.length < 256) {
        break
      }
    }

    while (true) {
      const errorLogs = await ctx.db
        .query("errorLogs")
        .withIndex("by_projectId_and_timestampMs", (q) =>
          q.eq("projectId", args.projectId)
        )
        .take(256)

      if (errorLogs.length === 0) {
        break
      }

      for (const row of errorLogs) {
        await ctx.db.delete(row._id)
      }

      if (errorLogs.length < 256) {
        break
      }
    }

    await ctx.db.delete(project._id)
    return null
  },
})
