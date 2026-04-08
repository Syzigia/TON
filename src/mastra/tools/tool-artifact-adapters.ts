import type { NormalizedArtifactResult } from "./tool-semantics"

function toUniquePaths(paths: string[]): string[] {
  return Array.from(
    new Set(
      paths
        .filter((path): path is string => typeof path === "string")
        .map((path) => path.replace(/^\.?\//, "").trim())
        .filter(Boolean)
    )
  )
}

function collectByKey(value: unknown, targetKeys: Set<string>, out: string[]) {
  if (!value) return

  if (Array.isArray(value)) {
    for (const item of value) {
      collectByKey(item, targetKeys, out)
    }
    return
  }

  if (typeof value !== "object") {
    return
  }

  const record = value as Record<string, unknown>
  for (const [key, child] of Object.entries(record)) {
    const lowered = key.toLowerCase()
    if (targetKeys.has(lowered)) {
      if (typeof child === "string") {
        out.push(child)
      } else if (Array.isArray(child)) {
        for (const item of child) {
          if (typeof item === "string") {
            out.push(item)
          } else {
            collectByKey(item, targetKeys, out)
          }
        }
      } else {
        collectByKey(child, targetKeys, out)
      }
      continue
    }

    collectByKey(child, targetKeys, out)
  }
}

function buildResult(
  producedPaths: string[],
  finalPaths?: string[]
): NormalizedArtifactResult {
  const normalizedProduced = toUniquePaths(producedPaths)
  const normalizedFinal = toUniquePaths(finalPaths ?? producedPaths)

  return {
    producedPaths: normalizedProduced,
    finalPaths: normalizedFinal,
    intermediatePaths: normalizedProduced.filter(
      (path) => !normalizedFinal.includes(path)
    ),
    displayPaths: normalizedFinal.length > 0 ? normalizedFinal : normalizedProduced,
    success: normalizedProduced.length > 0 || normalizedFinal.length > 0,
  }
}

export function extractArtifactsFromUnknownResult(
  rawResult: unknown
): NormalizedArtifactResult {
  const produced: string[] = []
  const finals: string[] = []

  collectByKey(
    rawResult,
    new Set(["outputpath", "output", "pdfpath", "finaloutputs"]),
    produced
  )
  collectByKey(rawResult, new Set(["pdfpath", "finaloutputs"]), finals)

  if (finals.length === 0) {
    collectByKey(rawResult, new Set(["outputpath", "output"]), finals)
  }

  return buildResult(produced, finals)
}

export function createGenericArtifactExtractor() {
  return (rawResult: unknown): NormalizedArtifactResult =>
    extractArtifactsFromUnknownResult(rawResult)
}

export function createSinglePathArtifactExtractor() {
  return (rawResult: unknown): NormalizedArtifactResult => {
    const finals: string[] = []
    collectByKey(rawResult, new Set(["outputpath", "output", "pdfpath"]), finals)
    return buildResult(finals, finals)
  }
}

export function createNestedOutputArtifactExtractor() {
  return (rawResult: unknown): NormalizedArtifactResult => {
    const produced: string[] = []
    collectByKey(
      rawResult,
      new Set(["outputpath", "output", "finaloutputs"]),
      produced
    )
    return buildResult(produced, produced)
  }
}
