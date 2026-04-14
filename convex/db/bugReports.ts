import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";

function clampLimit(input: number | undefined, fallback: number, max: number) {
  return Math.max(1, Math.min(input ?? fallback, max));
}

export const createBugReport = internalMutation({
  args: {
    userId: v.string(),
    projectId: v.string(),
    chatId: v.union(v.string(), v.null()),
    description: v.string(),
    category: v.string(),
    severity: v.string(),
    context: v.union(v.string(), v.null()),
    browserInfo: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const docId = await ctx.db.insert("bugReports", {
      id: crypto.randomUUID(),
      userId: args.userId,
      projectId: args.projectId,
      chatId: args.chatId,
      description: args.description,
      category: args.category,
      severity: args.severity,
      context: args.context,
      browserInfo: args.browserInfo,
      status: "open",
      updatedAtMs: now,
    });

    return await ctx.db.get(docId);
  },
});

export const getBugReportsByUser = internalQuery({
  args: {
    userId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("bugReports")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(clampLimit(args.limit, 100, 200));
  },
});

export const getBugReportsByProject = internalQuery({
  args: {
    projectId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("bugReports")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .order("desc")
      .take(clampLimit(args.limit, 100, 200));
  },
});

export const getRecentBugReports = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("bugReports")
      .order("desc")
      .take(clampLimit(args.limit, 50, 200));
  },
});
