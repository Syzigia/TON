import type { MastraDBMessage } from "@mastra/core/agent"
import type { ProcessInputArgs, InputProcessor } from "@mastra/core/processors"
import { stripEphemeralContext } from "@/lib/chat-ephemeral-context"

function stripMessageText(text: string): string {
  return stripEphemeralContext(text)
}

function stripMessageContent(content: unknown): unknown {
  if (typeof content === "string") {
    return stripMessageText(content)
  }

  if (!content || typeof content !== "object") {
    return content
  }

  if (Array.isArray(content)) {
    return content.map((part) => stripMessageContent(part))
  }

  const record = content as Record<string, unknown>
  const next = { ...record }

  if (typeof record.content === "string") {
    next.content = stripMessageText(record.content)
  } else if (Array.isArray(record.content)) {
    next.content = record.content.map((part) => stripMessageContent(part))
  }

  if (Array.isArray(record.parts)) {
    next.parts = record.parts.map((part) => {
      if (
        part &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string"
      ) {
        return {
          ...part,
          text: stripMessageText((part as { text: string }).text),
        }
      }

      return stripMessageContent(part)
    })
  }

  return next
}

export const stripEphemeralContextProcessor: InputProcessor = {
  id: "strip-ephemeral-context",
  processInput: ({ messages }: ProcessInputArgs) => {
    let latestUserIndex = -1

    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index]?.role === "user") {
        latestUserIndex = index
        break
      }
    }

    return messages.map((message, index) => {
      if (index === latestUserIndex) {
        return message
      }

      return {
        ...message,
        content: stripMessageContent(
          message.content
        ) as MastraDBMessage["content"],
      }
    })
  },
}
