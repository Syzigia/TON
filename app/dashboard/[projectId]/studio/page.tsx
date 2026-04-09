import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import StudioHomeClient from "@/components/photo-studio/studio-home-client"
import { loadStudioPageData } from "@/src/server/projects/studio-page-data"

type StudioDashboardPageProps = {
  params: Promise<{ projectId: string }>
}

export default async function StudioDashboardPage({
  params,
}: StudioDashboardPageProps) {
  const { projectId } = await params
  const { userId } = await auth()

  if (!userId) {
    notFound()
  }

  const studioData = await loadStudioPageData({
    projectId,
    userId,
  })

  if (!studioData) {
    notFound()
  }

  return (
    <StudioHomeClient
      projectId={projectId}
      projectName={studioData.projectName}
      initialFiles={studioData.imageAssets}
      initialDocuments={studioData.documents}
    />
  )
}
