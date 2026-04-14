import { NextResponse } from "next/server"
import { getUserId } from "@/lib/auth"
import {
  getChat,
  getProject,
  listPendingApprovalsForChat,
} from "@/src/server/db"

export async function GET(req: Request) {
  const userId = await getUserId()
  const url = new URL(req.url)
  const chatId = url.searchParams.get("chatId")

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

  const pending = await listPendingApprovalsForChat({ chatId, userId })

  return NextResponse.json({
    canResume: pending.length > 0,
    pending,
  })
}
