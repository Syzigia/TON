import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import { trackPhotoStudioUnsplashDownload } from "@/src/server/projects/photo-studio-photos"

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

  let body: { downloadLocation?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  if (
    typeof body.downloadLocation !== "string" ||
    body.downloadLocation.trim().length === 0
  ) {
    return NextResponse.json(
      { error: "downloadLocation is required" },
      { status: 400 }
    )
  }

  try {
    await trackPhotoStudioUnsplashDownload(body.downloadLocation)
    return NextResponse.json({ ok: true, projectId })
  } catch (error) {
    return NextResponse.json(
      {
        error: "Download tracking failed",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    )
  }
}
