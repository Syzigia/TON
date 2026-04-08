import {
  sqliteTable,
  text,
  index,
  integer,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import { sql } from "drizzle-orm"

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    s3Prefix: text("s3_prefix").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("idx_projects_user_id").on(table.userId)]
)

export const chats = sqliteTable(
  "chats",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    threadId: text("thread_id").notNull().unique(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("idx_chats_project_id").on(table.projectId)]
)

export const chatExecutionState = sqliteTable(
  "chat_execution_state",
  {
    chatId: text("chat_id")
      .primaryKey()
      .references(() => chats.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    lineId: text("line_id").notNull(),
    originalInputPathsJson: text("original_input_paths_json").notNull(),
    activeBasePathsJson: text("active_base_paths_json").notNull(),
    lastFinalOutputPathsJson: text("last_final_output_paths_json").notNull(),
    lastOperationKind: text("last_operation_kind"),
    lastAgentId: text("last_agent_id"),
    lastToolIdsJson: text("last_tool_ids_json"),
    lastMode: text("last_mode"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_chat_execution_state_project_id").on(table.projectId),
    index("idx_chat_execution_state_line_id").on(table.lineId),
  ]
)

export const workspaceEvents = sqliteTable(
  "workspace_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    payload: text("payload"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_workspace_events_project_id").on(table.projectId),
    index("idx_workspace_events_project_id_id").on(table.projectId, table.id),
  ]
)

export const chatToolApprovals = sqliteTable(
  "chat_tool_approvals",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    runId: text("run_id").notNull(),
    toolCallId: text("tool_call_id").notNull().default(""),
    toolName: text("tool_name").notNull().default("unknown"),
    agentId: text("agent_id").notNull(),
    status: text("status").notNull().default("pending"),
    riskLevel: text("risk_level").notNull().default("moderate"),
    policyAction: text("policy_action").notNull().default("ask"),
    suspendPayload: text("suspend_payload"),
    requireApproval: integer("require_approval", { mode: "boolean" })
      .notNull()
      .default(true),
    expiresAt: text("expires_at").notNull(),
    resolvedAt: text("resolved_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_chat_tool_approvals_chat_status").on(table.chatId, table.status),
    index("idx_chat_tool_approvals_user_status").on(table.userId, table.status),
    index("idx_chat_tool_approvals_run_tool").on(table.runId, table.toolCallId),
    uniqueIndex("uq_chat_tool_approvals_run_tool").on(
      table.runId,
      table.toolCallId
    ),
  ]
)

export const usageLogs = sqliteTable(
  "usage_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id").notNull(),
    projectId: text("project_id"),
    chatId: text("chat_id"),
    runId: text("run_id"),
    agentName: text("agent_name").notNull(),
    toolName: text("tool_name"),
    modelUsed: text("model_used").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    timestamp: text("timestamp")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_usage_logs_user_id").on(table.userId),
    index("idx_usage_logs_agent_name").on(table.agentName),
    index("idx_usage_logs_project_id").on(table.projectId),
    index("idx_usage_logs_timestamp").on(table.timestamp),
    index("idx_usage_logs_user_timestamp").on(table.userId, table.timestamp),
  ]
)

export const fileOperationLogs = sqliteTable(
  "file_operation_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id").notNull(),
    projectId: text("project_id"),
    chatId: text("chat_id"),
    runId: text("run_id"),
    agentName: text("agent_name").notNull(),
    operationType: text("operation_type").notNull(),
    fileCount: integer("file_count").notNull().default(0),
    totalFileSizeMb: text("total_file_size_mb").notNull().default("0"),
    durationMs: integer("duration_ms").notNull().default(0),
    timestamp: text("timestamp")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_file_op_logs_user_id").on(table.userId),
    index("idx_file_op_logs_operation_type").on(table.operationType),
    index("idx_file_op_logs_timestamp").on(table.timestamp),
    index("idx_file_op_logs_user_timestamp").on(table.userId, table.timestamp),
  ]
)

export const sessionLogs = sqliteTable(
  "session_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id").notNull(),
    projectId: text("project_id"),
    chatId: text("chat_id").notNull(),
    runId: text("run_id").notNull(),
    agentsUsed: text("agents_used"),
    totalOperations: integer("total_operations").notNull().default(0),
    totalInputTokens: integer("total_input_tokens").notNull().default(0),
    totalOutputTokens: integer("total_output_tokens").notNull().default(0),
    sessionDurationMinutes: text("session_duration_minutes")
      .notNull()
      .default("0"),
    timestamp: text("timestamp")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_session_logs_user_id").on(table.userId),
    index("idx_session_logs_timestamp").on(table.timestamp),
    index("idx_session_logs_user_timestamp").on(table.userId, table.timestamp),
  ]
)

export const bugReports = sqliteTable(
  "bug_reports",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    chatId: text("chat_id"),
    description: text("description").notNull(),
    category: text("category").notNull().default("other"),
    severity: text("severity").notNull().default("medium"),
    context: text("context"),
    browserInfo: text("browser_info"),
    status: text("status").notNull().default("open"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_bug_reports_user_id").on(table.userId),
    index("idx_bug_reports_project_id").on(table.projectId),
    index("idx_bug_reports_status").on(table.status),
    index("idx_bug_reports_timestamp").on(table.createdAt),
  ]
)

export const errorLogs = sqliteTable(
  "error_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id"),
    projectId: text("project_id"),
    chatId: text("chat_id"),
    runId: text("run_id"),
    agentName: text("agent_name"),
    toolName: text("tool_name"),
    errorType: text("error_type").notNull(),
    errorMessage: text("error_message").notNull(),
    errorStack: text("error_stack"),
    timestamp: text("timestamp")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_error_logs_error_type").on(table.errorType),
    index("idx_error_logs_timestamp").on(table.timestamp),
    index("idx_error_logs_user_id").on(table.userId),
  ]
)
