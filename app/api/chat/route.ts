import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"
import type { MastraModelOutput } from "@mastra/core/stream"
import { getUserId } from "@/lib/auth"
import { createProjectContext, getMastraInstance } from "@/lib/mastra"
import { getChat } from "@/src/mastra/db"
import { NextResponse } from "next/server"

export const maxDuration = 300

const enabledAgents = new Set([
  "coordinatorAgent",
  "productionAgent",
  "photosAgent",
])

type AgentLike = {
  stream: (
    messages: unknown,
    options: Record<string, unknown>
  ) => Promise<MastraModelOutput<unknown>>
}

type MastraLike = {
  getAgent: (agentId: string) => AgentLike | undefined
}

type ChatRequestBody = {
  messages?: unknown
  agentId?: unknown
  chatId?: unknown
  projectId?: unknown
  selectedFilePath?: unknown
  selectedFileName?: unknown
  selectedFileKind?: unknown
  selectedFileMimeType?: unknown
  selectedFileSize?: unknown
  selectedFileModifiedAt?: unknown
}

function enrichMessagesWithSelectedFile(
  messages: unknown,
  selectedFile: {
    path?: string
    name?: string
    kind?: string
    mimeType?: string
    size?: number
    modifiedAt?: string
  }
) {
  if (!Array.isArray(messages)) {
    return messages
  }

  const selectedPath = selectedFile.path?.trim()
  if (!selectedPath) {
    return messages
  }

  const selectedName =
    selectedFile.name?.trim() || selectedPath.split("/").pop()
  const selectedKind = selectedFile.kind?.trim() || "archivo"
  const selectedMimeType = selectedFile.mimeType?.trim()
  const selectedSize =
    typeof selectedFile.size === "number" && Number.isFinite(selectedFile.size)
      ? selectedFile.size
      : undefined
  const selectedModifiedAt = selectedFile.modifiedAt?.trim()

  const contextLines = [
    "Contexto del archivo seleccionado:",
    `- Ruta: ${selectedPath}`,
    `- Nombre: ${selectedName}`,
    `- Tipo: ${selectedKind}`,
  ]

  if (selectedMimeType) {
    contextLines.push(`- MIME: ${selectedMimeType}`)
  }
  if (typeof selectedSize === "number") {
    contextLines.push(`- Tamaño (bytes): ${selectedSize}`)
  }
  if (selectedModifiedAt) {
    contextLines.push(`- Última modificación: ${selectedModifiedAt}`)
  }

  contextLines.push(
    "Trabaja esta respuesta tomando este archivo como objetivo principal.",
    "Usa esta ruta exacta al llamar tools y no inventes rutas nuevas."
  )

  const contextBlock = `\n\n${contextLines.join("\n")}`

  const cloned = [...messages]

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
        }

        return cloned
      }

      parts.push({
        type: "text",
        text: contextBlock.trim(),
      })

      cloned[index] = {
        ...messageWithParts,
        parts,
      }

      return cloned
    }

    if (typeof messageWithParts.content === "string") {
      cloned[index] = {
        ...messageWithParts,
        content: `${messageWithParts.content}${contextBlock}`,
      }
      return cloned
    }

    cloned[index] = {
      ...messageWithParts,
      parts: [{ type: "text", text: contextBlock.trim() }],
    }
    return cloned
  }

  return messages
}

export async function POST(req: Request) {
  const userId = await getUserId()
  const body = (await req.json()) as ChatRequestBody
  const { messages, agentId, chatId, projectId } = body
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

  if (typeof agentId !== "string" || !agentId) {
    return NextResponse.json({ error: "agentId is required" }, { status: 400 })
  }

  if (typeof projectId !== "string" || !projectId) {
    return NextResponse.json(
      { error: "projectId is required. Select a project before chatting." },
      { status: 400 }
    )
  }

  if (typeof chatId !== "string" || !chatId) {
    return NextResponse.json(
      {
        error:
          "chatId is required. Select or create a chat before sending messages.",
      },
      { status: 400 }
    )
  }

  if (!Array.isArray(messages)) {
    return NextResponse.json(
      { error: "messages is required and must be an array" },
      { status: 400 }
    )
  }

  if (!enabledAgents.has(agentId)) {
    return NextResponse.json(
      {
        error:
          "Agent not enabled. Available: coordinatorAgent, productionAgent, photosAgent.",
      },
      { status: 400 }
    )
  }

  const mastraInstance = (await getMastraInstance()) as MastraLike
  const agent = mastraInstance.getAgent(agentId)
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 })
  }

  // Build execution options
  const options: Record<string, unknown> = {}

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

  const enrichedMessages = enrichMessagesWithSelectedFile(messages, {
    path: selectedFilePath,
    name: selectedFileName,
    kind: selectedFileKind,
    mimeType: selectedFileMimeType,
    size: selectedFileSize,
    modifiedAt: selectedFileModifiedAt,
  })

  const stream = await agent.stream(enrichedMessages, options)

  const sdkStream = toAISdkStream(stream, { from: "agent" })
  const reader = sdkStream.getReader()

  const originalMessages = messages as Parameters<
    typeof createUIMessageStream
  >[0]["originalMessages"]

  const uiMessageStream = createUIMessageStream({
    originalMessages,
    execute: async ({ writer }) => {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        await writer.write(value as Parameters<typeof writer.write>[0])
      }
    },
  })

  return createUIMessageStreamResponse({
    stream: uiMessageStream,
  })
}
