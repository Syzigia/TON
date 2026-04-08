import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import { getUserId } from "@/lib/auth"
import {
  createProjectContext,
  getMastraInstance,
  isMastraAgentId,
} from "@/lib/mastra"
import {
  createChatToolApproval,
  expirePendingApprovalsForChat,
  getChat,
  getChatToolApprovalByRunAndToolForUser,
  getLatestChatToolApprovalByRun,
  getProject,
  markExpiredApprovals,
  resolveChatToolApproval,
} from "@/src/mastra/db"
import {
  finalizeChatExecutionState,
  loadChatExecutionState,
} from "@/src/mastra/chat/chat-execution-state"
import { extractFinalArtifactsFromSteps } from "@/src/mastra/chat/extract-final-artifacts"
import {
  classifyToolRisk,
  getToolPolicyForAgent,
  resolvePolicyActionForTool,
} from "@/src/mastra/agents/tool-policy"
import { getRecentFinalOutputPaths } from "@/src/mastra/agents/coordinator/orchestration"
import { executeWithPolicy } from "@/src/mastra/agents/tool-execution"
import { NextResponse } from "next/server"
import { activeStreams } from "../state"
import { requestStore } from "@/src/mastra/lib/request-store"
import { sanitizeStreamForAISdk } from "@/src/mastra/lib/safe-ai-sdk-stream"
import {
  applyTurnExecutionContext,
  buildTurnDefaultOutputFolder,
} from "@/src/mastra/workspace/context"
import type { ToolExecutionMode } from "@/src/mastra/tools/tool-semantics"

type StreamLike = Parameters<typeof toAISdkStream>[0] & {
  runId: string
  finishReason: Promise<string | undefined>
  suspendPayload: Promise<unknown>
}

export const maxDuration = 300
const APPROVAL_TTL_MINUTES = 30
const TOOL_EXECUTION_MODES: ToolExecutionMode[] = [
  "transform",
  "variants",
  "analysis",
  "research",
]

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
  const userId = await getUserId() // ensure authenticated

  const body = await req.json()
  const { chatId, runId, toolCallId, decision } = body as {
    chatId: string
    runId?: string
    toolCallId?: string
    decision: "approve" | "decline"
  }

  if (!chatId || !runId || !toolCallId || !decision) {
    return NextResponse.json(
      { error: "chatId, runId, toolCallId and decision are required" },
      { status: 400 }
    )
  }

  if (decision !== "approve" && decision !== "decline") {
    return NextResponse.json(
      { error: "decision must be 'approve' or 'decline'" },
      { status: 400 }
    )
  }

  const chat = await getChat(chatId)
  if (!chat) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  const project = await getProject(chat.projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  const ctx = await createProjectContext(userId, project.id)
  if (!ctx) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  await markExpiredApprovals()

  const approval = await getChatToolApprovalByRunAndToolForUser({
    runId,
    toolCallId,
    userId,
  })

  if (!approval || approval.chatId !== chatId) {
    const existingResolved = await getLatestChatToolApprovalByRun({
      runId,
      userId,
    })

    if (existingResolved) {
      return NextResponse.json({
        alreadyResolved: true,
        status: existingResolved.status,
        runId: existingResolved.runId,
      })
    }

    return NextResponse.json(
      { error: "No pending approval for this chat" },
      { status: 404 }
    )
  }

  if (approval.toolCallId && approval.toolCallId !== toolCallId) {
    return NextResponse.json(
      {
        error: "toolCallId does not match the pending approval",
        expectedToolCallId: approval.toolCallId,
      },
      { status: 409 }
    )
  }

  const now = new Date()
  if (new Date(approval.expiresAt) <= now) {
    await resolveChatToolApproval({ id: approval.id, toStatus: "expired" })
    return NextResponse.json(
      { error: "Approval expired. Please retry your message." },
      { status: 409 }
    )
  }

  const resolved = await resolveChatToolApproval({
    id: approval.id,
    toStatus: decision === "approve" ? "approved" : "declined",
  })

  if (!resolved) {
    const alreadyResolved = await getLatestChatToolApprovalByRun({
      runId,
      userId,
    })
    return NextResponse.json({
      alreadyResolved: true,
      status: alreadyResolved?.status ?? "unknown",
      runId,
    })
  }

  const mastraInstance = await getMastraInstance()
  if (!isMastraAgentId(resolved.agentId)) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 })
  }
  const resolvedAgentId = resolved.agentId
  const agent = mastraInstance.getAgent(resolvedAgentId)
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 })
  }

  // Abort any leftover stream, create new controller for the resumed stream
  const prev = activeStreams.get(chatId)
  if (prev) prev.abort()

  const controller = new AbortController()
  activeStreams.set(chatId, controller)

  const effectiveToolCallId = resolved.toolCallId || toolCallId
  const basePolicy = getToolPolicyForAgent({
    agentId: resolved.agentId,
    requireApproval: resolved.requireApproval,
  })
  const shouldRequireApproval =
    resolved.requireApproval || basePolicy.action === "ask"
  const usedToolIds = new Set<string>()
  let completedFinalPaths: string[] = []
  let executionState = await loadChatExecutionState(chatId)
  const persistedMode = executionState?.lastMode

  if (
    executionState?.lineId &&
    typeof persistedMode === "string" &&
    TOOL_EXECUTION_MODES.includes(persistedMode as ToolExecutionMode)
  ) {
    applyTurnExecutionContext(ctx.requestContext, {
      lineId: executionState.lineId,
      executionMode: persistedMode as ToolExecutionMode,
      defaultOutputFolder: buildTurnDefaultOutputFolder({
        lineId: executionState.lineId,
        executionMode: persistedMode as ToolExecutionMode,
        originalInputPaths: executionState.originalInputPaths,
      }),
    })
  }

  const resumeOptions = {
    memory: {
      thread: chat.threadId,
      resource: userId,
    },
    requestContext: ctx.requestContext,
    runId: resolved.runId,
    ...(effectiveToolCallId ? { toolCallId: effectiveToolCallId } : undefined),
    abortSignal: controller.signal,
    ...(shouldRequireApproval && {
      requireToolApproval: true,
      toolCallConcurrency: 1,
    }),
  }

  // Resume execution: approve runs the tool, decline skips it
  const streamResult = await requestStore.run(
    {
      userId,
      projectId: project.id,
      chatId,
      runId: resolved.runId,
    },
    () =>
      executeWithPolicy<unknown>({
        run: () =>
          decision === "approve"
            ? agent.approveToolCall({
                ...resumeOptions,
                onStepFinish: (event: unknown) => {
                  const toolCalls = (event as { toolCalls?: unknown[] })
                    .toolCalls
                  if (!Array.isArray(toolCalls)) {
                    return
                  }

                  for (const toolCall of toolCalls) {
                    const toolName =
                      toolCall &&
                      typeof toolCall === "object" &&
                      typeof (toolCall as { toolName?: unknown }).toolName ===
                        "string"
                        ? ((toolCall as { toolName: string }).toolName as string)
                        : ""
                    if (toolName) {
                      usedToolIds.add(toolName)
                    }
                  }
                },
                onFinish: (event: unknown) => {
                  const parsed = event as { steps?: unknown[] }
                  const extracted = extractFinalArtifactsFromSteps(parsed.steps)
                  const orchestrationFinalPaths =
                    getRecentFinalOutputPaths(resolved.runId)

                  completedFinalPaths =
                    orchestrationFinalPaths.length > 0
                      ? orchestrationFinalPaths
                      : extracted.artifacts.finalPaths.length > 0
                        ? extracted.artifacts.finalPaths
                        : extracted.artifacts.displayPaths

                  for (const toolId of extracted.toolIds) {
                    usedToolIds.add(toolId)
                  }
                },
              })
            : agent.declineToolCall({
                ...resumeOptions,
                onStepFinish: (event: unknown) => {
                  const toolCalls = (event as { toolCalls?: unknown[] })
                    .toolCalls
                  if (!Array.isArray(toolCalls)) {
                    return
                  }

                  for (const toolCall of toolCalls) {
                    const toolName =
                      toolCall &&
                      typeof toolCall === "object" &&
                      typeof (toolCall as { toolName?: unknown }).toolName ===
                        "string"
                        ? ((toolCall as { toolName: string }).toolName as string)
                        : ""
                    if (toolName) {
                      usedToolIds.add(toolName)
                    }
                  }
                },
                onFinish: (event: unknown) => {
                  const parsed = event as { steps?: unknown[] }
                  const extracted = extractFinalArtifactsFromSteps(parsed.steps)
                  const orchestrationFinalPaths =
                    getRecentFinalOutputPaths(resolved.runId)

                  completedFinalPaths =
                    orchestrationFinalPaths.length > 0
                      ? orchestrationFinalPaths
                      : extracted.artifacts.finalPaths.length > 0
                        ? extracted.artifacts.finalPaths
                        : extracted.artifacts.displayPaths

                  for (const toolId of extracted.toolIds) {
                    usedToolIds.add(toolId)
                  }
                },
              }),
        options: {
          timeoutMs: 45_000,
          retries: 1,
          concurrencyKey: `agent-approval:${chatId}`,
        },
      })
  )

  if (!streamResult.success || !streamResult.data) {
    activeStreams.delete(chatId)
    return NextResponse.json(
      {
        error: "Failed to resume stream",
        details: streamResult.message,
      },
      { status: 500 }
    )
  }

  const stream = streamResult.data as StreamLike

  console.log(`[${resolved.agentId}] approval:${decision}`, {
    chatId,
    runId: resolved.runId,
    toolCallId: effectiveToolCallId,
  })

  const safeStream = sanitizeStreamForAISdk(stream, {
    agentId: resolved.agentId,
    chatId,
    runId: resolved.runId,
  })
  const sdkStream = toAISdkStream(safeStream, { from: "agent" })
  const reader = sdkStream.getReader()

  const uiMessageStream = createUIMessageStream({
    onError: (error) => {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[${resolved.agentId}] approval:stream:error`, {
        chatId,
        runId: resolved.runId,
        toolCallId: effectiveToolCallId,
        error: message,
      })
      return "The resumed agent stream failed. Please retry."
    },
    execute: async ({ writer }) => {
      let streamBridgeFailed = false
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value as Parameters<typeof writer.write>[0])
        }

        // Agent may suspend again if there are more tool calls pending approval
        const finishReason = await stream.finishReason
        if (finishReason === "suspended") {
          const suspendPayload = await stream.suspendPayload
          const {
            toolCallId: suspendedToolCallId,
            toolName,
            suspendPayload: serializedSuspendPayload,
          } = parseSuspendPayload(suspendPayload)
          const policyAction = resolvePolicyActionForTool({
            toolName,
            basePolicy,
          })
          const riskLevel = classifyToolRisk(toolName)

          await expirePendingApprovalsForChat(chatId)
          await createChatToolApproval({
            chatId,
            projectId: project.id,
            userId,
            runId: stream.runId,
            toolCallId: suspendedToolCallId,
            toolName,
            agentId: resolved.agentId,
            riskLevel,
            policyAction,
            suspendPayload: serializedSuspendPayload,
            requireApproval: shouldRequireApproval,
            ttlMinutes: APPROVAL_TTL_MINUTES,
          })

          console.log(`[${resolved.agentId}] approval:pending`, {
            chatId,
            runId: stream.runId,
            toolCallId: suspendedToolCallId,
            toolName,
            riskLevel,
            policyAction,
          })
        } else {
          try {
            executionState = await finalizeChatExecutionState({
              state: executionState,
              chatId,
              projectId: project.id,
              executionMode:
                executionState?.lastMode === "variants" ||
                executionState?.lastMode === "analysis" ||
                executionState?.lastMode === "research"
                  ? executionState.lastMode
                  : "transform",
              finalPaths: completedFinalPaths,
              lastAgentId: resolved.agentId,
              lastToolIds: [...usedToolIds],
            })
          } catch (error) {
            console.warn("[chat/approve] failed to finalize execution state", {
              chatId,
              runId: resolved.runId,
              error,
            })
          }
        }
      } catch (error) {
        streamBridgeFailed = true
        const message = error instanceof Error ? error.message : String(error)

        console.error(`[${resolved.agentId}] approval:stream:bridge_error`, {
          chatId,
          runId: resolved.runId,
          toolCallId: effectiveToolCallId,
          error: message,
        })

        try {
          const bridgeErrorId = `approve-bridge-error-${resolved.runId}`
          await writer.write({
            type: "text-start",
            id: bridgeErrorId,
          } as Parameters<typeof writer.write>[0])
          await writer.write({
            type: "text-delta",
            id: bridgeErrorId,
            delta:
              "The resumed live stream disconnected before the UI finished rendering. Reload the chat if the final response is missing.",
          } as Parameters<typeof writer.write>[0])
          await writer.write({
            type: "text-end",
            id: bridgeErrorId,
          } as Parameters<typeof writer.write>[0])
        } catch (writerError) {
          console.warn("[chat/approve] failed to write bridge error message", {
            chatId,
            runId: resolved.runId,
            writerError,
          })
        }
      } finally {
        if (streamBridgeFailed && executionState) {
          try {
            executionState = await finalizeChatExecutionState({
              state: executionState,
              chatId,
              projectId: project.id,
              executionMode:
                executionState.lastMode === "variants" ||
                executionState.lastMode === "analysis" ||
                executionState.lastMode === "research"
                  ? executionState.lastMode
                  : "transform",
              finalPaths: completedFinalPaths,
              lastAgentId: resolved.agentId,
              lastToolIds: [...usedToolIds],
            })
          } catch (error) {
            console.warn(
              "[chat/approve] failed to finalize execution state after bridge error",
              {
                chatId,
                runId: resolved.runId,
                error,
              }
            )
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
