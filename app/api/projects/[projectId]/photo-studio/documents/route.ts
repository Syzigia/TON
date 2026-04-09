import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  createBlankPhotoStudioDocument,
  listPhotoStudioDocumentSummaries,
  writePhotoStudioDocument,
} from "@/src/server/projects/photo-studio"

type Params = { params: Promise<{ projectId: string }> }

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

  const { projectId } = await params
  const scoped = await getProjectFilesystem(projectId, userId)
  if (!scoped) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const documents = await listPhotoStudioDocumentSummaries(scoped.filesystem)
  return NextResponse.json(
    {
      projectId,
      documents,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  )
}

export async function POST(req: Request, { params }: Params) {
  let userId: string
  try {
    userId = await getUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { projectId } = await params
  const scoped = await getProjectFilesystem(projectId, userId)
  if (!scoped) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: {
    name?: string
    sourcePath?: string
    canvas?: {
      width?: number
      height?: number
      background?: string
      pixelRatioBase?: number
    }
  }

  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const document = createBlankPhotoStudioDocument({
    name: body.name,
    sourcePath: body.sourcePath,
    canvas: body.canvas,
  })

  const saved = await writePhotoStudioDocument(scoped.filesystem, document)

  return NextResponse.json({
    projectId,
    document: saved,
  })
}
