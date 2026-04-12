import { getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  listCachedProjectFilesSnapshot,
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
  includeEditorData?: boolean
  loadLatestDocument?: boolean
  includeImageAssets?: boolean
}

export async function loadStudioPageData({
  projectId,
  userId,
  documentId,
  includeEditorData = false,
  loadLatestDocument = includeEditorData,
  includeImageAssets = true,
}: LoadStudioPageDataParams): Promise<StudioPageData | null> {
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return null
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const requestedDocumentId =
    includeEditorData && typeof documentId === "string" ? documentId : null
  const shouldLoadDocumentSummaries =
    !includeEditorData || (!requestedDocumentId && loadLatestDocument)

  const [files, documents, presets, requestedDocument] = await Promise.all([
    includeImageAssets
      ? sortProjectFiles(
          await listCachedProjectFilesSnapshot({
            id: project.id,
            s3Prefix: project.s3Prefix,
          })
        )
      : Promise.resolve([]),
    shouldLoadDocumentSummaries
      ? listPhotoStudioDocumentSummaries(filesystem)
      : Promise.resolve([]),
    includeEditorData
      ? readPhotoStudioPresets(filesystem)
      : Promise.resolve({ presets: [] }),
    requestedDocumentId
      ? readPhotoStudioDocument(filesystem, requestedDocumentId).catch(
          () => null
        )
      : Promise.resolve(null),
  ])

  // If no document ID is provided, fall back to the most recently updated document
  // so that page reloads after an auto-save restore the user's work.
  const effectiveDocumentId =
    includeEditorData && !requestedDocument && loadLatestDocument
      ? (documents[0]?.id ?? null)
      : null

  const activeDocument =
    requestedDocument ??
    (effectiveDocumentId
      ? await readPhotoStudioDocument(filesystem, effectiveDocumentId).catch(
          () => null
        )
      : null)

  const imageFiles = files.filter((file) => file.kind === "image")

  return {
    projectName: project.name,
    imageAssets: imageFiles.map((file) => ({
      ...file,
      inlineUrl: null,
      downloadUrl: null,
      urlExpiresAt: null,
    })),
    documents,
    presets: presets.presets,
    activeDocument,
  }
}
