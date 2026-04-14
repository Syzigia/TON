import { NextRequest, NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { filterVisibleAssistantParts } from "@/lib/internal-chat-feedback"
import { getChat, getProject } from "@/src/server/db"
import { sharedStore } from "@/src/mastra/memory"

type MessagePartLike = { type?: unknown; text?: unknown }

function normalizeStoredContent(message: Record<string, unknown>) {
  const rawContent = message.content
  const contentRecord =
    rawContent && typeof rawContent === "object" && !Array.isArray(rawContent)
      ? (rawContent as Record<string, unknown>)
      : null

  const metadata =
    (message.metadata as unknown) ??
    (contentRecord ? (contentRecord.metadata as unknown) : undefined)

  const topLevelParts = Array.isArray(message.parts)
    ? (message.parts as unknown[])
    : []
  const objectParts =
    contentRecord && Array.isArray(contentRecord.parts)
      ? (contentRecord.parts as unknown[])
      : []
  const legacyParts =
    contentRecord && Array.isArray(contentRecord.content)
      ? (contentRecord.content as unknown[])
      : []

  const textFromStringContent =
    typeof rawContent === "string"
      ? rawContent
      : contentRecord && typeof contentRecord.content === "string"
        ? contentRecord.content
        : typeof message.text === "string"
          ? message.text
          : null

  const synthesizedTextPart =
    typeof textFromStringContent === "string" && textFromStringContent.trim()
      ? ([{ type: "text", text: textFromStringContent }] as unknown[])
      : []

  const rootParts =
    topLevelParts.length > 0
      ? topLevelParts
      : objectParts.length > 0
        ? objectParts
        : Array.isArray(rawContent)
          ? (rawContent as unknown[])
          : synthesizedTextPart

  return {
    metadata,
    rootParts,
    legacyParts,
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<unknown> }
) {
  const userId = await getUserId()
  const { projectId, chatId } = (await context.params) as {
    projectId: string
    chatId: string
  }

  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const chat = await getChat(chatId)
  if (!chat || chat.projectId !== projectId) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  try {
    const memoryStore = await sharedStore.getStore("memory")
    if (!memoryStore) {
      return NextResponse.json({ messages: [] })
    }

    const result = await memoryStore.listMessages({
      threadId: chat.threadId,
      perPage: 200,
      page: 0,
      orderBy: { field: "createdAt", direction: "ASC" },
    })

    const normalizedMessages = result.messages
      .map((message) => {
        if (!message || typeof message !== "object" || Array.isArray(message)) {
          return null
        }

        const record = message as Record<string, unknown>
        const { metadata, rootParts, legacyParts } =
          normalizeStoredContent(record)

        const visibleRootParts = filterVisibleAssistantParts(
          rootParts as MessagePartLike[],
          String(record.role ?? ""),
          metadata
        )
        const visibleLegacyParts = filterVisibleAssistantParts(
          legacyParts as MessagePartLike[],
          String(record.role ?? ""),
          metadata
        )

        const visibleParts =
          visibleRootParts.length > 0 ? visibleRootParts : visibleLegacyParts

        if (record.role === "assistant" && visibleParts.length === 0) {
          return null
        }

        return {
          id: String(record.id ?? ""),
          role: String(record.role ?? "user"),
          createdAt: record.createdAt,
          parts: visibleParts,
          content: {
            parts: visibleRootParts,
            content: visibleLegacyParts,
          },
        }
      })
      .filter((message): message is NonNullable<typeof message> => !!message)

    return NextResponse.json({ messages: normalizedMessages })
  } catch (error) {
    console.error("[chat-messages] failed to load thread messages", {
      projectId,
      chatId,
      error,
    })
    return NextResponse.json(
      { error: "Failed to load messages" },
      { status: 500 }
    )
  }
}
