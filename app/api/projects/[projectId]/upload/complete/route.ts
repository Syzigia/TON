import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { createWorkspaceEvent, getProject } from "@/src/server/db"

type Params = { params: Promise<{ projectId: string }> }

type Body = {
  paths?: unknown
}

export async function POST(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId } = await params
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const rawPaths = Array.isArray(body.paths) ? body.paths : []
  const paths = rawPaths
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean)

  if (!paths.length) {
    return NextResponse.json({ error: "No paths provided" }, { status: 400 })
  }

  await createWorkspaceEvent({
    projectId,
    eventType: "files_added",
    payload: {
      source: "upload",
      paths,
    },
  })

  return NextResponse.json({ ok: true })
}
