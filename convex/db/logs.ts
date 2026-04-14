import { v } from "convex/values"
import { internalMutation, internalQuery } from "../_generated/server"

function clampLimit(input: number | undefined, fallback: number, max: number) {
  return Math.max(1, Math.min(input ?? fallback, max))
}

export const logApiUsage = internalMutation({
  args: {
    userId: v.string(),
    projectId: v.union(v.string(), v.null()),
    chatId: v.union(v.string(), v.null()),
    runId: v.union(v.string(), v.null()),
    agentName: v.string(),
    toolName: v.union(v.string(), v.null()),
    modelUsed: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cachedTokens: v.number(),
    durationMs: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("usageLogs", {
      ...args,
      timestampMs: Date.now(),
    })
    return null
  },
})

export const logFileOperation = internalMutation({
  args: {
    userId: v.string(),
    projectId: v.union(v.string(), v.null()),
    chatId: v.union(v.string(), v.null()),
    runId: v.union(v.string(), v.null()),
    agentName: v.string(),
    operationType: v.string(),
    fileCount: v.number(),
    totalFileSizeMb: v.number(),
    durationMs: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("fileOperationLogs", {
      ...args,
      timestampMs: Date.now(),
    })
    return null
  },
})

export const logSession = internalMutation({
  args: {
    userId: v.string(),
    projectId: v.union(v.string(), v.null()),
    chatId: v.string(),
    runId: v.string(),
    agentsUsed: v.array(v.string()),
    totalOperations: v.number(),
    totalInputTokens: v.number(),
    totalOutputTokens: v.number(),
    sessionDurationMinutes: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("sessionLogs", {
      ...args,
      timestampMs: Date.now(),
    })
    return null
  },
})

export const logError = internalMutation({
  args: {
    userId: v.union(v.string(), v.null()),
    projectId: v.union(v.string(), v.null()),
    chatId: v.union(v.string(), v.null()),
    runId: v.union(v.string(), v.null()),
    agentName: v.union(v.string(), v.null()),
    toolName: v.union(v.string(), v.null()),
    errorType: v.string(),
    errorMessage: v.string(),
    errorStack: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("errorLogs", {
      ...args,
      timestampMs: Date.now(),
    })
    return null
  },
})

export const listUsageByUser = internalQuery({
  args: {
    userId: v.string(),
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 500, 1000)
    return await ctx.db
      .query("usageLogs")
      .withIndex("by_userId_and_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .eq("userId", args.userId)
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.eq("userId", args.userId).gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.eq("userId", args.userId).lt("timestampMs", args.dateToMs)
        }
        return q.eq("userId", args.userId)
      })
      .order("desc")
      .take(limit)
  },
})

export const listUsageByAgent = internalQuery({
  args: {
    agentName: v.string(),
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 500, 1000)
    return await ctx.db
      .query("usageLogs")
      .withIndex("by_agentName_and_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .eq("agentName", args.agentName)
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q
            .eq("agentName", args.agentName)
            .gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q
            .eq("agentName", args.agentName)
            .lt("timestampMs", args.dateToMs)
        }
        return q.eq("agentName", args.agentName)
      })
      .order("desc")
      .take(limit)
  },
})

export const listUsageInRange = internalQuery({
  args: {
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 1000, 2000)
    return await ctx.db
      .query("usageLogs")
      .withIndex("by_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.lt("timestampMs", args.dateToMs)
        }
        return q
      })
      .order("desc")
      .take(limit)
  },
})

export const listUsageByProjectAndChat = internalQuery({
  args: {
    projectId: v.string(),
    chatId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("usageLogs")
      .withIndex("by_projectId_and_chatId_and_timestampMs", (q) =>
        q.eq("projectId", args.projectId).eq("chatId", args.chatId)
      )
      .order("desc")
      .take(clampLimit(args.limit, 20, 100))
  },
})

export const listFileOperationsByUser = internalQuery({
  args: {
    userId: v.string(),
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 500, 1000)
    return await ctx.db
      .query("fileOperationLogs")
      .withIndex("by_userId_and_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .eq("userId", args.userId)
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.eq("userId", args.userId).gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.eq("userId", args.userId).lt("timestampMs", args.dateToMs)
        }
        return q.eq("userId", args.userId)
      })
      .order("desc")
      .take(limit)
  },
})

export const listFileOperationsInRange = internalQuery({
  args: {
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 1000, 2000)
    return await ctx.db
      .query("fileOperationLogs")
      .withIndex("by_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.lt("timestampMs", args.dateToMs)
        }
        return q
      })
      .order("desc")
      .take(limit)
  },
})

export const listSessionsByUser = internalQuery({
  args: {
    userId: v.string(),
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 200, 1000)
    return await ctx.db
      .query("sessionLogs")
      .withIndex("by_userId_and_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .eq("userId", args.userId)
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.eq("userId", args.userId).gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.eq("userId", args.userId).lt("timestampMs", args.dateToMs)
        }
        return q.eq("userId", args.userId)
      })
      .order("desc")
      .take(limit)
  },
})

export const listSessionsInRange = internalQuery({
  args: {
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 1000, 2000)
    return await ctx.db
      .query("sessionLogs")
      .withIndex("by_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.lt("timestampMs", args.dateToMs)
        }
        return q
      })
      .order("desc")
      .take(limit)
  },
})

export const listErrorsInRange = internalQuery({
  args: {
    dateFromMs: v.optional(v.number()),
    dateToMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = clampLimit(args.limit, 100, 1000)
    return await ctx.db
      .query("errorLogs")
      .withIndex("by_timestampMs", (q) => {
        if (args.dateFromMs !== undefined && args.dateToMs !== undefined) {
          return q
            .gt("timestampMs", args.dateFromMs)
            .lt("timestampMs", args.dateToMs)
        }
        if (args.dateFromMs !== undefined) {
          return q.gt("timestampMs", args.dateFromMs)
        }
        if (args.dateToMs !== undefined) {
          return q.lt("timestampMs", args.dateToMs)
        }
        return q
      })
      .order("desc")
      .take(limit)
  },
})

export const listErrorsByProject = internalQuery({
  args: {
    projectId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("errorLogs")
      .withIndex("by_projectId_and_timestampMs", (q) =>
        q.eq("projectId", args.projectId)
      )
      .order("desc")
      .take(clampLimit(args.limit, 5, 100))
  },
})
