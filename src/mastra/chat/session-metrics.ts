import { extractFinalArtifactsFromSteps } from "./extract-final-artifacts"
import { getRecentFinalOutputPaths } from "../agents/coordinator/orchestration"
import { getMutableToolIds } from "../tools/tool-semantics"
import { logApiUsage, logSession } from "../lib/usage-logger"

const AGENT_MODEL_MAP: Record<string, string> = {
  coordinatorAgent: "gpt-5.3-chat",
  productionAgent: "gpt-5.4-nano",
  photosAgent: "gpt-5.4-mini",
  pdfAgent: "gpt-5.4-nano",
  brandManualAgent: "gpt-5.3-chat",
  audioVideoAgent: "gpt-5.4-mini",
  creativeAgent: "gpt-5.4-mini",
}

const FILE_OPERATION_TOOLS = new Set(getMutableToolIds())

type StepEvent = {
  toolCalls?: Array<{ toolName?: string; toolCallId?: string }>
  usage?: unknown
}

type FinishEvent = {
  totalUsage?: unknown
  steps?: unknown[]
}

export type SessionMetrics = {
  start: number
  agentId: string
  agents: Set<string>
  totalOps: number
  totalInputTokens: number
  totalOutputTokens: number
  usedToolIds: Set<string>
}

export function createSessionMetrics(agentId: string): SessionMetrics {
  return {
    start: Date.now(),
    agentId,
    agents: new Set<string>([agentId]),
    totalOps: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    usedToolIds: new Set<string>(),
  }
}

export function asStepEvent(event: unknown): StepEvent {
  if (!event || typeof event !== "object") {
    return {}
  }

  return event as StepEvent
}

export function asFinishEvent(event: unknown): FinishEvent {
  if (!event || typeof event !== "object") {
    return {}
  }

  return event as FinishEvent
}

export function handleSessionStep(params: {
  metrics: SessionMetrics
  event: unknown
  userId: string
  projectId: string
  chatId: string
  runId: string
}) {
  const parsed = asStepEvent(params.event)
  const toolCalls = parsed.toolCalls
  const toolNames = toolCalls
    ?.map((tc) => tc.toolName)
    .filter((name): name is string => typeof name === "string")
  const firstToolCallId = toolCalls?.[0]?.toolCallId
  const joinedNames = toolNames?.join(", ")

  if (joinedNames) {
    console.log(`[${params.metrics.agentId}] step:finish`, {
      runId: params.runId,
      toolCallId: firstToolCallId,
      tools: joinedNames,
      usage: parsed.usage,
    })

    params.metrics.totalOps += toolNames!.length
    for (const toolName of toolNames!) {
      params.metrics.usedToolIds.add(toolName)
      if (FILE_OPERATION_TOOLS.has(toolName)) {
        params.metrics.agents.add(params.metrics.agentId)
      }
    }
  }

  const usage = parsed.usage as Record<string, number | undefined> | undefined
  if (!usage) {
    return
  }

  const inputTokens =
    usage.inputTokens ?? usage.promptTokens ?? usage.prompt_tokens ?? 0
  const outputTokens =
    usage.outputTokens ??
    usage.completionTokens ??
    usage.completion_tokens ??
    0
  const cachedTokens =
    usage.cachedInputTokens ?? usage.cachedTokens ?? usage.cached_tokens ?? 0

  params.metrics.totalInputTokens += inputTokens
  params.metrics.totalOutputTokens += outputTokens

  logApiUsage({
    userId: params.userId,
    projectId: params.projectId,
    chatId: params.chatId,
    runId: params.runId,
    agentName: params.metrics.agentId,
    toolName: joinedNames ?? undefined,
    modelUsed: AGENT_MODEL_MAP[params.metrics.agentId] ?? "unknown",
    inputTokens,
    outputTokens,
    cachedTokens,
    durationMs: Date.now() - params.metrics.start,
  })
}

export function collectCompletionArtifacts(params: {
  metrics: SessionMetrics
  event: unknown
  runId: string
}) {
  const parsed = asFinishEvent(params.event)
  const extracted = extractFinalArtifactsFromSteps(parsed.steps)
  const orchestrationFinalPaths = getRecentFinalOutputPaths(params.runId)

  for (const toolId of extracted.toolIds) {
    params.metrics.usedToolIds.add(toolId)
  }

  const totalUsage = parsed.totalUsage as
    | Record<string, number | undefined>
    | undefined

  if (totalUsage) {
    const finishInput = totalUsage.inputTokens ?? totalUsage.promptTokens ?? 0
    const finishOutput =
      totalUsage.outputTokens ?? totalUsage.completionTokens ?? 0

    if (finishInput > params.metrics.totalInputTokens) {
      params.metrics.totalInputTokens = finishInput
    }
    if (finishOutput > params.metrics.totalOutputTokens) {
      params.metrics.totalOutputTokens = finishOutput
    }
  }

  return orchestrationFinalPaths.length > 0
    ? orchestrationFinalPaths
    : extracted.artifacts.finalPaths.length > 0
      ? extracted.artifacts.finalPaths
      : extracted.artifacts.displayPaths
}

export function logSessionSummary(params: {
  metrics: SessionMetrics
  userId: string
  projectId: string
  chatId: string
  runId: string
}) {
  logSession({
    userId: params.userId,
    projectId: params.projectId,
    chatId: params.chatId,
    runId: params.runId,
    agentsUsed: [...params.metrics.agents],
    totalOperations: params.metrics.totalOps,
    totalInputTokens: params.metrics.totalInputTokens,
    totalOutputTokens: params.metrics.totalOutputTokens,
    sessionDurationMs: Date.now() - params.metrics.start,
  })
}
