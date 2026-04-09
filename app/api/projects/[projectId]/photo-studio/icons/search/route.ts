import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProject } from "@/src/mastra/db"
import {
  getDefaultPhotoStudioIcons,
  searchPhotoStudioIcons,
} from "@/src/server/projects/photo-studio-icons"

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
  const limit = Number.isFinite(limitParam) ? limitParam : 64

  try {
    const results =
      query.length === 0
        ? await getDefaultPhotoStudioIcons({ limit: Math.min(limit, 24) })
        : query.length >= 2
          ? await searchPhotoStudioIcons({
              query,
              limit,
            })
          : []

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
        error: "Icon search failed",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    )
  }
}
