type TextPartLike = {
  type?: unknown
  text?: unknown
  [key: string]: unknown
}

const INTERNAL_FEEDBACK_PREFIX_PATTERNS = [
  /^Delegation to [a-z0-9-]+ produced output paths:/i,
  /^Delegation to [a-z0-9-]+ failed/i,
  /^Task is not complete yet\./i,
]

const INTERNAL_FEEDBACK_MARKERS = [
  "\nDelegation to ",
  "Delegation to ",
  "For sequential multi-step requests, use these generated paths",
  "Current final-candidate outputs for this run:",
  "Task is not complete yet. Pending required intents:",
]

function findEarliestMarkerIndex(text: string): number {
  let earliest = -1

  for (const marker of INTERNAL_FEEDBACK_MARKERS) {
    const index = text.indexOf(marker)
    if (index === -1) continue
    if (earliest === -1 || index < earliest) {
      earliest = index
    }
  }

  return earliest
}

export function isInternalCoordinatorFeedbackText(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) {
    return false
  }

  if (
    INTERNAL_FEEDBACK_PREFIX_PATTERNS.some((pattern) => pattern.test(trimmed))
  ) {
    return true
  }

  const markerIndex = findEarliestMarkerIndex(trimmed)
  return markerIndex === 0
}

export function stripInternalCoordinatorFeedback(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim()
  if (!normalized) {
    return ""
  }

  const markerIndex = findEarliestMarkerIndex(normalized)
  if (markerIndex === -1) {
    return normalized
  }

  if (markerIndex === 0) {
    return ""
  }

  return normalized.slice(0, markerIndex).trim()
}

export function hasSuppressedFeedbackMetadata(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return false
  }

  const record = metadata as Record<string, unknown>
  if (record.suppressFeedback === true) {
    return true
  }

  const completionResult = record.completionResult
  if (
    completionResult &&
    typeof completionResult === "object" &&
    !Array.isArray(completionResult) &&
    (completionResult as Record<string, unknown>).suppressFeedback === true
  ) {
    return true
  }

  return false
}

export function filterVisibleAssistantParts<T extends TextPartLike>(
  parts: T[],
  role: string,
  metadata?: unknown
): T[] {
  if (role !== "assistant" || parts.length === 0) {
    return parts
  }

  return parts.flatMap((part) => {
    if (part.type !== "text" || typeof part.text !== "string") {
      return [part]
    }

    const cleanedText = stripInternalCoordinatorFeedback(part.text)
    if (!cleanedText) {
      return []
    }

    if (
      cleanedText === part.text.trim() &&
      !hasSuppressedFeedbackMetadata(metadata)
    ) {
      return [part]
    }

    return [
      {
        ...part,
        text: cleanedText,
      },
    ]
  })
}
