import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/server/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import type { PhotoStudioExportRequest } from "@/types/photo-studio"
import {
  getPhotoStudioExportPath,
  readPhotoStudioDocument,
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

  let body: PhotoStudioExportRequest
  try {
    body = await req.json()
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (/entity too large|payload too large|body exceeded/i.test(message)) {
      return NextResponse.json(
        {
          error:
            "Export payload is too large. Reduce pixel ratio or export fewer pages.",
        },
        { status: 413 }
      )
    }

    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  if (
    (body.format !== "png" &&
      body.format !== "jpeg" &&
      body.format !== "pdf") ||
    typeof body.fileName !== "string" ||
    typeof body.dataUrl !== "string"
  ) {
    return NextResponse.json(
      { error: "Invalid export payload" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const document = await readPhotoStudioDocument(filesystem, documentId).catch(
    () => null
  )
  if (!document) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 })
  }

  const path = getPhotoStudioExportPath({
    documentName: document.name,
    fileName: body.fileName,
    format: body.format,
  })

  if (body.format === "pdf") {
    await writePhotoStudioGeneratedFile(filesystem, {
      path,
      contentType: "application/pdf",
      dataUrl: body.dataUrl,
    })
  } else {
    await writePhotoStudioGeneratedFile(filesystem, {
      path,
      contentType: body.format === "jpeg" ? "image/jpeg" : "image/png",
      dataUrl: body.dataUrl,
    })
  }

  return NextResponse.json({
    ok: true,
    projectId,
    documentId,
    path,
  })
}
