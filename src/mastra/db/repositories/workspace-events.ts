import { and, desc, eq, gt } from "drizzle-orm"
import { db } from "../client"
import { workspaceEvents } from "../schema"
import { safeSerializeWorkspacePayload } from "../shared"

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
  const [row] = await db
    .insert(workspaceEvents)
    .values({
      projectId: params.projectId,
      eventType: params.eventType,
      payload: safeSerializeWorkspacePayload(params.payload),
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
  return db
    .select({
      id: workspaceEvents.id,
      projectId: workspaceEvents.projectId,
      eventType: workspaceEvents.eventType,
      payload: workspaceEvents.payload,
      createdAt: workspaceEvents.createdAt,
    })
    .from(workspaceEvents)
    .where(
      and(
        eq(workspaceEvents.projectId, projectId),
        gt(workspaceEvents.id, sinceId)
      )
    )
    .orderBy(workspaceEvents.id)
    .limit(100)
}

export async function getLatestWorkspaceEventId(projectId: string) {
  const [row] = await db
    .select({ id: workspaceEvents.id })
    .from(workspaceEvents)
    .where(eq(workspaceEvents.projectId, projectId))
    .orderBy(desc(workspaceEvents.id))
    .limit(1)

  return row?.id ?? 0
}
