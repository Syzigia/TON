import {
  classifyPathKind,
  extractWorkspacePathMatches,
  inferTargetKindsFromPrompt,
  normalizePath,
  normalizePromptForMatching,
  pathsAreRelated,
} from "./path-analysis"
import {
  getConsecutiveStalledDelegations,
  getRecentOutputPaths,
  getRunState,
} from "./run-state-store"

export function summarizeDelegationErrorMessage(message: string): string {
  const normalized = message.replace(/\s+/g, " ").trim()
  if (!normalized) {
    return "tool or validation error"
  }

  if (/tool input validation failed/i.test(normalized)) {
    return "tool input validation error"
  }

  if (/file not found/i.test(normalized)) {
    return "file not found"
  }

  if (/timed out|timeout/i.test(normalized)) {
    return "timeout"
  }

  return normalized.length > 180
    ? `${normalized.slice(0, 177).trim()}...`
    : normalized
}

export function buildSequentialInputHint(
  runId: string,
  prompt: string
): string | null {
  const recentState = getRunState(runId)
  if (!recentState || !recentState.recentOutputPaths.length) {
    return null
  }

  const normalizedPrompt = normalizePromptForMatching(prompt)
  const promptPathList = extractWorkspacePathMatches(normalizedPrompt)
  const promptKinds = inferTargetKindsFromPrompt(normalizedPrompt)

  let recent = getRecentOutputPaths(runId)

  if (promptPathList.length > 0) {
    const related = recent.filter((outputPath) =>
      promptPathList.some(
        (promptPath: string) =>
          normalizePath(outputPath) === normalizePath(promptPath) ||
          pathsAreRelated(outputPath, promptPath)
      )
    )

    if (related.length > 0) {
      recent = related
    }
  }

  if (promptKinds.size > 0) {
    const sameKind = recent.filter((outputPath) =>
      promptKinds.has(classifyPathKind(outputPath))
    )

    if (sameKind.length > 0) {
      recent = sameKind
    }
  }

  recent = recent.slice(-4)
  if (recent.length === 0) {
    return null
  }

  return `Upstream generated file paths for this same run: ${recent.join(", ")}. If the user request is sequential (transform mode), prefer these generated paths as inputs for the next step instead of the original files.`
}

export function buildEarlyStopFeedback(runId: string): string | null {
  if (getConsecutiveStalledDelegations(runId) < 2) {
    return null
  }

  return "No new output paths were produced in the last two delegations. Stop delegating, summarize the usable outputs already produced, and explain the concrete blocker instead of retrying the same delegation."
}
