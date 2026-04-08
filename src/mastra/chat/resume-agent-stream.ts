import { requestStore } from "../lib/request-store"
import { executeWithPolicy } from "../agents/tool-execution"

export async function resumeAgentStream(params: {
  userId: string
  projectId: string
  chatId: string
  runId: string
  decision: "approve" | "decline"
  agent: unknown
  options: Record<string, unknown>
  timeoutMs: number
  retries: number
  concurrencyKey: string
}) {
  const agent = params.agent as {
    approveToolCall: (options: Record<string, unknown>) => Promise<unknown>
    declineToolCall: (options: Record<string, unknown>) => Promise<unknown>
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
        run: () =>
          params.decision === "approve"
            ? agent.approveToolCall(params.options)
            : agent.declineToolCall(params.options),
        options: {
          timeoutMs: params.timeoutMs,
          retries: params.retries,
          concurrencyKey: params.concurrencyKey,
        },
      })
  )
}
