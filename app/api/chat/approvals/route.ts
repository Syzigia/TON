import { NextResponse } from "next/server"
import { getUserId } from "@/lib/auth"
import {
  getChat,
  getChatToolApprovalByRunAndToolForUser,
  getProject,
  listPendingApprovalsForChat,
  listRecentApprovalsForChat,
  markExpiredApprovals,
} from "@/src/server/db"

export async function GET(req: Request) {
  const userId = await getUserId()
  await markExpiredApprovals()

  const url = new URL(req.url)
  const chatId = url.searchParams.get("chatId")
  const runId = url.searchParams.get("runId")
  const toolCallId = url.searchParams.get("toolCallId")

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

  if (runId && toolCallId) {
    const approval = await getChatToolApprovalByRunAndToolForUser({
      runId,
      toolCallId,
      userId,
    })
    if (!approval || approval.chatId !== chatId) {
      return NextResponse.json({ approval: null })
    }
    return NextResponse.json({ approval })
  }

  const [pending, recent] = await Promise.all([
    listPendingApprovalsForChat({ chatId, userId }),
    listRecentApprovalsForChat({ chatId, userId, limit: 20 }),
  ])

  return NextResponse.json({
    pending,
    recent,
  })
}
