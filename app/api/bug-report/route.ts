import { NextRequest, NextResponse } from "next/server"
import { getUserId } from "@/lib/auth"
import { createBugReport, getBugReportContext } from "@/src/server/db"

export async function POST(req: NextRequest) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json()
  const {
    projectId,
    chatId,
    description,
    category,
    severity,
    messages,
    selectedFiles,
    userAgent,
    currentUrl,
  } = body as {
    projectId?: string
    chatId?: string
    description?: string
    category?: string
    severity?: string
    messages?: Array<{ role: string; content: string }>
    selectedFiles?: Array<{ path: string; name: string; kind: string }>
    userAgent?: string
    currentUrl?: string
  }

  if (!projectId || !description || typeof description !== "string") {
    return NextResponse.json(
      { error: "projectId and description are required" },
      { status: 400 }
    )
  }

  const { recentUsage, recentErrors } = await getBugReportContext({
    projectId,
    chatId: chatId || undefined,
  })

  const context: Record<string, unknown> = {
    recentUsage,
    recentErrors,
  }

  if (messages && Array.isArray(messages)) {
    context.chatMessages = messages.map((m) => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content.slice(0, 500) : "",
    }))
  }

  if (selectedFiles && Array.isArray(selectedFiles)) {
    context.selectedFiles = selectedFiles.map((f) => ({
      path: f.path,
      name: f.name,
      kind: f.kind,
    }))
  }

  const browserInfo: Record<string, unknown> = {}
  if (userAgent) browserInfo.userAgent = userAgent
  if (currentUrl) browserInfo.url = currentUrl
  browserInfo.timestamp = new Date().toISOString()

  const report = await createBugReport({
    userId,
    projectId,
    chatId: chatId || undefined,
    description: description.trim(),
    category: category || "other",
    severity: severity || "medium",
    context,
    browserInfo: Object.keys(browserInfo).length > 0 ? browserInfo : undefined,
  })

  return NextResponse.json({ ok: true, id: report.id }, { status: 201 })
}
