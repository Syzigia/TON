import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { createWorkspaceEvent, getProject } from "@/src/server/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  listCachedProjectFilesSnapshot,
  lookupProjectFiles,
  sanitizeProjectRelativePath,
  sortProjectFiles,
} from "@/src/server/projects/files"

type Params = { params: Promise<{ projectId: string }> }
export const dynamic = "force-dynamic"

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

  const files = sortProjectFiles(
    await listCachedProjectFilesSnapshot({
      id: project.id,
      s3Prefix: project.s3Prefix,
    })
  )

  return NextResponse.json(
    {
      projectId,
      count: files.length,
      files,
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
  const project = await getProject(projectId)

  if (!project || project.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let body: { paths?: string[] }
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
    includeUrls: true,
  })

  return NextResponse.json(
    {
      projectId,
      count: lookup.files.length,
      urls: lookup.files
        .filter(
          (
            file
          ): file is typeof file & {
            inlineUrl: string
            downloadUrl: string
            expiresInSeconds: number
          } =>
            typeof file.inlineUrl === "string" &&
            typeof file.downloadUrl === "string" &&
            typeof file.expiresInSeconds === "number"
        )
        .map((file) => ({
          path: file.path,
          inlineUrl: file.inlineUrl,
          downloadUrl: file.downloadUrl,
          expiresInSeconds: file.expiresInSeconds,
          mimeType: file.mimeType,
        })),
      missing: lookup.missing,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  )
}

export async function DELETE(req: Request, { params }: Params) {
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

  let body: { paths?: string[] }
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
  const deleted: string[] = []
  const missing: string[] = []
  const failed: Array<{ path: string; error: string }> = []

  for (const relativePath of sanitizedPaths) {
    try {
      const exists = await filesystem.exists(relativePath)
      if (!exists) {
        missing.push(relativePath)
        continue
      }

      await filesystem.deleteFile(relativePath)
      deleted.push(relativePath)
    } catch (error) {
      failed.push({
        path: relativePath,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (deleted.length > 0) {
    const folderSet = new Set<string>()
    for (const relativePath of deleted) {
      const root = relativePath.split("/")[0]
      if (root) folderSet.add(root)
    }

    await createWorkspaceEvent({
      projectId,
      eventType: "files_updated",
      payload: {
        source: "delete-files",
        paths: deleted,
        folders: Array.from(folderSet),
      },
    })
  }

  return NextResponse.json(
    {
      projectId,
      count: deleted.length,
      deleted,
      missing,
      failed,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  )
}
