import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import {
  mastraDocumentsTable,
  mastraMessagesTable,
  mastraResourcesTable,
  mastraScoresTable,
  mastraThreadsTable,
  mastraVectorIndexesTable,
  mastraVectorsTable,
  mastraWorkflowSnapshotsTable,
} from "@mastra/convex/schema"

const nullableString = v.union(v.string(), v.null())

export default defineSchema({
  projects: defineTable({
    id: v.string(),
    userId: v.string(),
    name: v.string(),
    s3Prefix: v.string(),
    workspaceEventCursor: v.number(),
    updatedAtMs: v.number(),
  })
    .index("by_project_id", ["id"])
    .index("by_userId", ["userId"])
    .index("by_s3Prefix", ["s3Prefix"]),

  chats: defineTable({
    id: v.string(),
    projectId: v.string(),
    title: v.string(),
    threadId: v.string(),
    updatedAtMs: v.number(),
  })
    .index("by_chat_id", ["id"])
    .index("by_projectId", ["projectId"])
    .index("by_threadId", ["threadId"]),

  chatExecutionStates: defineTable({
    chatId: v.string(),
    projectId: v.string(),
    lineId: v.string(),
    originalInputPaths: v.array(v.string()),
    activeBasePaths: v.array(v.string()),
    lastFinalOutputPaths: v.array(v.string()),
    lastOperationKind: nullableString,
    lastAgentId: nullableString,
    lastToolIds: v.array(v.string()),
    lastMode: nullableString,
    updatedAtMs: v.number(),
  })
    .index("by_chatId", ["chatId"])
    .index("by_projectId", ["projectId"])
    .index("by_lineId", ["lineId"]),

  workspaceEvents: defineTable({
    projectId: v.string(),
    sequence: v.number(),
    eventType: v.string(),
    payload: nullableString,
  }).index("by_projectId_and_sequence", ["projectId", "sequence"]),

  chatToolApprovals: defineTable({
    id: v.string(),
    chatId: v.string(),
    projectId: v.string(),
    userId: v.string(),
    runId: v.string(),
    toolCallId: v.string(),
    toolName: v.string(),
    agentId: v.string(),
    status: v.string(),
    riskLevel: v.string(),
    policyAction: v.string(),
    suspendPayload: nullableString,
    requireApproval: v.boolean(),
    expiresAtMs: v.number(),
    resolvedAtMs: v.union(v.number(), v.null()),
    updatedAtMs: v.number(),
  })
    .index("by_approval_id", ["id"])
    .index("by_projectId", ["projectId"])
    .index("by_chatId", ["chatId"])
    .index("by_chatId_and_status", ["chatId", "status"])
    .index("by_chatId_and_userId", ["chatId", "userId"])
    .index("by_chatId_and_userId_and_status", ["chatId", "userId", "status"])
    .index("by_runId_and_toolCallId", ["runId", "toolCallId"])
    .index("by_runId_and_userId", ["runId", "userId"])
    .index("by_runId_and_userId_and_status", ["runId", "userId", "status"])
    .index("by_status_and_expiresAtMs", ["status", "expiresAtMs"]),

  usageLogs: defineTable({
    userId: v.string(),
    projectId: nullableString,
    chatId: nullableString,
    runId: nullableString,
    agentName: v.string(),
    toolName: nullableString,
    modelUsed: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cachedTokens: v.number(),
    durationMs: v.number(),
    timestampMs: v.number(),
  })
    .index("by_userId_and_timestampMs", ["userId", "timestampMs"])
    .index("by_agentName_and_timestampMs", ["agentName", "timestampMs"])
    .index("by_projectId_and_chatId_and_timestampMs", [
      "projectId",
      "chatId",
      "timestampMs",
    ])
    .index("by_projectId_and_timestampMs", ["projectId", "timestampMs"])
    .index("by_timestampMs", ["timestampMs"]),

  fileOperationLogs: defineTable({
    userId: v.string(),
    projectId: nullableString,
    chatId: nullableString,
    runId: nullableString,
    agentName: v.string(),
    operationType: v.string(),
    fileCount: v.number(),
    totalFileSizeMb: v.number(),
    durationMs: v.number(),
    timestampMs: v.number(),
  })
    .index("by_userId_and_timestampMs", ["userId", "timestampMs"])
    .index("by_projectId_and_timestampMs", ["projectId", "timestampMs"])
    .index("by_timestampMs", ["timestampMs"]),

  sessionLogs: defineTable({
    userId: v.string(),
    projectId: nullableString,
    chatId: v.string(),
    runId: v.string(),
    agentsUsed: v.array(v.string()),
    totalOperations: v.number(),
    totalInputTokens: v.number(),
    totalOutputTokens: v.number(),
    sessionDurationMinutes: v.number(),
    timestampMs: v.number(),
  })
    .index("by_userId_and_timestampMs", ["userId", "timestampMs"])
    .index("by_projectId_and_timestampMs", ["projectId", "timestampMs"])
    .index("by_timestampMs", ["timestampMs"]),

  bugReports: defineTable({
    id: v.string(),
    userId: v.string(),
    projectId: v.string(),
    chatId: nullableString,
    description: v.string(),
    category: v.string(),
    severity: v.string(),
    context: nullableString,
    browserInfo: nullableString,
    status: v.string(),
    updatedAtMs: v.number(),
  })
    .index("by_report_id", ["id"])
    .index("by_userId", ["userId"])
    .index("by_projectId", ["projectId"])
    .index("by_status", ["status"]),

  errorLogs: defineTable({
    userId: nullableString,
    projectId: nullableString,
    chatId: nullableString,
    runId: nullableString,
    agentName: nullableString,
    toolName: nullableString,
    errorType: v.string(),
    errorMessage: v.string(),
    errorStack: nullableString,
    timestampMs: v.number(),
  })
    .index("by_projectId_and_timestampMs", ["projectId", "timestampMs"])
    .index("by_userId_and_timestampMs", ["userId", "timestampMs"])
    .index("by_errorType_and_timestampMs", ["errorType", "timestampMs"])
    .index("by_timestampMs", ["timestampMs"]),

  mastra_threads: mastraThreadsTable,
  mastra_messages: mastraMessagesTable,
  mastra_resources: mastraResourcesTable,
  mastra_workflow_snapshots: mastraWorkflowSnapshotsTable,
  mastra_scorers: mastraScoresTable,
  mastra_vector_indexes: mastraVectorIndexesTable,
  mastra_vectors: mastraVectorsTable,
  mastra_documents: mastraDocumentsTable,
})
