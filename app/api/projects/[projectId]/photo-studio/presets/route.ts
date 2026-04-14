import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/server/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import type { PhotoStudioPresetCollection } from "@/types/photo-studio"
import {
  readPhotoStudioPresets,
  writePhotoStudioPresets,
} from "@/src/server/projects/photo-studio"

type Params = { params: Promise<{ projectId: string }> }

export async function GET(_req: Request, { params }: Params) {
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

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const collection = await readPhotoStudioPresets(filesystem)

  return NextResponse.json(
    {
      projectId,
      ...collection,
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

  const { projectId } = await params
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: PhotoStudioPresetCollection
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const collection = await writePhotoStudioPresets(filesystem, {
    version: 1,
    updatedAt: body.updatedAt,
    presets: Array.isArray(body.presets) ? body.presets : [],
  })

  return NextResponse.json({
    projectId,
    ...collection,
  })
}
