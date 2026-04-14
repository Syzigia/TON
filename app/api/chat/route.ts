import type { MessageListInput } from "@mastra/core/agent/message-list"
import { getUserId } from "@/lib/auth"
import {
  appendEphemeralContext,
  stripEphemeralContext,
} from "@/lib/chat-ephemeral-context"
import {
  createProjectContext,
  getMastraInstance,
  isMastraAgentId,
  type MastraAgentId,
} from "@/lib/mastra"
import { getChat } from "@/src/server/db"
import {
  finalizeChatExecutionState,
  loadChatExecutionState,
  persistResolvedChatExecutionState,
} from "@/src/mastra/chat/chat-execution-state"
import {
  resolveTurnContext,
  type SelectedFileInfo,
} from "@/src/mastra/chat/resolve-turn-context"
import { getToolPolicyForAgent } from "@/src/mastra/agents/tool-policy"
import { NextResponse } from "next/server"
import { activeStreams } from "./state"
import { logError } from "@/src/mastra/lib/usage-logger"
import { applyTurnExecutionContext } from "@/src/mastra/workspace/context"
import {
  createMastraStreamResponse,
  parseSuspendPayload,
  type StreamLike,
} from "@/src/mastra/chat/stream-runtime"
import { persistPendingToolApproval } from "@/src/mastra/chat/approval-service"
import { runAgentStream } from "@/src/mastra/chat/run-agent-stream"
import {
  collectCompletionArtifacts,
  createSessionMetrics,
  handleSessionStep,
  logSessionSummary,
} from "@/src/mastra/chat/session-metrics"

type ChatRequestBody = {
  messages?: unknown
  agentId?: unknown
  chatId?: unknown
  projectId?: unknown
  requireApproval?: unknown
  selectedFilePath?: unknown
  selectedFileName?: unknown
  selectedFileKind?: unknown
  selectedFileMimeType?: unknown
  selectedFileSize?: unknown
  selectedFileModifiedAt?: unknown
  selectedFiles?: unknown
}

export const maxDuration = 300
const APPROVAL_TTL_MINUTES = 30

const enabledAgents = new Set<MastraAgentId>([
  "coordinatorAgent",
  "productionAgent",
  "photosAgent",
  "pdfAgent",
])

function enrichMessagesWithExecutionContext(
  messages: unknown,
  contextBlock: string
): unknown {
  if (!Array.isArray(messages)) {
    return messages
  }
  const cloned = [...messages] as Array<Record<string, unknown>>

  for (let index = cloned.length - 1; index >= 0; index -= 1) {
    const message = cloned[index]
    if (!message || typeof message !== "object") {
      continue
    }

    const role = (message as { role?: unknown }).role
    if (role !== "user") {
      continue
    }

    const messageWithParts = message as {
      parts?: Array<{ type?: string; text?: string; [key: string]: unknown }>
      content?: string
      [key: string]: unknown
    }

    if (Array.isArray(messageWithParts.parts)) {
      const parts = [...messageWithParts.parts]

      for (let partIndex = parts.length - 1; partIndex >= 0; partIndex -= 1) {
        const part = parts[partIndex]
        if (part?.type !== "text" || typeof part.text !== "string") {
          continue
        }

        parts[partIndex] = {
          ...part,
          text: appendEphemeralContext(part.text, contextBlock),
        }

        cloned[index] = {
          ...messageWithParts,
          parts,
        } as Record<string, unknown>

        return cloned
      }

      parts.push({
        type: "text",
        text: contextBlock.trim(),
      })

      cloned[index] = {
        ...messageWithParts,
        parts,
      } as Record<string, unknown>

      return cloned
    }

    if (typeof messageWithParts.content === "string") {
      cloned[index] = {
        ...messageWithParts,
        content: appendEphemeralContext(messageWithParts.content, contextBlock),
      } as Record<string, unknown>
      return cloned
    }

    const contentValue = (messageWithParts as { content?: unknown }).content

    if (Array.isArray(contentValue)) {
      const content = [
        ...(contentValue as Array<{
          type?: string
          text?: string
          [key: string]: unknown
        }>),
      ]

      for (
        let contentIndex = content.length - 1;
        contentIndex >= 0;
        contentIndex -= 1
      ) {
        const part = content[contentIndex]
        if (part?.type !== "text" || typeof part.text !== "string") {
          continue
        }

        content[contentIndex] = {
          ...part,
          text: appendEphemeralContext(part.text, contextBlock),
        }

        cloned[index] = {
          ...messageWithParts,
          content,
        } as Record<string, unknown>

        return cloned
      }
    }

    if (
      contentValue &&
      typeof contentValue === "object" &&
      !Array.isArray(contentValue)
    ) {
      const contentRecord = { ...(contentValue as Record<string, unknown>) }
      const nestedParts = Array.isArray(contentRecord.parts)
        ? [...(contentRecord.parts as Array<Record<string, unknown>>)]
        : []

      for (
        let partIndex = nestedParts.length - 1;
        partIndex >= 0;
        partIndex -= 1
      ) {
        const part = nestedParts[partIndex]
        if (part?.type !== "text" || typeof part.text !== "string") {
          continue
        }

        nestedParts[partIndex] = {
          ...part,
          text: appendEphemeralContext(part.text, contextBlock),
        }

        contentRecord.parts = nestedParts
        cloned[index] = {
          ...messageWithParts,
          content: contentRecord,
        } as Record<string, unknown>

        return cloned
      }
    }

    cloned[index] = {
      ...messageWithParts,
      parts: [{ type: "text", text: contextBlock.trim() }],
    } as Record<string, unknown>
    return cloned
  }

  return messages
}

function extractTextFromMessage(message: Record<string, unknown>): string {
  if (Array.isArray(message.parts)) {
    const text = message.parts
      .map((part) => {
        if (!part || typeof part !== "object") {
          return ""
        }

        return (part as { type?: string; text?: string }).type === "text"
          ? ((part as { text?: string }).text ?? "")
          : ""
      })
      .filter(Boolean)
      .join("\n")

    if (text) {
      return stripEphemeralContext(text)
    }
  }

  const content = message.content
  if (typeof content === "string") {
    return stripEphemeralContext(content)
  }

  if (content && typeof content === "object" && !Array.isArray(content)) {
    const record = content as Record<string, unknown>

    if (typeof record.content === "string") {
      return stripEphemeralContext(record.content)
    }

    const nestedParts = Array.isArray(record.parts)
      ? record.parts
      : Array.isArray(record.content)
        ? record.content
        : []

    const text = nestedParts
      .map((part) => {
        if (!part || typeof part !== "object") {
          return ""
        }

        return (part as { type?: string; text?: string }).type === "text"
          ? ((part as { text?: string }).text ?? "")
          : ""
      })
      .filter(Boolean)
      .join("\n")

    return stripEphemeralContext(text)
  }

  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (!part || typeof part !== "object") {
          return ""
        }

        return (part as { type?: string; text?: string }).type === "text"
          ? ((part as { text?: string }).text ?? "")
          : ""
      })
      .filter(Boolean)
      .join("\n")

    return stripEphemeralContext(text)
  }

  return ""
}

function getLastUserText(messages: MessageListInput): string {
  if (!Array.isArray(messages)) {
    return ""
  }

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (!message || typeof message !== "object") {
      continue
    }

    if ((message as { role?: unknown }).role !== "user") {
      continue
    }

    return extractTextFromMessage(message as Record<string, unknown>)
  }

  return ""
}

export async function POST(req: Request) {
  const userId = await getUserId()
  const body = (await req.json()) as ChatRequestBody
  const messages = body.messages
  const rawAgentId = typeof body.agentId === "string" ? body.agentId : undefined
  const chatId = typeof body.chatId === "string" ? body.chatId : undefined
  const projectId =
    typeof body.projectId === "string" ? body.projectId : undefined
  const requireApproval = body.requireApproval

  const selectedFilePath =
    typeof body.selectedFilePath === "string"
      ? body.selectedFilePath
      : undefined
  const selectedFileName =
    typeof body.selectedFileName === "string"
      ? body.selectedFileName
      : undefined
  const selectedFileKind =
    typeof body.selectedFileKind === "string"
      ? body.selectedFileKind
      : undefined
  const selectedFileMimeType =
    typeof body.selectedFileMimeType === "string"
      ? body.selectedFileMimeType
      : undefined
  const selectedFileSize =
    typeof body.selectedFileSize === "number"
      ? body.selectedFileSize
      : undefined
  const selectedFileModifiedAt =
    typeof body.selectedFileModifiedAt === "string"
      ? body.selectedFileModifiedAt
      : undefined

  const selectedFiles: SelectedFileInfo[] = Array.isArray(body.selectedFiles)
    ? (body.selectedFiles as SelectedFileInfo[]).filter(
        (f) => f && typeof f === "object" && typeof f.path === "string"
      )
    : []

  if (!rawAgentId) {
    return NextResponse.json({ error: "agentId is required" }, { status: 400 })
  }

  if (!isMastraAgentId(rawAgentId)) {
    return NextResponse.json({ error: "Invalid agentId" }, { status: 400 })
  }

  const agentId = rawAgentId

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

  if (!Array.isArray(messages)) {
    return NextResponse.json(
      { error: "messages is required and must be an array" },
      { status: 400 }
    )
  }

  const typedMessages = messages as MessageListInput
  const currentUserText = getLastUserText(typedMessages)
  const selectedFile: SelectedFileInfo = {
    path: selectedFilePath,
    name: selectedFileName,
    kind: selectedFileKind,
    mimeType: selectedFileMimeType,
    size: selectedFileSize,
    modifiedAt: selectedFileModifiedAt,
  }

  options.memory = {
    thread: chat.threadId,
    resource: userId,
  }

  const ctx = await createProjectContext(userId, projectId)
  if (!ctx) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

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

  const sessionMetrics = createSessionMetrics(agentId)
  let completedFinalPaths: string[] = []

  const previousExecutionState = await loadChatExecutionState(chatId)
  const resolvedTurnContext = resolveTurnContext({
    chatId,
    userText: currentUserText,
    selectedFile,
    selectedFiles,
    previousState: previousExecutionState,
  })
  applyTurnExecutionContext(ctx.requestContext, {
    lineId: resolvedTurnContext.lineId,
    executionMode: resolvedTurnContext.executionMode,
    defaultOutputFolder: resolvedTurnContext.defaultOutputFolder,
  })
  options.requestContext = ctx.requestContext
  let executionState: Awaited<
    ReturnType<typeof persistResolvedChatExecutionState>
  > | null = await persistResolvedChatExecutionState({
    chatId,
    projectId,
    lineId: resolvedTurnContext.lineId,
    originalInputPaths: resolvedTurnContext.originalInputPaths,
    resolvedBasePaths: resolvedTurnContext.resolvedBasePaths,
    executionMode: resolvedTurnContext.executionMode,
    jobKind: resolvedTurnContext.jobKind,
    previousState: previousExecutionState,
  })

  // --- Stream with abort signal, optional tool approval, and observability ---
  const enrichedMessages = enrichMessagesWithExecutionContext(
    typedMessages,
    resolvedTurnContext.ephemeralContextBlock
  ) as MessageListInput

  const streamResult = await runAgentStream({
    userId,
    projectId,
    chatId,
    runId,
    agent,
    messages: enrichedMessages,
    timeoutMs: 60_000,
    retries: 1,
    concurrencyKey: `agent-stream:${chatId}`,
    options: {
      ...options,
      runId,
      abortSignal: controller.signal,
      ...(shouldRequireApproval && {
        requireToolApproval: true,
        toolCallConcurrency: 1,
      }),
      onStepFinish: (event: unknown) => {
        handleSessionStep({
          metrics: sessionMetrics,
          event,
          userId,
          projectId,
          chatId,
          runId,
        })
      },
      onFinish: (event: unknown) => {
        completedFinalPaths = collectCompletionArtifacts({
          metrics: sessionMetrics,
          event,
          runId,
        })

        logSessionSummary({
          metrics: sessionMetrics,
          userId,
          projectId,
          chatId,
          runId,
        })
      },
      onAbort: () => {
        console.log(`[${agentId}] stream:aborted`, { chatId, runId })

        logSessionSummary({
          metrics: sessionMetrics,
          userId,
          projectId,
          chatId,
          runId,
        })
      },
    },
  })

  if (!streamResult.success || !streamResult.data) {
    activeStreams.delete(chatId)

    logError({
      userId,
      projectId,
      chatId,
      runId,
      agentName: agentId,
      errorType: "stream_start_failed",
      errorMessage: streamResult.message ?? "Unknown error starting stream",
    })

    return NextResponse.json(
      {
        error: "Failed to start agent stream",
        details: streamResult.message,
      },
      { status: 500 }
    )
  }

  const stream = streamResult.data as StreamLike

  const originalMessages = typedMessages as Parameters<
    typeof import("ai").createUIMessageStream
  >[0]["originalMessages"]

  return createMastraStreamResponse({
    stream,
    agentId,
    chatId,
    runId,
    originalMessages,
    onStreamError: (error) => {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[${agentId}] stream:error`, {
        chatId,
        runId,
        error: message,
      })

      logError({
        userId,
        projectId,
        chatId,
        runId,
        agentName: agentId,
        errorType: "stream_error",
        errorMessage: message,
        errorStack: error instanceof Error ? error.stack : undefined,
      })

      return "The agent stream failed. Please retry."
    },
    onSuspended: async (suspendPayloadRaw) => {
      const { toolCallId, toolName, suspendPayload } =
        parseSuspendPayload(suspendPayloadRaw)
      const { policyAction, riskLevel } = await persistPendingToolApproval({
        chatId,
        projectId,
        userId,
        runId: stream.runId,
        toolCallId,
        toolName,
        agentId,
        basePolicy,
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
    },
    onCompleted: async () => {
      try {
        executionState = await finalizeChatExecutionState({
          state: executionState,
          chatId,
          projectId,
          executionMode: resolvedTurnContext.executionMode,
          finalPaths: completedFinalPaths,
          lastAgentId: agentId,
          lastToolIds: [...sessionMetrics.usedToolIds],
        })
      } catch (error) {
        console.warn("[chat] failed to finalize execution state", {
          chatId,
          runId,
          error,
        })
      }
    },
    onBridgeError: async ({ error, writer }) => {
      try {
        const message = error instanceof Error ? error.message : String(error)

        console.error(`[${agentId}] stream:bridge_error`, {
          chatId,
          runId,
          error: message,
        })

        logError({
          userId,
          projectId,
          chatId,
          runId,
          agentName: agentId,
          errorType: "stream_bridge_error",
          errorMessage: message,
          errorStack: error instanceof Error ? error.stack : undefined,
        })

        try {
          const bridgeErrorId = `bridge-error-${runId}`
          await writer.write({
            type: "text-start",
            id: bridgeErrorId,
          } as Parameters<typeof writer.write>[0])
          await writer.write({
            type: "text-delta",
            id: bridgeErrorId,
            delta:
              "The live stream disconnected before the UI finished rendering. Reload the chat if the final response is missing.",
          } as Parameters<typeof writer.write>[0])
          await writer.write({
            type: "text-end",
            id: bridgeErrorId,
          } as Parameters<typeof writer.write>[0])
        } catch (writerError) {
          console.warn("[chat] failed to write bridge error message", {
            chatId,
            runId,
            writerError,
          })
        }
      } catch (bridgeError) {
        console.warn("[chat] failed to handle bridge error", {
          chatId,
          runId,
          bridgeError,
        })
      }
    },
    onFinally: async ({ streamBridgeFailed }) => {
      if (streamBridgeFailed && executionState) {
        try {
          executionState = await finalizeChatExecutionState({
            state: executionState,
            chatId,
            projectId,
            executionMode: resolvedTurnContext.executionMode,
            finalPaths: completedFinalPaths,
            lastAgentId: agentId,
            lastToolIds: [...sessionMetrics.usedToolIds],
          })
        } catch (error) {
          console.warn(
            "[chat] failed to finalize execution state after bridge error",
            {
              chatId,
              runId,
              error,
            }
          )
        }
      }

      activeStreams.delete(chatId)
    },
  })
}
