import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { toIsoString } from "../shared"

export type PersistedChatExecutionState = {
  chatId: string
  projectId: string
  lineId: string
  originalInputPaths: string[]
  activeBasePaths: string[]
  lastFinalOutputPaths: string[]
  lastOperationKind: string | null
  lastAgentId: string | null
  lastToolIds: string[]
  lastMode: string | null
  createdAt: string
  updatedAt: string
}

function toPersistedChatExecutionState(row: any): PersistedChatExecutionState {
  return {
    chatId: row.chatId,
    projectId: row.projectId,
    lineId: row.lineId,
    originalInputPaths: row.originalInputPaths,
    activeBasePaths: row.activeBasePaths,
    lastFinalOutputPaths: row.lastFinalOutputPaths,
    lastOperationKind: row.lastOperationKind,
    lastAgentId: row.lastAgentId,
    lastToolIds: row.lastToolIds,
    lastMode: row.lastMode,
    createdAt: toIsoString(row._creationTime)!,
    updatedAt: toIsoString(row.updatedAtMs)!,
  }
}

export async function getChatExecutionState(chatId: string) {
  const row = await runConvexQuery<any | null>(
    convexApi.db.executionState.getChatExecutionState,
    {
      chatId,
    }
  )

  return row ? toPersistedChatExecutionState(row) : null
}

export async function upsertChatExecutionState(params: {
  chatId: string
  projectId: string
  lineId: string
  originalInputPaths: string[]
  activeBasePaths: string[]
  lastFinalOutputPaths: string[]
  lastOperationKind?: string | null
  lastAgentId?: string | null
  lastToolIds?: string[]
  lastMode?: string | null
}) {
  const row = await runConvexMutation<any>(
    convexApi.db.executionState.upsertChatExecutionState,
    {
      chatId: params.chatId,
      projectId: params.projectId,
      lineId: params.lineId,
      originalInputPaths: params.originalInputPaths,
      activeBasePaths: params.activeBasePaths,
      lastFinalOutputPaths: params.lastFinalOutputPaths,
      lastOperationKind: params.lastOperationKind ?? null,
      lastAgentId: params.lastAgentId ?? null,
      lastToolIds: params.lastToolIds ?? [],
      lastMode: params.lastMode ?? null,
    }
  )

  return toPersistedChatExecutionState(row)
}
