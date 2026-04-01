import { getProjectByS3Prefix, createWorkspaceEvent } from "@/src/mastra/db"

type EventPayload = {
  paths?: string[]
  folders?: string[]
  source?: string
  [key: string]: unknown
}

export async function emitWorkspaceEventByPrefix(params: {
  s3Prefix: string
  eventType: "files_added" | "files_moved" | "folder_created" | "files_updated"
  payload?: EventPayload
}) {
  if (!params.s3Prefix) {
    return null
  }

  const project = await getProjectByS3Prefix(params.s3Prefix)
  if (!project) {
    return null
  }

  return createWorkspaceEvent({
    projectId: project.id,
    eventType: params.eventType,
    payload: params.payload,
  })
}
