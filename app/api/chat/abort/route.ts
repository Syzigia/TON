import { getUserId } from "@/lib/auth"
import { NextResponse } from "next/server"
import { activeStreams } from "../state"

export async function POST(req: Request) {
  await getUserId() // ensure authenticated

  const { chatId } = await req.json()

  if (!chatId) {
    return NextResponse.json({ error: "chatId is required" }, { status: 400 })
  }

  const controller = activeStreams.get(chatId)
  if (!controller) {
    return NextResponse.json({ aborted: false, reason: "no active stream" })
  }

  controller.abort()
  activeStreams.delete(chatId)

  return NextResponse.json({ aborted: true })
}
