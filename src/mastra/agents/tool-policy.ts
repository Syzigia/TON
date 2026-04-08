import {
  getToolSemantics,
  type ToolRiskLevel,
} from "../tools/tool-semantics"

type ToolPolicyAction = "allow" | "ask" | "deny"

export type ToolPolicyDecision = {
  action: ToolPolicyAction
  riskLevel: ToolRiskLevel
}

const defaultDecision: ToolPolicyDecision = {
  action: "allow",
  riskLevel: "low",
}

export function getToolPolicyForAgent(params: {
  agentId: string
  requireApproval: boolean
}): ToolPolicyDecision {
  if (params.requireApproval) {
    return {
      action: "ask",
      riskLevel: "moderate",
    }
  }

  return defaultDecision
}

export function classifyToolRisk(toolName: string): ToolRiskLevel {
  return getToolSemantics(toolName)?.riskLevel ?? "moderate"
}

export function resolvePolicyActionForTool(params: {
  toolName: string
  basePolicy: ToolPolicyDecision
}): ToolPolicyAction {
  if (params.basePolicy.action === "ask") {
    return "ask"
  }

  const semantics = getToolSemantics(params.toolName)
  if (semantics?.approvalByDefault) {
    return "ask"
  }

  if (semantics?.riskLevel === "critical") {
    return "ask"
  }

  return params.basePolicy.action
}
