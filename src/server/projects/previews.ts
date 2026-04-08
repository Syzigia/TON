import type { WorkspaceFilesystem } from "@mastra/core/workspace"

import { getLatestWorkspaceEventId } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  detectProjectFileKind,
  inferProjectFileMimeType,
} from "./files"

type PreviewFileKind = "pdf" | "image" | "video" | "audio" | "other"

type ProjectPreviewFile = {
  path: string
  name: string
  kind: PreviewFileKind
  modifiedAt: string | null
}

type ProjectPreviewRecord = {
  projectId: string
  preview: ProjectPreviewFile | null
}

type PreviewCacheEntry = {
  eventId: number
  preview: ProjectPreviewFile | null
}

const previewCache = new Map<string, PreviewCacheEntry>()

function getPreviewPriority(kind: PreviewFileKind): number {
  switch (kind) {
    case "image":
      return 4
    case "video":
      return 3
    case "pdf":
      return 2
    default:
      return 1
  }
}

async function findBestPreviewFile(
  filesystem: WorkspaceFilesystem,
  currentPath = ""
): Promise<ProjectPreviewFile | null> {
  const entries = await filesystem.readdir(currentPath)
  const files: ProjectPreviewFile[] = []
  const directories = entries
    .filter((entry) => entry.type === "directory")
    .map((entry) => entry.name)

  for (const entry of entries) {
    if (entry.type !== "file") {
      continue
    }

    const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name
    const stat = await filesystem.stat(entryPath).catch(() => null)
    const mimeType = stat?.mimeType || inferProjectFileMimeType(entryPath)
    const kind = detectProjectFileKind(entryPath, mimeType)

    files.push({
      path: entryPath,
      name: entry.name,
      kind: kind === "text" ? "other" : kind,
      modifiedAt: stat?.modifiedAt
        ? new Date(stat.modifiedAt).toISOString()
        : null,
    })
  }

  files.sort((left, right) => {
    const priorityDiff =
      getPreviewPriority(right.kind) - getPreviewPriority(left.kind)
    if (priorityDiff !== 0) return priorityDiff
    return left.name.localeCompare(right.name)
  })

  const bestDirectFile = files[0] ?? null
  if (bestDirectFile?.kind === "image") {
    return bestDirectFile
  }

  let bestNestedFile: ProjectPreviewFile | null = null

  for (const directoryName of directories) {
    const nestedPath = currentPath ? `${currentPath}/${directoryName}` : directoryName
    const candidate = await findBestPreviewFile(filesystem, nestedPath)
    if (!candidate) {
      continue
    }

    if (
      !bestNestedFile ||
      getPreviewPriority(candidate.kind) > getPreviewPriority(bestNestedFile.kind)
    ) {
      bestNestedFile = candidate
    }

    if (bestNestedFile.kind === "image") {
      return bestNestedFile
    }
  }

  if (!bestNestedFile) {
    return bestDirectFile
  }

  if (!bestDirectFile) {
    return bestNestedFile
  }

  return getPreviewPriority(bestNestedFile.kind) >
    getPreviewPriority(bestDirectFile.kind)
    ? bestNestedFile
    : bestDirectFile
}

export async function getPreviewForProject(project: {
  id: string
  s3Prefix: string
}): Promise<ProjectPreviewRecord> {
  const latestEventId = await getLatestWorkspaceEventId(project.id)
  const cached = previewCache.get(project.id)

  if (cached && cached.eventId === latestEventId) {
    return { projectId: project.id, preview: cached.preview }
  }

  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const preview = await findBestPreviewFile(filesystem)

  previewCache.set(project.id, {
    eventId: latestEventId,
    preview,
  })

  return { projectId: project.id, preview }
}

export async function getPreviewMapForProjects(
  projects: Array<{ id: string; s3Prefix: string }>
) {
  const previews = await Promise.all(projects.map((project) => getPreviewForProject(project)))
  return new Map(previews.map((record) => [record.projectId, record.preview]))
}
