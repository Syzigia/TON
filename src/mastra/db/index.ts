import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { eq, desc, sql } from "drizzle-orm"
import { projects, chats, workspaceEvents } from "./schema"

const databaseUrl = process.env.DATABASE_URL
const databaseToken = process.env.DATABASE_TOKEN

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is required")
}

const client = createClient({
  url: databaseUrl,
  authToken: databaseToken,
})

export const db = drizzle(client)

let workspaceEventsTableEnsured = false

async function ensureWorkspaceEventsTable() {
  if (workspaceEventsTableEnsured) return

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS workspace_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `)
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS idx_workspace_events_project_id ON workspace_events(project_id)`
  )
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS idx_workspace_events_project_id_id ON workspace_events(project_id, id)`
  )

  workspaceEventsTableEnsured = true
}

// --- Projects ---

export async function createProject(params: {
  id: string
  userId: string
  name: string
}) {
  const s3Prefix = `users/${params.userId}/${params.id}`
  const [project] = await db
    .insert(projects)
    .values({
      id: params.id,
      userId: params.userId,
      name: params.name,
      s3Prefix,
    })
    .returning()
  return project
}

export async function getProjectsByUser(userId: string) {
  return db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt))
}

export async function getProject(projectId: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
  return project ?? null
}

export async function getProjectByS3Prefix(s3Prefix: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.s3Prefix, s3Prefix))
  return project ?? null
}

export async function deleteProject(projectId: string) {
  await db.delete(projects).where(eq(projects.id, projectId))
}

// --- Chats ---

export async function createChat(params: {
  id: string
  projectId: string
  title: string
  threadId: string
}) {
  const [chat] = await db
    .insert(chats)
    .values({
      id: params.id,
      projectId: params.projectId,
      title: params.title,
      threadId: params.threadId,
    })
    .returning()
  return chat
}

export async function getChatsByProject(projectId: string) {
  return db
    .select()
    .from(chats)
    .where(eq(chats.projectId, projectId))
    .orderBy(desc(chats.createdAt))
}

export async function getChat(chatId: string) {
  const [chat] = await db.select().from(chats).where(eq(chats.id, chatId))
  return chat ?? null
}

export async function updateChatTitle(chatId: string, title: string) {
  await db
    .update(chats)
    .set({ title, updatedAt: sql`datetime('now')` })
    .where(eq(chats.id, chatId))
}

export async function deleteChat(chatId: string) {
  await db.delete(chats).where(eq(chats.id, chatId))
}

// --- Workspace Events ---

export type WorkspaceEventType =
  | "files_added"
  | "files_moved"
  | "folder_created"
  | "files_updated"

export async function createWorkspaceEvent(params: {
  projectId: string
  eventType: WorkspaceEventType
  payload?: unknown
}) {
  await ensureWorkspaceEventsTable()

  const [row] = await db
    .insert(workspaceEvents)
    .values({
      projectId: params.projectId,
      eventType: params.eventType,
      payload:
        params.payload === undefined ? null : JSON.stringify(params.payload),
    })
    .returning()

  if (!row) return null

  return {
    id: row.id,
    projectId: row.projectId,
    eventType: row.eventType,
    payload: row.payload,
    createdAt: row.createdAt,
  }
}

export async function getWorkspaceEventsSince(
  projectId: string,
  sinceId: number
) {
  await ensureWorkspaceEventsTable()

  const query = sql`
    SELECT id, project_id AS projectId, event_type AS eventType, payload, created_at AS createdAt
    FROM workspace_events
    WHERE project_id = ${projectId} AND id > ${sinceId}
    ORDER BY id ASC
    LIMIT 100
  `

  const result = await db.run(query)
  return result.rows as unknown as Array<{
    id: number
    projectId: string
    eventType: WorkspaceEventType
    payload: string | null
    createdAt: string
  }>
}

export async function getLatestWorkspaceEventId(projectId: string) {
  await ensureWorkspaceEventsTable()

  const query = sql`
    SELECT id
    FROM workspace_events
    WHERE project_id = ${projectId}
    ORDER BY id DESC
    LIMIT 1
  `

  const result = await db.run(query)
  const first = result.rows[0] as { id?: number | string | bigint } | undefined
  const numeric = Number(first?.id ?? 0)
  return Number.isFinite(numeric) ? numeric : 0
}
