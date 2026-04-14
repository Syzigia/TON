import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { safeSerializeWorkspacePayload, toIsoString } from "../shared"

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
  const row = await runConvexMutation<any | null>(
    convexApi.db.workspaceEvents.createWorkspaceEvent,
    {
      projectId: params.projectId,
      eventType: params.eventType,
      payload: safeSerializeWorkspacePayload(params.payload),
    }
  )

  if (!row) return null

  return {
    id: row.sequence,
    projectId: row.projectId,
    eventType: row.eventType,
    payload: row.payload,
    createdAt: toIsoString(row._creationTime)!,
  }
}

export async function getWorkspaceEventsSince(
  projectId: string,
  sinceId: number
) {
  const events = await runConvexQuery<any[]>(
    convexApi.db.workspaceEvents.getWorkspaceEventsSince,
    {
      projectId,
      sinceSequence: sinceId,
      limit: 100,
    }
  )

  return events.map((row) => ({
    id: row.sequence,
    projectId: row.projectId,
    eventType: row.eventType,
    payload: row.payload,
    createdAt: toIsoString(row._creationTime)!,
  }))
}

export async function getLatestWorkspaceEventId(projectId: string) {
  return runConvexQuery<number>(
    convexApi.db.workspaceEvents.getLatestWorkspaceEventId,
    {
      projectId,
    }
  )
}
