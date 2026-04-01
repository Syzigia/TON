import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import {
  getLatestWorkspaceEventId,
  getWorkspaceEventsSince,
} from "@/src/mastra/db"

type Params = { params: Promise<{ projectId: string }> }

export const dynamic = "force-dynamic"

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
  const rawCursor = Number(url.searchParams.get("cursor") ?? "0")
  let cursor = Number.isFinite(rawCursor) && rawCursor >= 0 ? rawCursor : 0

  if (cursor === 0) {
    cursor = await getLatestWorkspaceEventId(projectId)
  }

  const encoder = new TextEncoder()

  let pollTimer: ReturnType<typeof setTimeout> | null = null
  let pingTimer: ReturnType<typeof setInterval> | null = null
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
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

        controller.close()
      }

      const poll = async () => {
        if (closed) return

        try {
          const events = await getWorkspaceEventsSince(projectId, cursor)

          for (const event of events) {
            cursor = event.id
            send("workspace_event", {
              id: event.id,
              eventType: event.eventType,
              payload: safeParsePayload(event.payload),
              createdAt: event.createdAt,
            })
          }
        } catch {
          // Ignore transient polling errors; next poll retries.
        }

        if (closed) return
        pollTimer = setTimeout(poll, 1200)
      }

      send("ready", { cursor })
      void poll()

      pingTimer = setInterval(() => {
        if (closed) return
        send("ping", { at: Date.now() })
      }, 20000)

      req.signal.addEventListener("abort", close)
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
