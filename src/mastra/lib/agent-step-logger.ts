import { requestStore } from "./request-store"
import { logApiUsage } from "./usage-logger"

export function createSubAgentLogging(agentName: string, modelUsed: string) {
  return {
    onStepFinish: (event: unknown) => {
      const ctx = requestStore.getStore()
      if (!ctx) return

      const e = event as Record<string, unknown>
      const usage = e.usage as Record<string, number> | undefined
      if (!usage) return

      const toolCalls = e.toolCalls as
        | Array<{ toolName?: string }>
        | undefined
      const toolNames = toolCalls
        ?.map((tc) => tc.toolName)
        .filter((n): n is string => typeof n === "string")

      logApiUsage({
        userId: ctx.userId,
        projectId: ctx.projectId,
        chatId: ctx.chatId,
        runId: ctx.runId,
        agentName,
        toolName: toolNames?.join(", ") || undefined,
        modelUsed,
        inputTokens: (usage.inputTokens ?? usage.promptTokens ?? 0) as number,
        outputTokens: (usage.outputTokens ?? usage.completionTokens ?? 0) as number,
        cachedTokens: (usage.cachedInputTokens ?? usage.cachedTokens ?? 0) as number,
        durationMs: 0,
      })
    },
  }
}
