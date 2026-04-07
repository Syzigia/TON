export function normalizeOutputFolder(
  outputFolder: string | undefined,
  defaultFolder: string
): string {
  if (typeof outputFolder !== "string") {
    return defaultFolder
  }

  const normalized = outputFolder
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/+$/, "")

  if (!normalized) {
    return ""
  }

  if (normalized.includes("..") || normalized.includes("\0")) {
    throw new Error("Invalid output folder")
  }

  return normalized
}

export function buildOutputPath(folder: string, fileName: string): string {
  return folder ? `${folder}/${fileName}` : fileName
}
