import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import PhotoStudioClient from "@/components/photo-studio/photo-studio-client"
import { loadStudioPageData } from "@/src/server/projects/studio-page-data"

type StudioEditorPageProps = {
  params: Promise<{ projectId: string }>
  searchParams: Promise<{ doc?: string; source?: string }>
}

export default async function StudioEditorPage({
  params,
  searchParams,
}: StudioEditorPageProps) {
  const [{ projectId }, { doc, source }] = await Promise.all([
    params,
    searchParams,
  ])
  const { userId } = await auth()

  if (!userId) {
    notFound()
  }

  const studioData = await loadStudioPageData({
    projectId,
    userId,
    documentId: typeof doc === "string" ? doc : null,
    includeEditorData: true,
    loadLatestDocument: typeof doc !== "string" && typeof source !== "string",
    includeImageAssets: false,
  })

  if (!studioData) {
    notFound()
  }

  return (
    <PhotoStudioClient
      projectId={projectId}
      projectName={studioData.projectName}
      initialFiles={studioData.imageAssets}
      initialDocuments={studioData.documents}
      initialPresets={studioData.presets}
      initialDocument={studioData.activeDocument}
      initialSourcePath={typeof source === "string" ? source : null}
      initialFilesDeferred
    />
  )
}
