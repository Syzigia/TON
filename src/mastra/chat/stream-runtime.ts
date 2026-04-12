import { createUIMessageStream, createUIMessageStreamResponse } from "ai"
import { toAISdkStream } from "@mastra/ai-sdk"

import { sanitizeStreamForAISdk } from "@/src/mastra/lib/safe-ai-sdk-stream"

export type StreamLike = Parameters<typeof toAISdkStream>[0] & {
  runId: string
  finishReason: Promise<string | undefined>
  suspendPayload: Promise<unknown>
}

export function parseSuspendPayload(payload: unknown): {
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

type CreateMastraStreamResponseParams = {
  stream: StreamLike
  agentId: string
  chatId: string
  runId: string
  originalMessages?: Parameters<
    typeof createUIMessageStream
  >[0]["originalMessages"]
  onStreamError: (error: unknown) => string
  onSuspended?: (payload: unknown) => Promise<void>
  onCompleted?: () => Promise<void>
  onBridgeError?: (params: {
    error: unknown
    writer: Parameters<
      Parameters<typeof createUIMessageStream>[0]["execute"]
    >[0]["writer"]
  }) => Promise<void>
  onFinally?: (params: { streamBridgeFailed: boolean }) => Promise<void>
}

export function createMastraStreamResponse({
  stream,
  agentId,
  chatId,
  runId,
  originalMessages,
  onStreamError,
  onSuspended,
  onCompleted,
  onBridgeError,
  onFinally,
}: CreateMastraStreamResponseParams) {
  const safeStream = sanitizeStreamForAISdk(stream, {
    agentId,
    chatId,
    runId,
  })
  const sdkStream = toAISdkStream(safeStream, {
    from: "agent",
    version: "v6",
  })
  const reader = sdkStream.getReader()

  const uiMessageStream = createUIMessageStream({
    originalMessages,
    onError: onStreamError,
    execute: async ({ writer }) => {
      let streamBridgeFailed = false

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value as Parameters<typeof writer.write>[0])
        }

        const finishReason = await stream.finishReason
        if (finishReason === "suspended") {
          await onSuspended?.(await stream.suspendPayload)
        } else {
          await onCompleted?.()
        }
      } catch (error) {
        streamBridgeFailed = true
        if (onBridgeError) {
          await onBridgeError({ error, writer })
        }
      } finally {
        await onFinally?.({ streamBridgeFailed })
      }
    },
  })

  return createUIMessageStreamResponse({
    headers: {
      "Cache-Control": "no-cache, no-transform",
    },
    stream: uiMessageStream,
  })
}
