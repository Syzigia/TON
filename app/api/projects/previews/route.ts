import { NextResponse } from "next/server"

import { getUserId } from "@/lib/auth"
import { getProjectsByUser } from "@/src/mastra/db"
import { getPreviewForProject } from "@/src/server/projects/previews"

export async function GET() {
  const userId = await getUserId()
  const projects = await getProjectsByUser(userId)

  const previews = await Promise.all(
    projects.map((project) =>
      getPreviewForProject({ id: project.id, s3Prefix: project.s3Prefix })
    )
  )

  return NextResponse.json(
    { previews },
    {
      headers: {
        "Cache-Control": "private, max-age=30, stale-while-revalidate=300",
      },
    }
  )
}
