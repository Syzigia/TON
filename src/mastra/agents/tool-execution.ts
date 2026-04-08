import pLimit from "p-limit"

export type ToolExecutionResult<T> = {
  success: boolean
  code: string
  message: string
  data: T | null
  meta: {
    durationMs: number
    attempts: number
    timedOut: boolean
  }
}

type WrapOptions = {
  timeoutMs?: number
  retries?: number
  concurrencyKey?: string
  concurrencySize?: number
}

const defaultTimeoutMs = 120_000
const limiters = new Map<string, ReturnType<typeof pLimit>>()

function getLimiter(key: string, size = 1) {
  const existing = limiters.get(key)
  if (existing) return existing
  const limiter = pLimit(size)
  limiters.set(key, limiter)
  return limiter
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(`Tool execution timed out after ${timeoutMs}ms`))
        }, timeoutMs)
      }),
    ])
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle)
  }
}

export async function executeWithPolicy<T>(params: {
  run: () => Promise<T>
  options?: WrapOptions
}): Promise<ToolExecutionResult<T>> {
  const timeoutMs = params.options?.timeoutMs ?? defaultTimeoutMs
  const retries = Math.max(0, params.options?.retries ?? 0)
  const limiter = params.options?.concurrencyKey
    ? getLimiter(params.options.concurrencyKey, params.options.concurrencySize)
    : null

  const start = Date.now()
  let attempts = 0
  let lastError: unknown = null

  const runAttempt = async () => withTimeout(params.run(), timeoutMs)

  while (attempts <= retries) {
    attempts += 1
    try {
      const data = limiter ? await limiter(runAttempt) : await runAttempt()
      return {
        success: true,
        code: "OK",
        message: "Tool executed successfully",
        data,
        meta: {
          durationMs: Date.now() - start,
          attempts,
          timedOut: false,
        },
      }
    } catch (error) {
      lastError = error
      if (attempts > retries) {
        const message = error instanceof Error ? error.message : String(error)
        return {
          success: false,
          code: message.includes("timed out") ? "TIMEOUT" : "ERROR",
          message,
          data: null,
          meta: {
            durationMs: Date.now() - start,
            attempts,
            timedOut: message.includes("timed out"),
          },
        }
      }
      await new Promise((resolve) => setTimeout(resolve, attempts * 250))
    }
  }

  const message =
    lastError instanceof Error
      ? lastError.message
      : String(lastError ?? "Unknown")
  return {
    success: false,
    code: "ERROR",
    message,
    data: null,
    meta: {
      durationMs: Date.now() - start,
      attempts,
      timedOut: false,
    },
  }
}
