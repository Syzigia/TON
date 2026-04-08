import { EXECUTION_CONTEXT_HEADER } from "@/lib/chat-ephemeral-context"
import type { ChatExecutionState } from "./chat-execution-state"
import type { ToolExecutionMode } from "../tools/tool-semantics"
import { buildTurnDefaultOutputFolder } from "../workspace/context"

export type SelectedFileInfo = {
  path?: string
  name?: string
  kind?: string
  mimeType?: string
  size?: number
  modifiedAt?: string
}

export type ResolvedChatTurnContext = {
  jobKind: "continue" | "new"
  executionMode: ToolExecutionMode
  resolvedBasePaths: string[]
  originalInputPaths: string[]
  lineId: string
  defaultOutputFolder?: string
  reason: string
  selectedPaths: string[]
  ephemeralContextBlock: string
}

const VARIANT_PATTERNS = [
  /\bversion(?:es)?\b/i,
  /\bvariantes?\b/i,
  /\bopciones?\b/i,
  /\bpropuestas?\b/i,
  /\bcompare\b/i,
  /\ba\/b\b/i,
]

const RESEARCH_PATTERNS = [
  /\btendencias?\b/i,
  /\binvestiga(?:r)?\b/i,
  /\bbusca(?:r)?\b/i,
  /\breport\b/i,
  /\bresearch\b/i,
  /\bdime sobre\b/i,
  /\bwhat is\b/i,
]

const ANALYSIS_PATTERNS = [
  /\banali(?:za|zar)\b/i,
  /\bvalida(?:r)?\b/i,
  /\bdiagn[oó]stic(?:a|o)\b/i,
  /\bdetecta(?:r)?\b/i,
  /\bextrae el texto\b/i,
  /\btranscribe\b/i,
]

const RESET_PATTERNS = [
  /\bdesde el original\b/i,
  /\bfrom the original\b/i,
  /\botra imagen\b/i,
  /\bnuevo archivo\b/i,
  /\bnew image\b/i,
  /\bnew file\b/i,
]

function normalizePath(path: string): string {
  return path.replace(/^\.?\//, "").trim()
}

function uniquePaths(paths: string[]): string[] {
  return Array.from(
    new Set(
      paths
        .filter((path): path is string => typeof path === "string")
        .map(normalizePath)
        .filter(Boolean)
    )
  )
}

function inferExecutionMode(userText: string): ToolExecutionMode {
  if (VARIANT_PATTERNS.some((pattern) => pattern.test(userText))) {
    return "variants"
  }
  if (RESEARCH_PATTERNS.some((pattern) => pattern.test(userText))) {
    return "research"
  }
  if (ANALYSIS_PATTERNS.some((pattern) => pattern.test(userText))) {
    return "analysis"
  }
  return "transform"
}

function buildSelectedPaths(
  selectedFile: SelectedFileInfo,
  selectedFiles: SelectedFileInfo[]
): string[] {
  const selectedPaths =
    selectedFiles.length > 0
      ? selectedFiles
          .map((file) => (typeof file.path === "string" ? file.path : ""))
          .filter(Boolean)
      : typeof selectedFile.path === "string"
        ? [selectedFile.path]
        : []

  return uniquePaths(selectedPaths)
}

function isCompatibleSelection(
  selectedPaths: string[],
  previousState: ChatExecutionState
): boolean {
  if (selectedPaths.length === 0) {
    return true
  }

  const known = new Set([
    ...previousState.originalInputPaths,
    ...previousState.activeBasePaths,
    ...previousState.lastFinalOutputPaths,
  ])

  return selectedPaths.every((path) => known.has(path))
}

function buildExecutionContextBlock(params: {
  jobKind: "continue" | "new"
  executionMode: ToolExecutionMode
  lineId: string
  defaultOutputFolder?: string
  reason: string
  selectedPaths: string[]
  originalInputPaths: string[]
  resolvedBasePaths: string[]
}): string {
  const lines = [
    EXECUTION_CONTEXT_HEADER,
    `- Job kind: ${params.jobKind}`,
    `- Execution mode: ${params.executionMode}`,
    `- Line id: ${params.lineId}`,
    `- Default output folder: ${params.defaultOutputFolder ?? "(tool default)"}`,
    `- Reason: ${params.reason}`,
    `- Selected paths: ${
      params.selectedPaths.length > 0 ? params.selectedPaths.join(", ") : "(none)"
    }`,
    `- Original input paths: ${
      params.originalInputPaths.length > 0
        ? params.originalInputPaths.join(", ")
        : "(none)"
    }`,
    `- Resolved base paths: ${
      params.resolvedBasePaths.length > 0
        ? params.resolvedBasePaths.join(", ")
        : "(none)"
    }`,
    "- Continuation rule: use resolved base paths for this turn and do not replay previously completed transforms unless the user explicitly asks.",
  ]

  return lines.join("\n")
}

export function resolveTurnContext(params: {
  chatId: string
  userText: string
  selectedFile: SelectedFileInfo
  selectedFiles: SelectedFileInfo[]
  previousState: ChatExecutionState | null
}): ResolvedChatTurnContext {
  const selectedPaths = buildSelectedPaths(
    params.selectedFile,
    params.selectedFiles
  )
  const executionMode = inferExecutionMode(params.userText)
  const shouldReset = RESET_PATTERNS.some((pattern) =>
    pattern.test(params.userText)
  )

  let jobKind: "continue" | "new" = "new"
  let lineId = crypto.randomUUID()
  let reason = "No previous active line for this chat."
  let originalInputPaths = selectedPaths
  let resolvedBasePaths = selectedPaths

  if (params.previousState) {
    if (!shouldReset && isCompatibleSelection(selectedPaths, params.previousState)) {
      jobKind = "continue"
      lineId = params.previousState.lineId
      reason =
        selectedPaths.length > 0
          ? "Selection matches the active line, so the turn continues from the last final artifacts."
          : "No new selection was provided, so the turn continues from the active line."
      originalInputPaths = uniquePaths(params.previousState.originalInputPaths)
      resolvedBasePaths =
        params.previousState.lastFinalOutputPaths.length > 0
          ? uniquePaths(params.previousState.lastFinalOutputPaths)
          : uniquePaths(params.previousState.activeBasePaths)
    } else if (shouldReset) {
      reason =
        "The user explicitly requested a reset or a different source, so this starts a new line."
    } else {
      reason =
        "A clearly different file selection was provided, so this starts a new line."
    }
  }

  if (resolvedBasePaths.length === 0) {
    resolvedBasePaths = selectedPaths
  }
  if (originalInputPaths.length === 0) {
    originalInputPaths = selectedPaths
  }

  const defaultOutputFolder = buildTurnDefaultOutputFolder({
    lineId,
    executionMode,
    originalInputPaths,
  })

  const ephemeralContextBlock = buildExecutionContextBlock({
    jobKind,
    executionMode,
    lineId,
    defaultOutputFolder,
    reason,
    selectedPaths,
    originalInputPaths,
    resolvedBasePaths,
  })

  return {
    jobKind,
    executionMode,
    resolvedBasePaths,
    originalInputPaths,
    lineId,
    defaultOutputFolder,
    reason,
    selectedPaths,
    ephemeralContextBlock,
  }
}
