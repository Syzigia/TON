import { auth } from "@clerk/nextjs/server"

import { getProjectsByUser } from "@/src/server/db"
import { getPreviewForProject } from "@/src/server/projects/previews"
import ProjectsPageClient from "@/components/dashboard/projects-page-client"

export default async function DashboardPage() {
  const { userId } = await auth()
  const projects = userId ? await getProjectsByUser(userId) : []
  const previews = await Promise.all(
    projects.map((project) =>
      getPreviewForProject({ id: project.id, s3Prefix: project.s3Prefix })
    )
  )

  return (
    <ProjectsPageClient
      initialProjects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        createdAt: project.createdAt,
      }))}
      initialPreviews={previews}
    />
  )
}
