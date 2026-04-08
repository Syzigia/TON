import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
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
import {
  createChatToolApproval,
  expirePendingApprovalsForChat,
  getChat,
} from "@/src/mastra/db"
import {
  finalizeChatExecutionState,
  loadChatExecutionState,
  persistResolvedChatExecutionState,
} from "@/src/mastra/chat/chat-execution-state"
import {
  resolveTurnContext,
  type SelectedFileInfo,
} from "@/src/mastra/chat/resolve-turn-context"
import { extractFinalArtifactsFromSteps } from "@/src/mastra/chat/extract-final-artifacts"
import {
  classifyToolRisk,
  getToolPolicyForAgent,
  resolvePolicyActionForTool,
} from "@/src/mastra/agents/tool-policy"
import { getRecentFinalOutputPaths } from "@/src/mastra/agents/coordinator/orchestration"
import { executeWithPolicy } from "@/src/mastra/agents/tool-execution"
import { getMutableToolIds } from "@/src/mastra/tools/tool-semantics"
import { NextResponse } from "next/server"
import { activeStreams } from "./state"
import {
  logApiUsage,
  logSession,
  logError,
} from "@/src/mastra/lib/usage-logger"
import { requestStore } from "@/src/mastra/lib/request-store"
import { sanitizeStreamForAISdk } from "@/src/mastra/lib/safe-ai-sdk-stream"
import { applyTurnExecutionContext } from "@/src/mastra/workspace/context"

type StreamLike = Parameters<typeof toAISdkStream>[0] & {
  runId: string
  finishReason: Promise<string | undefined>
  suspendPayload: Promise<unknown>
}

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

const AGENT_MODEL_MAP: Record<string, string> = {
  coordinatorAgent: "gpt-5.3-chat",
  productionAgent: "gpt-5.4-nano",
  photosAgent: "gpt-5.4-mini",
  pdfAgent: "gpt-5.4-nano",
  audioVideoAgent: "gpt-5.4-mini",
  creativeAgent: "gpt-5.4-mini",
}

const FILE_OPERATION_TOOLS = new Set(getMutableToolIds())

const enabledAgents = new Set<MastraAgentId>([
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

  const sessionStart = Date.now()
  const sessionAgents = new Set<string>([agentId])
  let sessionTotalOps = 0
  let sessionTotalInputTokens = 0
  let sessionTotalOutputTokens = 0
  const usedToolIds = new Set<string>()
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

  const streamResult = await requestStore.run(
    { userId, projectId: projectId!, chatId: chatId!, runId },
    () =>
      executeWithPolicy<unknown>({
        run: () =>
          agent.stream(enrichedMessages, {
            ...options,
            runId,
            abortSignal: controller.signal,
            ...(shouldRequireApproval && {
              requireToolApproval: true,
              toolCallConcurrency: 1,
            }),
            onStepFinish: (event: unknown) => {
              const parsed = asStepEvent(event)
              const toolCalls = parsed.toolCalls
              const toolNames = toolCalls
                ?.map((tc) => tc.toolName)
                .filter((name): name is string => typeof name === "string")
              const firstToolCallId = toolCalls?.[0]?.toolCallId
              const joinedNames = toolNames?.join(", ")

              if (joinedNames) {
                console.log(`[${agentId}] step:finish`, {
                  runId,
                  toolCallId: firstToolCallId,
                  tools: joinedNames,
                  usage: parsed.usage,
                })

                sessionTotalOps += toolNames!.length
                for (const tn of toolNames!) {
                  usedToolIds.add(tn)
                  if (FILE_OPERATION_TOOLS.has(tn)) {
                    sessionAgents.add(agentId)
                  }
                }
              }

              const usage = parsed.usage as
                | Record<string, number | undefined>
                | undefined

              if (usage) {
                const inputTokens =
                  usage.inputTokens ??
                  usage.promptTokens ??
                  usage.prompt_tokens ??
                  0
                const outputTokens =
                  usage.outputTokens ??
                  usage.completionTokens ??
                  usage.completion_tokens ??
                  0
                const cachedTokens =
                  usage.cachedInputTokens ??
                  usage.cachedTokens ??
                  usage.cached_tokens ??
                  0

                sessionTotalInputTokens += inputTokens
                sessionTotalOutputTokens += outputTokens

                const stepStart = sessionStart
                const stepDuration = Date.now() - stepStart

                logApiUsage({
                  userId,
                  projectId,
                  chatId,
                  runId,
                  agentName: agentId,
                  toolName: joinedNames ?? undefined,
                  modelUsed: AGENT_MODEL_MAP[agentId] ?? "unknown",
                  inputTokens,
                  outputTokens,
                  cachedTokens,
                  durationMs: stepDuration,
                })
              }
            },
            onFinish: (event: unknown) => {
              const parsed = asFinishEvent(event)
              const extracted = extractFinalArtifactsFromSteps(parsed.steps)
              const orchestrationFinalPaths = getRecentFinalOutputPaths(runId)

              completedFinalPaths =
                orchestrationFinalPaths.length > 0
                  ? orchestrationFinalPaths
                  : extracted.artifacts.finalPaths.length > 0
                    ? extracted.artifacts.finalPaths
                    : extracted.artifacts.displayPaths

              for (const toolId of extracted.toolIds) {
                usedToolIds.add(toolId)
              }

              console.log(`[${agentId}] stream:finish`, {
                chatId,
                runId,
                totalUsage: parsed.totalUsage,
                steps: parsed.steps?.length,
              })

              const totalUsage = parsed.totalUsage as
                | Record<string, number | undefined>
                | undefined

              if (totalUsage) {
                const finishInput =
                  totalUsage.inputTokens ?? totalUsage.promptTokens ?? 0
                const finishOutput =
                  totalUsage.outputTokens ?? totalUsage.completionTokens ?? 0

                // Use totalUsage if it's larger (it includes sub-agent tokens)
                if (finishInput > sessionTotalInputTokens) {
                  sessionTotalInputTokens = finishInput
                }
                if (finishOutput > sessionTotalOutputTokens) {
                  sessionTotalOutputTokens = finishOutput
                }
              }

              logSession({
                userId,
                projectId,
                chatId: chatId!,
                runId,
                agentsUsed: [...sessionAgents],
                totalOperations: sessionTotalOps,
                totalInputTokens: sessionTotalInputTokens,
                totalOutputTokens: sessionTotalOutputTokens,
                sessionDurationMs: Date.now() - sessionStart,
              })
            },
            onAbort: () => {
              console.log(`[${agentId}] stream:aborted`, { chatId, runId })

              logSession({
                userId,
                projectId,
                chatId: chatId!,
                runId,
                agentsUsed: [...sessionAgents],
                totalOperations: sessionTotalOps,
                totalInputTokens: sessionTotalInputTokens,
                totalOutputTokens: sessionTotalOutputTokens,
                sessionDurationMs: Date.now() - sessionStart,
              })
            },
          }),
        options: {
          timeoutMs: 60_000,
          retries: 1,
          concurrencyKey: `agent-stream:${chatId}`,
        },
      })
  )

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

  const safeStream = sanitizeStreamForAISdk(stream, {
    agentId,
    chatId,
    runId,
  })
  const sdkStream = toAISdkStream(safeStream, { from: "agent" })
  const reader = sdkStream.getReader()
  const originalMessages = typedMessages as Parameters<
    typeof createUIMessageStream
  >[0]["originalMessages"]

  const uiMessageStream = createUIMessageStream({
    originalMessages,
    onError: (error) => {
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
    execute: async ({ writer }) => {
      let streamBridgeFailed = false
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
        } else {
          try {
            executionState = await finalizeChatExecutionState({
              state: executionState,
              chatId,
              projectId,
              executionMode: resolvedTurnContext.executionMode,
              finalPaths: completedFinalPaths,
              lastAgentId: agentId,
              lastToolIds: [...usedToolIds],
            })
          } catch (error) {
            console.warn("[chat] failed to finalize execution state", {
              chatId,
              runId,
              error,
            })
          }
        }
      } catch (error) {
        streamBridgeFailed = true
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
      } finally {
        if (streamBridgeFailed && executionState) {
          try {
            executionState = await finalizeChatExecutionState({
              state: executionState,
              chatId,
              projectId,
              executionMode: resolvedTurnContext.executionMode,
              finalPaths: completedFinalPaths,
              lastAgentId: agentId,
              lastToolIds: [...usedToolIds],
            })
          } catch (error) {
            console.warn("[chat] failed to finalize execution state after bridge error", {
              chatId,
              runId,
              error,
            })
          }
        }

        activeStreams.delete(chatId)
      }
    },
  })

  return createUIMessageStreamResponse({
    stream: uiMessageStream,
  })
}
