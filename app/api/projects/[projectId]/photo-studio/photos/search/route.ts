import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/server/db"
import {
  getDefaultPhotoStudioUnsplashPhotos,
  searchPhotoStudioUnsplashPhotos,
} from "@/src/server/projects/photo-studio-photos"

type Params = { params: Promise<{ projectId: string }> }

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: Request, { params }: Params) {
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

  const { searchParams } = new URL(req.url)
  const query = searchParams.get("q")?.trim() ?? ""
  const limitParam = Number(searchParams.get("limit"))
  const limit = Number.isFinite(limitParam) ? limitParam : 24

  try {
    const results = query
      ? await searchPhotoStudioUnsplashPhotos({ query, limit })
      : await getDefaultPhotoStudioUnsplashPhotos({
          limit: Math.min(limit, 12),
        })

    return NextResponse.json(
      {
        projectId,
        query,
        count: results.length,
        results,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    )
  } catch (error) {
    return NextResponse.json(
      {
        error: "Photo search failed",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    )
  }
}
