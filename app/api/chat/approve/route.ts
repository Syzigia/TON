import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import { getUserId } from "@/lib/auth"
import { getMastraInstance } from "@/lib/mastra"
import { NextResponse } from "next/server"
import { activeStreams, pendingApprovals } from "../state"

export const maxDuration = 300

export async function POST(req: Request) {
  await getUserId() // ensure authenticated

  const body = await req.json()
  const { chatId, toolCallId, decision } = body as {
    chatId: string
    toolCallId?: string
    decision: "approve" | "decline"
  }

  if (!chatId || !decision) {
    return NextResponse.json(
      { error: "chatId and decision are required" },
      { status: 400 }
    )
  }

  const pending = pendingApprovals.get(chatId)
  if (!pending) {
    return NextResponse.json(
      { error: "No pending approval for this chat" },
      { status: 404 }
    )
  }

  pendingApprovals.delete(chatId)

  const mastraInstance = (await getMastraInstance()) as any
  const agent = mastraInstance.getAgent(pending.agentId)
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 })
  }

  // Abort any leftover stream, create new controller for the resumed stream
  const prev = activeStreams.get(chatId)
  if (prev) prev.abort()

  const controller = new AbortController()
  activeStreams.set(chatId, controller)

  const resumeOptions = {
    ...pending.options,
    runId: pending.runId,
    ...(toolCallId && { toolCallId }),
    abortSignal: controller.signal,
    ...(pending.requireApproval && {
      requireToolApproval: true,
      toolCallConcurrency: 1,
    }),
  }

  // Resume execution: approve runs the tool, decline skips it
  const stream =
    decision === "approve"
      ? await agent.approveToolCall(resumeOptions)
      : await agent.declineToolCall(resumeOptions)

  const sdkStream = toAISdkStream(stream, { from: "agent" })
  const reader = sdkStream.getReader()

  const uiMessageStream = createUIMessageStream({
    execute: async ({ writer }) => {
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value as Parameters<typeof writer.write>[0])
        }

        // Agent may suspend again if there are more tool calls pending approval
        const finishReason = await stream.finishReason
        if (finishReason === "suspended") {
          pendingApprovals.set(chatId, {
            runId: stream.runId,
            agentId: pending.agentId,
            options: pending.options,
            requireApproval: pending.requireApproval,
          })
        }
      } finally {
        activeStreams.delete(chatId)
      }
    },
  })

  return createUIMessageStreamResponse({
    stream: uiMessageStream,
  })
}
