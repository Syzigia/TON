import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  getPhotoStudioThumbnailPath,
  writePhotoStudioGeneratedFile,
} from "@/src/server/projects/photo-studio"

type Params = { params: Promise<{ projectId: string; documentId: string }> }

export async function POST(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId, documentId } = await params
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { dataUrl?: string; pageId?: string | null }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  if (typeof body.dataUrl !== "string") {
    return NextResponse.json(
      { error: "Thumbnail dataUrl is required" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const path = await writePhotoStudioGeneratedFile(filesystem, {
    path: getPhotoStudioThumbnailPath(
      documentId,
      typeof body.pageId === "string" ? body.pageId : null
    ),
    contentType: "image/webp",
    dataUrl: body.dataUrl,
  })

  return NextResponse.json({
    ok: true,
    projectId,
    documentId,
    pageId: typeof body.pageId === "string" ? body.pageId : null,
    path,
  })
}
