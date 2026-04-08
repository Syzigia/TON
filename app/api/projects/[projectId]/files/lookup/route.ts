import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  lookupProjectFiles,
  sanitizeProjectRelativePath,
} from "@/src/server/projects/files"

type Params = { params: Promise<{ projectId: string }> }
export const dynamic = "force-dynamic"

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

  let body: {
    paths?: string[]
    includeUrls?: boolean
    includeImageMeta?: boolean
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 })
  }

  const paths = Array.isArray(body.paths) ? body.paths : []
  if (!paths.length) {
    return NextResponse.json(
      { error: "No file paths provided" },
      { status: 400 }
    )
  }

  if (paths.length > 250) {
    return NextResponse.json(
      { error: "Too many file paths. Max 250 per request." },
      { status: 400 }
    )
  }

  let sanitizedPaths: string[]
  try {
    sanitizedPaths = Array.from(new Set(paths.map(sanitizeProjectRelativePath)))
  } catch {
    return NextResponse.json(
      { error: "Invalid file path provided" },
      { status: 400 }
    )
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const lookup = await lookupProjectFiles({
    filesystem,
    s3Prefix: project.s3Prefix,
    paths: sanitizedPaths,
    includeUrls: body.includeUrls === true,
    includeImageMeta: body.includeImageMeta === true,
  })

  return NextResponse.json(
    {
      projectId,
      count: lookup.files.length,
      files: lookup.files,
      missing: lookup.missing,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  )
}
