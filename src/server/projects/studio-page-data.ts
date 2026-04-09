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
import type {
  PhotoStudioDocument,
  PhotoStudioDocumentSummary,
  PhotoStudioPreset,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type StudioPageData = {
  projectName: string
  imageAssets: ProjectFileWithUrls[]
  documents: PhotoStudioDocumentSummary[]
  presets: PhotoStudioPreset[]
  activeDocument: PhotoStudioDocument | null
}

type LoadStudioPageDataParams = {
  projectId: string
  userId: string
  documentId?: string | null
}

export async function loadStudioPageData({
  projectId,
  userId,
  documentId,
}: LoadStudioPageDataParams): Promise<StudioPageData | null> {
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return null
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const [files, documents, presets, activeDocument] = await Promise.all([
    sortProjectFiles(await listProjectFilesSnapshot(filesystem)),
    listPhotoStudioDocumentSummaries(filesystem),
    readPhotoStudioPresets(filesystem),
    typeof documentId === "string"
      ? readPhotoStudioDocument(filesystem, documentId).catch(() => null)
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

  return {
    projectName: project.name,
    imageAssets: imageFiles.map((file) => ({
      ...file,
      ...imageLookupByPath.get(file.path),
      inlineUrl: null,
      downloadUrl: null,
      urlExpiresAt: null,
    })),
    documents,
    presets: presets.presets,
    activeDocument,
  }
}
