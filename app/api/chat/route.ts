import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import { getUserId } from "@/lib/auth"
import { createProjectContext, getMastraInstance } from "@/lib/mastra"
import { getChat } from "@/src/mastra/db"
import { NextResponse } from "next/server"
import { activeStreams, pendingApprovals } from "./state"

export const maxDuration = 300

const enabledAgents = new Set([
  "coordinatorAgent",
  "productionAgent",
  "photosAgent",
  "pdfAgent",
])

export async function POST(req: Request) {
  const userId = await getUserId()
  const body = await req.json()
  const { messages, agentId, chatId, projectId, requireApproval } = body

  if (!agentId) {
    return NextResponse.json({ error: "agentId is required" }, { status: 400 })
  }

  if (!enabledAgents.has(agentId)) {
    return NextResponse.json(
      {
        error:
          "Agent not enabled. Available: coordinatorAgent, productionAgent, photosAgent, pdfAgent.",
      },
      { status: 400 }
    )
  }

  const mastraInstance = (await getMastraInstance()) as any
  const agent = mastraInstance.getAgent(agentId)
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 })
  }

  // Build execution options
  const options: Record<string, unknown> = {}

  if (!projectId) {
    return NextResponse.json(
      { error: "projectId is required. Select a project before chatting." },
      { status: 400 }
    )
  }

  if (!chatId) {
    return NextResponse.json(
      {
        error:
          "chatId is required. Select or create a chat before sending messages.",
      },
      { status: 400 }
    )
  }

  // Resolve thread from chat
  const chat = await getChat(chatId)
  if (!chat || chat.projectId !== projectId) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  options.memory = {
    thread: chat.threadId,
    resource: userId,
  }

  const ctx = await createProjectContext(userId, projectId)
  if (!ctx) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }
  options.requestContext = ctx.requestContext

  // --- Abort: cancel any previous stream for this chat ---
  const prev = activeStreams.get(chatId)
  if (prev) prev.abort()

  const controller = new AbortController()
  activeStreams.set(chatId, controller)

  // --- Stream with abort signal, optional tool approval, and observability ---
  const stream = await agent.stream(messages, {
    ...options,
    abortSignal: controller.signal,
    ...(requireApproval && {
      requireToolApproval: true,
      toolCallConcurrency: 1,
    }),
    onStepFinish: (event: any) => {
      const toolNames = event.toolCalls
        ?.map((tc: any) => tc.toolName)
        .join(", ")
      if (toolNames) {
        console.log(`[${agentId}] step:finish`, {
          tools: toolNames,
          usage: event.usage,
        })
      }
    },
    onFinish: (event: any) => {
      console.log(`[${agentId}] stream:finish`, {
        chatId,
        totalUsage: event.totalUsage,
        steps: event.steps?.length,
      })
    },
    onAbort: () => {
      console.log(`[${agentId}] stream:aborted`, { chatId })
    },
  })

  const sdkStream = toAISdkStream(stream, { from: "agent" })
  const reader = sdkStream.getReader()

  const uiMessageStream = createUIMessageStream({
    originalMessages: messages,
    execute: async ({ writer }) => {
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value as Parameters<typeof writer.write>[0])
        }

        // If the stream was suspended (tool approval pending), store context
        // so the /approve endpoint can resume execution.
        const finishReason = await stream.finishReason
        if (finishReason === "suspended") {
          pendingApprovals.set(chatId, {
            runId: stream.runId,
            agentId,
            options,
            requireApproval: !!requireApproval,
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
