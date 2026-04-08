import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/mastra/db/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  tablesFilter: [
    "projects",
    "chats",
    "chat_execution_state",
    "chat_tool_approvals",
    "workspace_events",
    "usage_logs",
    "file_operation_logs",
    "session_logs",
    "error_logs",
    "bug_reports",
  ],
  dbCredentials: {
    url: process.env.DATABASE_URL!,
    authToken: process.env.DATABASE_TOKEN,
  },
});
