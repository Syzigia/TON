import {
  getChatExecutionState,
  type PersistedChatExecutionState,
  upsertChatExecutionState,
} from "@/src/server/db"
import type { ToolExecutionMode } from "../tools/tool-semantics"

export type ChatExecutionState = PersistedChatExecutionState

export type ChatExecutionOperationKind =
  | "transform"
  | "variants"
  | "analysis"
  | "research"

function uniquePaths(paths: string[]): string[] {
  return Array.from(
    new Set(
      paths
        .filter((path): path is string => typeof path === "string")
        .map((path) => path.replace(/^\.?\//, "").trim())
        .filter(Boolean)
    )
  )
}

export async function loadChatExecutionState(chatId: string) {
  return getChatExecutionState(chatId)
}

export async function persistResolvedChatExecutionState(params: {
  chatId: string
  projectId: string
  lineId: string
  originalInputPaths: string[]
  resolvedBasePaths: string[]
  executionMode: ToolExecutionMode
  jobKind: "continue" | "new"
  previousState: ChatExecutionState | null
}) {
  const lastFinalOutputPaths =
    params.jobKind === "new"
      ? []
      : (params.previousState?.lastFinalOutputPaths ?? [])

  return upsertChatExecutionState({
    chatId: params.chatId,
    projectId: params.projectId,
    lineId: params.lineId,
    originalInputPaths: uniquePaths(params.originalInputPaths),
    activeBasePaths: uniquePaths(params.resolvedBasePaths),
    lastFinalOutputPaths: uniquePaths(lastFinalOutputPaths),
    lastOperationKind: params.executionMode,
    lastMode: params.executionMode,
    lastAgentId: params.previousState?.lastAgentId ?? null,
    lastToolIds: params.previousState?.lastToolIds ?? [],
  })
}

export async function finalizeChatExecutionState(params: {
  state: ChatExecutionState | null
  chatId: string
  projectId: string
  executionMode: ToolExecutionMode
  finalPaths: string[]
  lastAgentId?: string | null
  lastToolIds?: string[]
}) {
  const currentState = params.state
  const finalPaths = uniquePaths(params.finalPaths)
  if (!currentState) {
    return null
  }

  const shouldAdvanceBase =
    params.executionMode === "transform" && finalPaths.length > 0

  const nextBasePaths = shouldAdvanceBase
    ? finalPaths
    : uniquePaths(currentState.activeBasePaths)

  const nextFinalPaths =
    finalPaths.length > 0
      ? finalPaths
      : uniquePaths(currentState.lastFinalOutputPaths)

  return upsertChatExecutionState({
    chatId: params.chatId,
    projectId: params.projectId,
    lineId: currentState.lineId,
    originalInputPaths: uniquePaths(currentState.originalInputPaths),
    activeBasePaths: nextBasePaths,
    lastFinalOutputPaths: nextFinalPaths,
    lastOperationKind: params.executionMode,
    lastMode: params.executionMode,
    lastAgentId: params.lastAgentId ?? currentState.lastAgentId ?? null,
    lastToolIds: params.lastToolIds ?? currentState.lastToolIds,
  })
}
