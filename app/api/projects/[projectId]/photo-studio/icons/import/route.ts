import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import { getProject } from "@/src/server/db"
import {
  importIconifyIconToProject,
  parseIconifyIconId,
} from "@/src/server/projects/photo-studio-icons"

type Params = { params: Promise<{ projectId: string }> }

export const runtime = "nodejs"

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

  let body: { icon?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  if (typeof body.icon !== "string" || !body.icon.trim()) {
    return NextResponse.json(
      { error: "Icon identifier is required" },
      { status: 400 }
    )
  }

  if (!parseIconifyIconId(body.icon)) {
    return NextResponse.json(
      { error: "Invalid icon identifier" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)

  try {
    const asset = await importIconifyIconToProject(filesystem, body.icon)
    return NextResponse.json({
      ok: true,
      projectId,
      asset,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: "Icon import failed",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    )
  }
}
