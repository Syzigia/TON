import pLimit from "p-limit"
import type { WorkspaceFilesystem } from "@mastra/core/workspace"
import { isPhotoStudioInternalPath } from "@/src/server/projects/photo-studio"

const WORKSPACE_SCAN_CONCURRENCY = 8

function isHiddenWorkspaceEntry(name: string) {
  return name.startsWith(".")
}

export type ScannedWorkspaceFile = {
  path: string
  name: string
  size: number
  stat: {
    size?: number
    mimeType?: string
    modifiedAt?: string | number | Date | null
  } | null
}

export async function scanWorkspaceFiles(
  filesystem: WorkspaceFilesystem,
  startPath = ""
): Promise<ScannedWorkspaceFile[]> {
  const limit = pLimit(WORKSPACE_SCAN_CONCURRENCY)
  const queue = [startPath]
  const files: ScannedWorkspaceFile[] = []

  while (queue.length > 0) {
    const batch = queue.splice(0, queue.length)
    const directoryResults = await Promise.all(
      batch.map((directoryPath) =>
        limit(async () => ({
          directoryPath,
          entries: await filesystem.readdir(directoryPath),
        }))
      )
    )

    const fileTasks: Array<Promise<void>> = []

    for (const { directoryPath, entries } of directoryResults) {
      for (const entry of entries) {
        if (isHiddenWorkspaceEntry(entry.name)) {
          continue
        }

        const entryPath = directoryPath
          ? `${directoryPath}/${entry.name}`
          : entry.name
        if (isPhotoStudioInternalPath(entryPath)) {
          continue
        }

        if (entry.type === "directory") {
          queue.push(entryPath)
          continue
        }

        if (entry.type !== "file") {
          continue
        }

        fileTasks.push(
          limit(async () => {
            const stat = await filesystem.stat(entryPath).catch(() => null)
            files.push({
              path: entryPath,
              name: entry.name,
              size: stat?.size ?? entry.size ?? 0,
              stat,
            })
          })
        )
      }
    }

    await Promise.all(fileTasks)
  }

  return files
}
