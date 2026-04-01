import { getUserId } from "@/lib/auth"
import {
  abortPendingApprovalsForChat,
  getChat,
  getProject,
} from "@/src/mastra/db"
import { NextResponse } from "next/server"
import { activeStreams } from "../state"

export async function POST(req: Request) {
  const userId = await getUserId() // ensure authenticated

  const { chatId } = await req.json()

  if (!chatId) {
    return NextResponse.json({ error: "chatId is required" }, { status: 400 })
  }

  const chat = await getChat(chatId)
  if (!chat) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  const project = await getProject(chat.projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 })
  }

  const controller = activeStreams.get(chatId)
  let streamAborted = false
  if (controller) {
    controller.abort()
    activeStreams.delete(chatId)
    streamAborted = true
  }

  const approvalsAborted = await abortPendingApprovalsForChat(chatId)

  return NextResponse.json({
    aborted: streamAborted || approvalsAborted > 0,
    streamAborted,
    approvalsAborted,
  })
}
