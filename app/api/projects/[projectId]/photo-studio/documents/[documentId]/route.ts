import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/server/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import type { PhotoStudioDocument } from "@/types/photo-studio"
import {
  deletePhotoStudioDocument,
  readPhotoStudioDocument,
  writePhotoStudioDocument,
} from "@/src/server/projects/photo-studio"

type Params = { params: Promise<{ projectId: string; documentId: string }> }

async function getProjectFilesystem(projectId: string, userId: string) {
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return null
  }

  return {
    project,
    filesystem: createProjectWorkspace(project.s3Prefix).filesystem,
  }
}

export async function GET(_req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId, documentId } = await params
  const scoped = await getProjectFilesystem(projectId, userId)
  if (!scoped) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const document = await readPhotoStudioDocument(
    scoped.filesystem,
    documentId
  ).catch(() => null)

  if (!document) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 })
  }

  return NextResponse.json(
    {
      projectId,
      document,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  )
}

export async function PUT(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId, documentId } = await params
  const scoped = await getProjectFilesystem(projectId, userId)
  if (!scoped) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { document?: PhotoStudioDocument }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  if (!body.document || body.document.id !== documentId) {
    return NextResponse.json(
      { error: "Document payload is required" },
      { status: 400 }
    )
  }

  const saved = await writePhotoStudioDocument(scoped.filesystem, body.document)

  return NextResponse.json({
    projectId,
    document: saved,
  })
}

export async function DELETE(_req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId, documentId } = await params
  const scoped = await getProjectFilesystem(projectId, userId)
  if (!scoped) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  await deletePhotoStudioDocument(scoped.filesystem, documentId)

  return NextResponse.json({ ok: true, projectId, documentId })
}
