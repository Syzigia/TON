import { getUserId } from "@/lib/auth"
import {
  createProjectContext,
  getMastraInstance,
  isMastraAgentId,
} from "@/lib/mastra"
import {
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
import {
  getToolPolicyForAgent,
} from "@/src/mastra/agents/tool-policy"
import { NextResponse } from "next/server"
import { activeStreams } from "../state"
import {
  applyTurnExecutionContext,
  buildTurnDefaultOutputFolder,
} from "@/src/mastra/workspace/context"
import type { ToolExecutionMode } from "@/src/mastra/tools/tool-semantics"
import {
  createMastraStreamResponse,
  parseSuspendPayload,
  type StreamLike,
} from "@/src/mastra/chat/stream-runtime"
import { persistPendingToolApproval } from "@/src/mastra/chat/approval-service"
import { resumeAgentStream } from "@/src/mastra/chat/resume-agent-stream"
import {
  collectCompletionArtifacts,
  createSessionMetrics,
  handleSessionStep,
} from "@/src/mastra/chat/session-metrics"

export const maxDuration = 300
const APPROVAL_TTL_MINUTES = 30
const TOOL_EXECUTION_MODES: ToolExecutionMode[] = [
  "transform",
  "variants",
  "analysis",
  "research",
]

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
  const sessionMetrics = createSessionMetrics(resolved.agentId)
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

  const streamResult = await resumeAgentStream({
    userId,
    projectId: project.id,
    chatId,
    runId: resolved.runId,
    decision,
    agent,
    timeoutMs: 45_000,
    retries: 1,
    concurrencyKey: `agent-approval:${chatId}`,
    options: {
      ...resumeOptions,
      onStepFinish: (event: unknown) => {
        handleSessionStep({
          metrics: sessionMetrics,
          event,
          userId,
          projectId: project.id,
          chatId,
          runId: resolved.runId,
        })
      },
      onFinish: (event: unknown) => {
        completedFinalPaths = collectCompletionArtifacts({
          metrics: sessionMetrics,
          event,
          runId: resolved.runId,
        })
      },
    },
  })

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

  return createMastraStreamResponse({
    stream,
    agentId: resolved.agentId,
    chatId,
    runId: resolved.runId,
    onStreamError: (error) => {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[${resolved.agentId}] approval:stream:error`, {
        chatId,
        runId: resolved.runId,
        toolCallId: effectiveToolCallId,
        error: message,
      })
      return "The resumed agent stream failed. Please retry."
    },
    onSuspended: async (suspendPayload) => {
      const {
        toolCallId: suspendedToolCallId,
        toolName,
        suspendPayload: serializedSuspendPayload,
      } = parseSuspendPayload(suspendPayload)
      const { policyAction, riskLevel } = await persistPendingToolApproval({
        chatId,
        projectId: project.id,
        userId,
        runId: stream.runId,
        toolCallId: suspendedToolCallId,
        toolName,
        agentId: resolved.agentId,
        basePolicy,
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
    },
    onCompleted: async () => {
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
          lastToolIds: [...sessionMetrics.usedToolIds],
        })
      } catch (error) {
        console.warn("[chat/approve] failed to finalize execution state", {
          chatId,
          runId: resolved.runId,
          error,
        })
      }
    },
    onBridgeError: async ({ error, writer }) => {
      try {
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
      } catch (bridgeError) {
        console.warn("[chat/approve] failed to handle bridge error", {
          chatId,
          runId: resolved.runId,
          toolCallId: effectiveToolCallId,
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
            projectId: project.id,
            executionMode:
              executionState.lastMode === "variants" ||
              executionState.lastMode === "analysis" ||
              executionState.lastMode === "research"
                ? executionState.lastMode
                : "transform",
            finalPaths: completedFinalPaths,
            lastAgentId: resolved.agentId,
            lastToolIds: [...sessionMetrics.usedToolIds],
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
    },
  })
}
