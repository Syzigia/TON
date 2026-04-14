import {
  createChatToolApproval,
  expirePendingApprovalsForChat,
} from "@/src/server/db"
import {
  classifyToolRisk,
  resolvePolicyActionForTool,
  type ToolPolicyDecision,
} from "../agents/tool-policy"

export async function persistPendingToolApproval(params: {
  chatId: string
  projectId: string
  userId: string
  runId: string
  toolCallId: string
  toolName: string
  agentId: string
  basePolicy: ToolPolicyDecision
  requireApproval: boolean
  suspendPayload?: Record<string, unknown>
  ttlMinutes?: number
}) {
  const policyAction = resolvePolicyActionForTool({
    toolName: params.toolName,
    basePolicy: params.basePolicy,
  })
  const riskLevel = classifyToolRisk(params.toolName)

  await expirePendingApprovalsForChat(params.chatId)
  await createChatToolApproval({
    chatId: params.chatId,
    projectId: params.projectId,
    userId: params.userId,
    runId: params.runId,
    toolCallId: params.toolCallId,
    toolName: params.toolName,
    agentId: params.agentId,
    riskLevel,
    policyAction,
    suspendPayload: params.suspendPayload,
    requireApproval: params.requireApproval,
    ttlMinutes: params.ttlMinutes,
  })

  return {
    policyAction,
    riskLevel,
  }
}
