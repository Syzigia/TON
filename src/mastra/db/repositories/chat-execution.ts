import { eq, sql } from "drizzle-orm"
import { db } from "../client"
import { chatExecutionState } from "../schema"
import { safeParse, safeSerialize } from "../shared"

function safeParseArray(input: string | null): string[] {
  const parsed = safeParse<unknown>(input)
  if (!Array.isArray(parsed)) return []
  return parsed.filter((value): value is string => typeof value === "string")
}

export type PersistedChatExecutionState = Omit<
  typeof chatExecutionState.$inferSelect,
  | "originalInputPathsJson"
  | "activeBasePathsJson"
  | "lastFinalOutputPathsJson"
  | "lastToolIdsJson"
> & {
  originalInputPaths: string[]
  activeBasePaths: string[]
  lastFinalOutputPaths: string[]
  lastToolIds: string[]
}

function toPersistedChatExecutionState(
  row: typeof chatExecutionState.$inferSelect
): PersistedChatExecutionState {
  return {
    ...row,
    originalInputPaths: safeParseArray(row.originalInputPathsJson),
    activeBasePaths: safeParseArray(row.activeBasePathsJson),
    lastFinalOutputPaths: safeParseArray(row.lastFinalOutputPathsJson),
    lastToolIds: safeParseArray(row.lastToolIdsJson),
  }
}

export async function getChatExecutionState(chatId: string) {
  const [row] = await db
    .select()
    .from(chatExecutionState)
    .where(eq(chatExecutionState.chatId, chatId))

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
  const [row] = await db
    .insert(chatExecutionState)
    .values({
      chatId: params.chatId,
      projectId: params.projectId,
      lineId: params.lineId,
      originalInputPathsJson: safeSerialize(params.originalInputPaths),
      activeBasePathsJson: safeSerialize(params.activeBasePaths),
      lastFinalOutputPathsJson: safeSerialize(params.lastFinalOutputPaths),
      lastOperationKind: params.lastOperationKind ?? null,
      lastAgentId: params.lastAgentId ?? null,
      lastToolIdsJson: safeSerialize(params.lastToolIds ?? []),
      lastMode: params.lastMode ?? null,
    })
    .onConflictDoUpdate({
      target: chatExecutionState.chatId,
      set: {
        projectId: params.projectId,
        lineId: params.lineId,
        originalInputPathsJson: safeSerialize(params.originalInputPaths),
        activeBasePathsJson: safeSerialize(params.activeBasePaths),
        lastFinalOutputPathsJson: safeSerialize(params.lastFinalOutputPaths),
        lastOperationKind: params.lastOperationKind ?? null,
        lastAgentId: params.lastAgentId ?? null,
        lastToolIdsJson: safeSerialize(params.lastToolIds ?? []),
        lastMode: params.lastMode ?? null,
        updatedAt: sql`datetime('now')`,
      },
    })
    .returning()

  return toPersistedChatExecutionState(row)
}
