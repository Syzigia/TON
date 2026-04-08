import { toAISdkStream } from "@mastra/ai-sdk"

type StreamLike = Parameters<typeof toAISdkStream>[0]

type StreamSanitizerContext = {
  agentId: string
  chatId: string
  runId: string
}

type RecordLike = Record<string, unknown>
type SanitizerState = {
  seenNestedAgentRunIds: Set<string>
  seenTextIds: Set<string>
  seenToolCallIds: Set<string>
}

function isRecord(value: unknown): value is RecordLike {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function isReadableStreamLike(
  value: unknown
): value is ReadableStream<unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    "pipeThrough" in value &&
    typeof (value as { pipeThrough?: unknown }).pipeThrough === "function"
  )
}

function summarizeMalformedChunk(value: RecordLike) {
  const summary: RecordLike = {}

  if (typeof value.type === "string") {
    summary.type = value.type
  }

  for (const key of ["id", "runId", "toolCallId", "toolName"]) {
    const entry = value[key]
    if (typeof entry === "string" && entry) {
      summary[key] = entry
    }
  }

  const payload = value.payload
  if (isRecord(payload)) {
    summary.payloadKeys = Object.keys(payload)
    if (typeof payload.type === "string") {
      summary.payloadType = payload.type
    }
  } else if (payload !== undefined) {
    summary.payloadType = typeof payload
  }

  return summary
}

function logMalformedChunk(
  context: StreamSanitizerContext,
  path: string,
  reason: string,
  value: RecordLike
) {
  console.warn("[stream] dropping malformed chunk before AI SDK transform", {
    ...context,
    path,
    reason,
    chunk: summarizeMalformedChunk(value),
  })
}

function logInjectedChunk(
  context: StreamSanitizerContext,
  reason: string,
  chunk: RecordLike
) {
  console.warn("[stream] injecting synthetic chunk before AI SDK transform", {
    ...context,
    reason,
    chunk: summarizeMalformedChunk(chunk),
  })
}

function sanitizeTextCarrierRecord(
  value: RecordLike,
  context: StreamSanitizerContext,
  path: string,
  textKey: "text" | "delta"
): RecordLike | undefined {
  if (!(textKey in value)) {
    return value
  }

  const rawText = value[textKey]
  if (typeof rawText === "string") {
    return value
  }

  if (rawText === undefined || rawText === null) {
    logMalformedChunk(context, path, `missing ${textKey}`, value)
    return undefined
  }

  return {
    ...value,
    [textKey]: String(rawText),
  }
}

function sanitizePayloadTextRecord(
  value: RecordLike,
  context: StreamSanitizerContext,
  path: string
): RecordLike | undefined {
  const payload = value.payload
  if (!isRecord(payload)) {
    logMalformedChunk(context, path, "missing payload object", value)
    return undefined
  }

  const rawText = payload.text
  if (typeof rawText === "string") {
    return value
  }

  if (rawText === undefined || rawText === null) {
    logMalformedChunk(context, path, "missing payload.text", value)
    return undefined
  }

  return {
    ...value,
    payload: {
      ...payload,
      text: String(rawText),
    },
  }
}

function sanitizeKnownChunk(
  value: RecordLike,
  context: StreamSanitizerContext,
  path: string
): RecordLike | undefined {
  const type = typeof value.type === "string" ? value.type : null
  if (!type) {
    return value
  }

  switch (type) {
    case "text-delta":
    case "reasoning-delta":
      return "delta" in value
        ? sanitizeTextCarrierRecord(value, context, path, "delta")
        : sanitizePayloadTextRecord(value, context, path)
    case "routing-agent-text-delta":
      return sanitizePayloadTextRecord(value, context, path)
    default:
      return value
  }
}

function sanitizeNode(
  value: unknown,
  context: StreamSanitizerContext,
  path: string
): unknown | undefined {
  if (Array.isArray(value)) {
    const sanitizedEntries: unknown[] = []
    let changed = false

    for (let index = 0; index < value.length; index += 1) {
      const next = sanitizeNode(value[index], context, `${path}[${index}]`)
      if (next === undefined) {
        changed = true
        continue
      }
      if (next !== value[index]) {
        changed = true
      }
      sanitizedEntries.push(next)
    }

    return changed ? sanitizedEntries : value
  }

  if (!isRecord(value)) {
    return value
  }

  const sanitizedKnown = sanitizeKnownChunk(value, context, path)
  if (!sanitizedKnown) {
    return undefined
  }

  let changed = sanitizedKnown !== value
  const nextValue: RecordLike = changed ? { ...sanitizedKnown } : sanitizedKnown

  for (const key of ["payload", "output", "result", "data"]) {
    if (!(key in nextValue)) {
      continue
    }

    const nested = sanitizeNode(nextValue[key], context, `${path}.${key}`)
    if (nested === undefined) {
      delete nextValue[key]
      changed = true
      continue
    }

    if (nested !== nextValue[key]) {
      nextValue[key] = nested
      changed = true
    }
  }

  return changed ? nextValue : sanitizedKnown
}

function readPayloadRecord(value: RecordLike): RecordLike | null {
  return isRecord(value.payload) ? value.payload : null
}

function getChunkType(value: unknown): string | null {
  return isRecord(value) && typeof value.type === "string" ? value.type : null
}

function getTextChunkId(value: RecordLike): string | null {
  const payload = readPayloadRecord(value)

  if (payload && typeof payload.id === "string" && payload.id) {
    return payload.id
  }

  if (typeof value.id === "string" && value.id) {
    return value.id
  }

  if (typeof value.runId === "string" && value.runId) {
    return value.runId
  }

  return null
}

function getToolCallId(value: RecordLike): string | null {
  const payload = readPayloadRecord(value)

  if (payload && typeof payload.toolCallId === "string" && payload.toolCallId) {
    return payload.toolCallId
  }

  if (typeof value.toolCallId === "string" && value.toolCallId) {
    return value.toolCallId
  }

  return null
}

function makeSyntheticTextStart(id: string): RecordLike {
  return {
    type: "text-start",
    payload: { id },
  }
}

function makeSyntheticToolCall(value: RecordLike, toolCallId: string): RecordLike {
  const payload = readPayloadRecord(value)
  const rawArgs = payload?.args
  const args = isRecord(rawArgs)
    ? rawArgs
    : rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
      ? (rawArgs as RecordLike)
      : {}

  return {
    type: "tool-call",
    payload: {
      toolCallId,
      toolName:
        (payload && typeof payload.toolName === "string" && payload.toolName) ||
        (typeof value.toolName === "string" && value.toolName) ||
        "unknown-tool",
      args,
      ...(payload && "providerExecuted" in payload
        ? { providerExecuted: payload.providerExecuted }
        : {}),
      ...(payload && "providerMetadata" in payload
        ? { providerMetadata: payload.providerMetadata }
        : {}),
      ...(payload && "dynamic" in payload ? { dynamic: payload.dynamic } : {}),
    },
  }
}

function getNestedAgentOutput(value: RecordLike): RecordLike | null {
  const payload = readPayloadRecord(value)
  if (!payload || !isRecord(payload.output)) {
    return null
  }

  const output = payload.output
  return output.from === "AGENT" ? output : null
}

function getNestedAgentRunId(value: RecordLike): string | null {
  const output = getNestedAgentOutput(value)
  return output && typeof output.runId === "string" && output.runId
    ? output.runId
    : null
}

function getNestedAgentChunkType(value: RecordLike): string | null {
  const output = getNestedAgentOutput(value)
  return output && typeof output.type === "string" ? output.type : null
}

function makeSyntheticNestedAgentStart(
  value: RecordLike,
  runId: string
): RecordLike | null {
  const payload = readPayloadRecord(value)
  if (!payload || !isRecord(payload.output)) {
    return null
  }

  return {
    ...value,
    payload: {
      ...payload,
      output: {
        ...payload.output,
        from: "AGENT",
        runId,
        type: "start",
        payload: {
          id: runId,
        },
      },
    },
  }
}

function ensureChunkSequence(
  value: unknown,
  context: StreamSanitizerContext,
  state: SanitizerState
): RecordLike[] {
  if (!isRecord(value)) {
    return []
  }

  const type = getChunkType(value)
  if (!type) {
    return [value]
  }

  const chunks: RecordLike[] = []
  const nestedAgentRunId = getNestedAgentRunId(value)
  const nestedAgentType = getNestedAgentChunkType(value)

  if (nestedAgentRunId && nestedAgentType) {
    if (nestedAgentType === "start") {
      state.seenNestedAgentRunIds.add(nestedAgentRunId)
    } else if (
      !state.seenNestedAgentRunIds.has(nestedAgentRunId) &&
      (nestedAgentType === "text-delta" ||
        nestedAgentType === "reasoning-delta" ||
        nestedAgentType === "source" ||
        nestedAgentType === "file" ||
        nestedAgentType === "tool-call" ||
        nestedAgentType === "finish")
    ) {
      const synthetic = makeSyntheticNestedAgentStart(value, nestedAgentRunId)
      if (synthetic) {
        state.seenNestedAgentRunIds.add(nestedAgentRunId)
        logInjectedChunk(
          context,
          `missing nested agent start before ${nestedAgentType}`,
          synthetic
        )
        chunks.push(synthetic)
      }
    }
  }

  switch (type) {
    case "text-start": {
      const id = getTextChunkId(value)
      if (id) {
        state.seenTextIds.add(id)
      }
      chunks.push(value)
      break
    }
    case "text-delta":
    case "text-end":
    case "routing-agent-text-delta": {
      const id = getTextChunkId(value)
      if (id && !state.seenTextIds.has(id)) {
        const synthetic = makeSyntheticTextStart(id)
        state.seenTextIds.add(id)
        logInjectedChunk(context, `missing text-start before ${type}`, synthetic)
        chunks.push(synthetic)
      }
      chunks.push(value)
      break
    }
    case "tool-call":
    case "tool-call-input-streaming-start": {
      const toolCallId = getToolCallId(value)
      if (toolCallId) {
        state.seenToolCallIds.add(toolCallId)
      }
      chunks.push(value)
      break
    }
    case "tool-result":
    case "tool-error":
    case "tool-call-delta":
    case "tool-call-input-streaming-end": {
      const toolCallId = getToolCallId(value)
      if (toolCallId && !state.seenToolCallIds.has(toolCallId)) {
        const synthetic = makeSyntheticToolCall(value, toolCallId)
        state.seenToolCallIds.add(toolCallId)
        logInjectedChunk(context, `missing tool-call before ${type}`, synthetic)
        chunks.push(synthetic)
      }
      chunks.push(value)
      break
    }
    default:
      chunks.push(value)
  }

  return chunks
}

function cloneStreamWithFullStream(
  stream: StreamLike,
  fullStream: ReadableStream<unknown>
): StreamLike {
  const clone = Object.create(Object.getPrototypeOf(stream))
  Object.defineProperties(clone, Object.getOwnPropertyDescriptors(stream))
  Object.defineProperty(clone, "fullStream", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: fullStream,
  })
  return clone as StreamLike
}

export function sanitizeStreamForAISdk(
  stream: StreamLike,
  context: StreamSanitizerContext
): StreamLike {
  const source =
    "fullStream" in stream && isReadableStreamLike(stream.fullStream)
      ? stream.fullStream
      : stream

  if (!isReadableStreamLike(source)) {
    return stream
  }

  const state: SanitizerState = {
    seenNestedAgentRunIds: new Set<string>(),
    seenTextIds: new Set<string>(),
    seenToolCallIds: new Set<string>(),
  }

  const sanitizedStream = source.pipeThrough(
    new TransformStream<unknown, unknown>({
      transform(chunk, controller) {
        const sanitized = sanitizeNode(chunk, context, "chunk")
        if (sanitized === undefined) {
          return
        }

        for (const sequencedChunk of ensureChunkSequence(
          sanitized,
          context,
          state
        )) {
          controller.enqueue(sequencedChunk)
        }
      },
    })
  )

  if ("fullStream" in stream) {
    return cloneStreamWithFullStream(stream, sanitizedStream)
  }

  return sanitizedStream as unknown as StreamLike
}
