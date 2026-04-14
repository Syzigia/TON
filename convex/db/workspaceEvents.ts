import { v } from "convex/values"
import { internalMutation, internalQuery } from "../_generated/server"

export const createWorkspaceEvent = internalMutation({
  args: {
    projectId: v.string(),
    eventType: v.string(),
    payload: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const project = await ctx.db
      .query("projects")
      .withIndex("by_project_id", (q) => q.eq("id", args.projectId))
      .unique()

    if (!project) {
      return null
    }

    const nextSequence = project.workspaceEventCursor + 1
    await ctx.db.patch(project._id, {
      workspaceEventCursor: nextSequence,
      updatedAtMs: Date.now(),
    })

    const docId = await ctx.db.insert("workspaceEvents", {
      projectId: args.projectId,
      sequence: nextSequence,
      eventType: args.eventType,
      payload: args.payload,
    })

    return await ctx.db.get(docId)
  },
})

export const getWorkspaceEventsSince = internalQuery({
  args: {
    projectId: v.string(),
    sinceSequence: v.number(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(args.limit ?? 100, 200))
    return await ctx.db
      .query("workspaceEvents")
      .withIndex("by_projectId_and_sequence", (q) =>
        q.eq("projectId", args.projectId).gt("sequence", args.sinceSequence)
      )
      .take(limit)
  },
})

export const getLatestWorkspaceEventId = internalQuery({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    const project = await ctx.db
      .query("projects")
      .withIndex("by_project_id", (q) => q.eq("id", args.projectId))
      .unique()

    return project?.workspaceEventCursor ?? 0
  },
})
