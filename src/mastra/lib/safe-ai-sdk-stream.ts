import { toAISdkStream } from "@mastra/ai-sdk"

type StreamLike = Parameters<typeof toAISdkStream>[0]

type StreamSanitizerContext = {
  agentId: string
  chatId: string
  runId: string
}

type RecordLike = Record<string, unknown>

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

  const sanitizedStream = source.pipeThrough(
    new TransformStream<unknown, unknown>({
      transform(chunk, controller) {
        const sanitized = sanitizeNode(chunk, context, "chunk")
        if (sanitized !== undefined) {
          controller.enqueue(sanitized)
        }
      },
    })
  )

  if ("fullStream" in stream) {
    return cloneStreamWithFullStream(stream, sanitizedStream)
  }

  return sanitizedStream as unknown as StreamLike
}
