import {
  extractArtifactsFromUnknownResult,
} from "../tools/tool-artifact-adapters"
import {
  getToolSemantics,
  type NormalizedArtifactResult,
} from "../tools/tool-semantics"

type ToolResultLike = {
  toolName?: string
  result?: unknown
  output?: unknown
  isError?: boolean
}

type StepLike = {
  toolResults?: ToolResultLike[]
  toolCalls?: Array<{ toolName?: string }>
}

function mergeUnique(into: Set<string>, values: string[]) {
  for (const value of values) {
    const normalized =
      typeof value === "string" ? value.replace(/^\.?\//, "").trim() : ""
    if (normalized) {
      into.add(normalized)
    }
  }
}

function buildNormalizedArtifactResult(params: {
  producedPaths: Set<string>
  finalPaths: Set<string>
}): NormalizedArtifactResult {
  const producedPaths = [...params.producedPaths]
  const finalPaths =
    params.finalPaths.size > 0
      ? [...params.finalPaths]
      : [...params.producedPaths]

  return {
    producedPaths,
    finalPaths,
    intermediatePaths: producedPaths.filter((path) => !finalPaths.includes(path)),
    displayPaths: finalPaths.length > 0 ? finalPaths : producedPaths,
    success: producedPaths.length > 0 || finalPaths.length > 0,
  }
}

export function extractFinalArtifactsFromSteps(steps: unknown): {
  toolIds: string[]
  artifacts: NormalizedArtifactResult
} {
  const toolIds = new Set<string>()
  const producedPaths = new Set<string>()
  const finalPaths = new Set<string>()
  const stepList = Array.isArray(steps) ? (steps as StepLike[]) : []

  for (const step of stepList) {
    const toolCalls = Array.isArray(step?.toolCalls) ? step.toolCalls : []
    for (const toolCall of toolCalls) {
      if (typeof toolCall?.toolName === "string" && toolCall.toolName) {
        toolIds.add(toolCall.toolName)
      }
    }

    const toolResults = Array.isArray(step?.toolResults) ? step.toolResults : []
    for (const toolResult of toolResults) {
      if (!toolResult || toolResult.isError) {
        continue
      }

      const toolName =
        typeof toolResult.toolName === "string" ? toolResult.toolName : ""
      if (toolName) {
        toolIds.add(toolName)
      }

      const semantics = toolName ? getToolSemantics(toolName) : null
      const payload =
        toolResult.result !== undefined ? toolResult.result : toolResult.output
      const extracted = semantics
        ? semantics.extractArtifacts(payload)
        : extractArtifactsFromUnknownResult(payload)

      mergeUnique(producedPaths, extracted.producedPaths)
      mergeUnique(finalPaths, extracted.finalPaths)
    }
  }

  const fallback = extractArtifactsFromUnknownResult(steps)
  mergeUnique(producedPaths, fallback.producedPaths)
  mergeUnique(finalPaths, fallback.finalPaths)

  return {
    toolIds: [...toolIds],
    artifacts: buildNormalizedArtifactResult({ producedPaths, finalPaths }),
  }
}
