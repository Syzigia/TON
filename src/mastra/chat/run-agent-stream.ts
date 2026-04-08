import { requestStore } from "../lib/request-store"
import { executeWithPolicy } from "../agents/tool-execution"

export async function runAgentStream(params: {
  userId: string
  projectId: string
  chatId: string
  runId: string
  agent: unknown
  messages: unknown
  options: Record<string, unknown>
  timeoutMs: number
  retries: number
  concurrencyKey: string
}) {
  const agent = params.agent as {
    stream: (messages: unknown, options: Record<string, unknown>) => Promise<unknown>
  }

  return requestStore.run(
    {
      userId: params.userId,
      projectId: params.projectId,
      chatId: params.chatId,
      runId: params.runId,
    },
    () =>
      executeWithPolicy<unknown>({
        run: () => agent.stream(params.messages, params.options),
        options: {
          timeoutMs: params.timeoutMs,
          retries: params.retries,
          concurrencyKey: params.concurrencyKey,
        },
      })
  )
}
