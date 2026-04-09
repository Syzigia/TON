"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { PhotoStudioHome } from "@/components/photo-studio/photo-studio-home"
import type {
  PhotoStudioDocumentSummary,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type StudioHomeClientProps = {
  projectId: string
  projectName: string
  initialFiles: ProjectFileWithUrls[]
  initialDocuments: PhotoStudioDocumentSummary[]
}

export default function StudioHomeClient({
  projectId,
  projectName,
  initialFiles,
  initialDocuments,
}: StudioHomeClientProps) {
  const router = useRouter()
  const [assetQuery, setAssetQuery] = useState("")

  const imageAssets = useMemo(() => {
    const query = assetQuery.trim().toLowerCase()
    return initialFiles.filter((file) =>
      query
        ? file.name.toLowerCase().includes(query) ||
          file.path.toLowerCase().includes(query)
        : true
    )
  }, [assetQuery, initialFiles])

  return (
    <PhotoStudioHome
      projectId={projectId}
      projectName={projectName}
      assetQuery={assetQuery}
      onAssetQueryChange={setAssetQuery}
      imageAssets={imageAssets}
      documents={initialDocuments}
      onCreateBlank={() => {
        router.push(`/dashboard/${projectId}/studio/editor`)
      }}
      onCreateFromSource={(sourcePath) => {
        router.push(
          `/dashboard/${projectId}/studio/editor?source=${encodeURIComponent(sourcePath)}`
        )
      }}
      onLoadDocument={(documentId) => {
        router.push(
          `/dashboard/${projectId}/studio/editor?doc=${encodeURIComponent(documentId)}`
        )
      }}
    />
  )
}
