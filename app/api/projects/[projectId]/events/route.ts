import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import {
  getLatestWorkspaceEventId,
  getWorkspaceEventsSince,
} from "@/src/mastra/db"

type Params = { params: Promise<{ projectId: string }> }

export const dynamic = "force-dynamic"

const POLL_INTERVAL_MS = 800
const HEARTBEAT_INTERVAL_MS = 20000
const RETRY_INTERVAL_MS = 2000

type WorkspaceEventPayload = {
  paths?: string[]
  folders?: string[]
  source?: string
  [key: string]: unknown
}

function safeParsePayload(raw: string | null): WorkspaceEventPayload {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as WorkspaceEventPayload
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

function parseCursor(value: string | null) {
  const cursor = Number(value ?? "0")
  return Number.isFinite(cursor) && cursor >= 0 ? cursor : 0
}

export async function GET(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return new Response("Unauthorized", { status: 401 })
  }

  const { projectId } = await params
  const project = await getProject(projectId)

  if (!project || project.userId !== userId) {
    return new Response("Not found", { status: 404 })
  }

  const url = new URL(req.url)
  let cursor = Math.max(
    parseCursor(url.searchParams.get("cursor")),
    parseCursor(req.headers.get("last-event-id"))
  )

  if (cursor === 0) {
    cursor = await getLatestWorkspaceEventId(projectId)
  }

  const encoder = new TextEncoder()

  let pollTimer: ReturnType<typeof setTimeout> | null = null
  let pingTimer: ReturnType<typeof setInterval> | null = null
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk))
        } catch {
          close()
        }
      }

      const send = (event: string, data: unknown, id?: number) => {
        write(
          `${id === undefined ? "" : `id: ${id}\n`}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        )
      }

      const close = () => {
        if (closed) return
        closed = true

        if (pollTimer) {
          clearTimeout(pollTimer)
          pollTimer = null
        }

        if (pingTimer) {
          clearInterval(pingTimer)
          pingTimer = null
        }

        req.signal.removeEventListener("abort", close)

        try {
          controller.close()
        } catch {
          // The browser may have already closed the stream.
        }
      }

      const poll = async () => {
        if (closed) return

        try {
          const events = await getWorkspaceEventsSince(projectId, cursor)

          for (const event of events) {
            cursor = event.id
            send(
              "workspace_event",
              {
                id: event.id,
                eventType: event.eventType,
                payload: safeParsePayload(event.payload),
                createdAt: event.createdAt,
              },
              event.id
            )
          }
        } catch {
          // Ignore transient polling errors; next poll retries.
        }

        if (closed) return
        pollTimer = setTimeout(poll, POLL_INTERVAL_MS)
      }

      write(`retry: ${RETRY_INTERVAL_MS}\n\n`)
      send("ready", { cursor }, cursor)
      void poll()

      pingTimer = setInterval(() => {
        if (closed) return
        write(`: ping ${Date.now()}\n\n`)
      }, HEARTBEAT_INTERVAL_MS)

      req.signal.addEventListener("abort", close, { once: true })
    },
    cancel() {
      closed = true
      if (pollTimer) clearTimeout(pollTimer)
      if (pingTimer) clearInterval(pingTimer)
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
