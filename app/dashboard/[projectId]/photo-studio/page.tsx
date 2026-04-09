import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import PhotoStudioClient from "@/components/photo-studio/photo-studio-client"
import { getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  listProjectFilesSnapshot,
  lookupProjectFiles,
  sortProjectFiles,
} from "@/src/server/projects/files"
import {
  listPhotoStudioDocumentSummaries,
  readPhotoStudioDocument,
  readPhotoStudioPresets,
} from "@/src/server/projects/photo-studio"

type PhotoStudioPageProps = {
  params: Promise<{ projectId: string }>
  searchParams: Promise<{ doc?: string; source?: string }>
}

export default async function PhotoStudioPage({
  params,
  searchParams,
}: PhotoStudioPageProps) {
  const [{ projectId }, { doc, source }] = await Promise.all([
    params,
    searchParams,
  ])
  const { userId } = await auth()

  if (!userId) {
    notFound()
  }

  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    notFound()
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const [files, documents, presets, activeDocument] = await Promise.all([
    sortProjectFiles(await listProjectFilesSnapshot(filesystem)),
    listPhotoStudioDocumentSummaries(filesystem),
    readPhotoStudioPresets(filesystem),
    typeof doc === "string"
      ? readPhotoStudioDocument(filesystem, doc).catch(() => null)
      : Promise.resolve(null),
  ])

  const imageFiles = files.filter((file) => file.kind === "image")
  const imageLookup = await lookupProjectFiles({
    filesystem,
    s3Prefix: project.s3Prefix,
    paths: imageFiles.map((file) => file.path),
    includeImageMeta: true,
  })
  const imageLookupByPath = new Map(
    imageLookup.files.map((file) => [file.path, file])
  )

  return (
    <PhotoStudioClient
      projectId={projectId}
      projectName={project.name}
      initialFiles={imageFiles.map((file) => ({
        ...file,
        ...imageLookupByPath.get(file.path),
        inlineUrl: null,
        downloadUrl: null,
        urlExpiresAt: null,
      }))}
      initialDocuments={documents}
      initialPresets={presets.presets}
      initialDocument={activeDocument}
      initialSourcePath={typeof source === "string" ? source : null}
    />
  )
}
