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
