type ProjectImageUrlOptions = {
  width?: number
  quality?: number
  version?: string | null
  download?: boolean
  mode?: "preview" | "source"
}

export function buildProjectImageUrl(
  projectId: string,
  filePath: string,
  options?: ProjectImageUrlOptions
) {
  const params = new URLSearchParams({ path: filePath })

  if (options?.width) {
    params.set("w", String(options.width))
  }

  if (options?.quality) {
    params.set("q", String(options.quality))
  }

  if (options?.version) {
    params.set("v", options.version)
  }

  if (options?.download) {
    params.set("download", "1")
  }

  if (options?.mode) {
    params.set("mode", options.mode)
  }

  return `/api/projects/${projectId}/image?${params.toString()}`
}
