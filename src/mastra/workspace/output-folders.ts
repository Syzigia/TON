import type { ToolExecutionMode } from "../tools/tool-semantics"
import type { MaybeRequestContext } from "./request-context"

function buildFolderLabelFromPath(inputPath: string | undefined): string | undefined {
  if (typeof inputPath !== "string") {
    return undefined
  }

  const normalizedPath = inputPath.replace(/\\/g, "/").trim()
  const fileName = normalizedPath.split("/").pop() || ""
  const baseName = fileName.replace(/\.[^.]+$/, "").trim()

  if (!baseName) {
    return undefined
  }

  const slug = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48)

  return slug || undefined
}

export function buildTurnDefaultOutputFolder(params: {
  lineId: string
  executionMode: ToolExecutionMode
  originalInputPaths?: string[]
}): string | undefined {
  const mode = params.executionMode.trim().toLowerCase() || "transform"

  if (mode === "transform") {
    return undefined
  }

  if (mode === "variants") {
    const label = buildFolderLabelFromPath(params.originalInputPaths?.[0])
    return label ? `variants/${label}` : "variants"
  }

  if (mode === "analysis") {
    return "analysis"
  }

  if (mode === "research") {
    return "reports"
  }

  const lineId = params.lineId.trim().toLowerCase()
  return lineId ? `outputs/${mode}/${lineId}` : `outputs/${mode}`
}

export function normalizeOutputFolderPath(
  outputFolder: string | undefined
): string | undefined {
  if (typeof outputFolder !== "string") {
    return undefined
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

export function getDefaultOutputFolder(
  context?: MaybeRequestContext
): string | undefined {
  const value = context?.requestContext?.get("defaultOutputFolder")
  return normalizeOutputFolderPath(
    typeof value === "string" ? value : undefined
  )
}

export function resolveOutputFolder(
  context: MaybeRequestContext | undefined,
  outputFolder: string | undefined,
  fallbackFolder = ""
): string {
  const requested = normalizeOutputFolderPath(outputFolder)
  if (requested !== undefined) {
    return requested
  }

  const turnDefault = getDefaultOutputFolder(context)
  if (typeof turnDefault === "string") {
    return turnDefault
  }

  return normalizeOutputFolderPath(fallbackFolder) ?? ""
}
