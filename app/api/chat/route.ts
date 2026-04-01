import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import { getUserId } from "@/lib/auth"
import { createProjectContext, getMastraInstance } from "@/lib/mastra"
import {
  createChatToolApproval,
  expirePendingApprovalsForChat,
  getChat,
} from "@/src/mastra/db"
import {
  classifyToolRisk,
  getToolPolicyForAgent,
  resolvePolicyActionForTool,
} from "@/src/mastra/agents/tool-policy"
import { executeWithPolicy } from "@/src/mastra/agents/tool-execution"
import { NextResponse } from "next/server"
import { activeStreams } from "./state"

type StreamLike = Parameters<typeof toAISdkStream>[0] & {
  runId: string
  finishReason: Promise<string | undefined>
  suspendPayload: Promise<unknown>
}

export const maxDuration = 300
const APPROVAL_TTL_MINUTES = 30

const enabledAgents = new Set([
  "coordinatorAgent",
  "productionAgent",
  "photosAgent",
  "pdfAgent",
])

type StepEvent = {
  toolCalls?: Array<{ toolName?: string; toolCallId?: string }>
  usage?: unknown
}

type FinishEvent = {
  totalUsage?: unknown
  steps?: unknown[]
}

function asStepEvent(event: unknown): StepEvent {
  if (!event || typeof event !== "object") {
    return {}
  }
  return event as StepEvent
}

function asFinishEvent(event: unknown): FinishEvent {
  if (!event || typeof event !== "object") {
    return {}
  }
  return event as FinishEvent
}

function parseSuspendPayload(payload: unknown): {
  toolCallId: string
  toolName: string
  suspendPayload: Record<string, unknown> | undefined
} {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      toolCallId: "",
      toolName: "unknown",
      suspendPayload: undefined,
    }
  }

  const record = payload as Record<string, unknown>
  return {
    toolCallId: typeof record.toolCallId === "string" ? record.toolCallId : "",
    toolName: typeof record.toolName === "string" ? record.toolName : "unknown",
    suspendPayload: record,
  }
}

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

  const mastraInstance = await getMastraInstance()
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

  const runId = crypto.randomUUID()
  const basePolicy = getToolPolicyForAgent({
    agentId,
    requireApproval: requireApproval === true,
  })
  const shouldRequireApproval =
    requireApproval === true || basePolicy.action === "ask"

  // --- Stream with abort signal, optional tool approval, and observability ---
  const streamResult = await executeWithPolicy<unknown>({
    run: () =>
      agent.stream(messages, {
        ...options,
        runId,
        abortSignal: controller.signal,
        ...(shouldRequireApproval && {
          requireToolApproval: true,
          toolCallConcurrency: 1,
        }),
        onStepFinish: (event: unknown) => {
          const parsed = asStepEvent(event)
          const toolNames = parsed.toolCalls
            ?.map((tc) => tc.toolName)
            .filter((name): name is string => typeof name === "string")
            .join(", ")
          const firstToolCallId = parsed.toolCalls?.[0]?.toolCallId
          if (toolNames) {
            console.log(`[${agentId}] step:finish`, {
              runId,
              toolCallId: firstToolCallId,
              tools: toolNames,
              usage: parsed.usage,
            })
          }
        },
        onFinish: (event: unknown) => {
          const parsed = asFinishEvent(event)
          console.log(`[${agentId}] stream:finish`, {
            chatId,
            runId,
            totalUsage: parsed.totalUsage,
            steps: parsed.steps?.length,
          })
        },
        onAbort: () => {
          console.log(`[${agentId}] stream:aborted`, { chatId, runId })
        },
      }),
    options: {
      timeoutMs: 60_000,
      retries: 1,
      concurrencyKey: `agent-stream:${chatId}`,
    },
  })

  if (!streamResult.success || !streamResult.data) {
    activeStreams.delete(chatId)
    return NextResponse.json(
      {
        error: "Failed to start agent stream",
        details: streamResult.message,
      },
      { status: 500 }
    )
  }

  const stream = streamResult.data as StreamLike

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
          const suspendPayloadRaw = await stream.suspendPayload
          const { toolCallId, toolName, suspendPayload } =
            parseSuspendPayload(suspendPayloadRaw)
          const policyAction = resolvePolicyActionForTool({
            toolName,
            basePolicy,
          })
          const riskLevel = classifyToolRisk(toolName)

          await expirePendingApprovalsForChat(chatId)
          await createChatToolApproval({
            chatId,
            projectId,
            userId,
            runId: stream.runId,
            toolCallId,
            toolName,
            agentId,
            riskLevel,
            policyAction,
            suspendPayload,
            requireApproval: shouldRequireApproval,
            ttlMinutes: APPROVAL_TTL_MINUTES,
          })

          console.log(`[${agentId}] approval:pending`, {
            chatId,
            runId: stream.runId,
            toolCallId,
            toolName,
            riskLevel,
            policyAction,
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
