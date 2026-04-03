import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import type { MessageListInput } from "@mastra/core/agent/message-list"
import { getUserId } from "@/lib/auth"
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

type SelectedFileInfo = {
  path?: string
  name?: string
  kind?: string
  mimeType?: string
  size?: number
  modifiedAt?: string
}

function buildFileContextBlock(file: SelectedFileInfo): string | null {
  const filePath = typeof file.path === "string" ? file.path.trim() : ""
  if (!filePath) return null

  const fileName =
    (typeof file.name === "string" ? file.name.trim() : "") ||
    filePath.split("/").pop() ||
    filePath
  const fileKind =
    (typeof file.kind === "string" ? file.kind.trim() : "") || "file"
  const fileMimeType =
    typeof file.mimeType === "string" ? file.mimeType.trim() : ""
  const fileSize =
    typeof file.size === "number" && Number.isFinite(file.size)
      ? file.size
      : undefined
  const fileModifiedAt =
    typeof file.modifiedAt === "string" ? file.modifiedAt.trim() : ""

  const lines = [
    `- Path: ${filePath}`,
    `- Name: ${fileName}`,
    `- Kind: ${fileKind}`,
  ]

  if (fileMimeType) lines.push(`- MIME: ${fileMimeType}`)
  if (typeof fileSize === "number") lines.push(`- Size (bytes): ${fileSize}`)
  if (fileModifiedAt) lines.push(`- Last modified: ${fileModifiedAt}`)

  return lines.join("\n")
}

function enrichMessagesWithSelectedFile(
  messages: unknown,
  selectedFile: SelectedFileInfo,
  selectedFiles?: SelectedFileInfo[]
): unknown {
  if (!Array.isArray(messages)) {
    return messages
  }

  // Build context block from multiple files or fall back to single file
  const filesToProcess: SelectedFileInfo[] =
    Array.isArray(selectedFiles) && selectedFiles.length > 0
      ? selectedFiles
      : [selectedFile]

  const fileBlocks = filesToProcess
    .map((file) => buildFileContextBlock(file))
    .filter((block): block is string => block !== null)

  if (fileBlocks.length === 0) {
    return messages
  }

  const contextLines: string[] = []
  if (fileBlocks.length === 1) {
    contextLines.push("Selected file context:")
    contextLines.push(fileBlocks[0])
    contextLines.push(
      "Work on this response using this file as the main target.",
      "Use this exact path when calling tools and do not invent new paths."
    )
  } else {
    contextLines.push(`Context for the ${fileBlocks.length} selected files:`)
    fileBlocks.forEach((block, index) => {
      contextLines.push(`\nFile ${index + 1}:`)
      contextLines.push(block)
    })
    contextLines.push(
      "\nWork on this response using these files as the main targets.",
      "Use these exact paths when calling tools and do not invent new paths."
    )
  }

  const contextBlock = `\n\n${contextLines.join("\n")}`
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
          text: `${part.text}${contextBlock}`,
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
        content: `${messageWithParts.content}${contextBlock}`,
      } as Record<string, unknown>
      return cloned
    }

    cloned[index] = {
      ...messageWithParts,
      parts: [{ type: "text", text: contextBlock.trim() }],
    } as Record<string, unknown>
    return cloned
  }

  return messages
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
  const enrichedMessages = enrichMessagesWithSelectedFile(
    typedMessages,
    {
      path: selectedFilePath,
      name: selectedFileName,
      kind: selectedFileKind,
      mimeType: selectedFileMimeType,
      size: selectedFileSize,
      modifiedAt: selectedFileModifiedAt,
    },
    selectedFiles
  ) as MessageListInput

  const streamResult = await executeWithPolicy<unknown>({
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
      return "The agent stream failed. Please retry."
    },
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
