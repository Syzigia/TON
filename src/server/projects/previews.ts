import { getLatestWorkspaceEventId } from "@/src/server/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import { LruCache } from "./lru-cache"
import { detectProjectFileKind, inferProjectFileMimeType } from "./files"
import { scanWorkspaceFiles } from "./workspace-scan"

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

const previewCache = new LruCache<string, PreviewCacheEntry>({
  maxEntries: 200,
})

function toIsoString(value: string | number | Date | null | undefined) {
  return value ? new Date(value).toISOString() : null
}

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

async function findBestPreviewFile(project: {
  s3Prefix: string
}): Promise<ProjectPreviewFile | null> {
  const { filesystem } = createProjectWorkspace(project.s3Prefix)
  const files = await scanWorkspaceFiles(filesystem)

  const candidates = files.map<ProjectPreviewFile>((file) => {
    const mimeType = file.stat?.mimeType || inferProjectFileMimeType(file.path)
    const kind = detectProjectFileKind(file.path, mimeType)

    return {
      path: file.path,
      name: file.name,
      kind: kind === "text" ? "other" : kind,
      modifiedAt: toIsoString(file.stat?.modifiedAt),
    }
  })

  candidates.sort((left, right) => {
    const priorityDiff =
      getPreviewPriority(right.kind) - getPreviewPriority(left.kind)
    if (priorityDiff !== 0) {
      return priorityDiff
    }

    const leftTime = left.modifiedAt ? new Date(left.modifiedAt).getTime() : 0
    const rightTime = right.modifiedAt
      ? new Date(right.modifiedAt).getTime()
      : 0
    if (leftTime !== rightTime) {
      return rightTime - leftTime
    }

    return left.name.localeCompare(right.name)
  })

  return candidates[0] ?? null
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

  const preview = await findBestPreviewFile(project)
  previewCache.set(project.id, {
    eventId: latestEventId,
    preview,
  })

  return { projectId: project.id, preview }
}

export async function getPreviewMapForProjects(
  projects: Array<{ id: string; s3Prefix: string }>
) {
  const previews = await Promise.all(
    projects.map((project) => getPreviewForProject(project))
  )
  return new Map(previews.map((record) => [record.projectId, record.preview]))
}
