type ToolRiskLevel = "low" | "moderate" | "high" | "critical"
type ToolPolicyAction = "allow" | "ask" | "deny"

export type ToolPolicyDecision = {
  action: ToolPolicyAction
  riskLevel: ToolRiskLevel
}

const defaultDecision: ToolPolicyDecision = {
  action: "allow",
  riskLevel: "low",
}

const lowRiskReadOnlyTools = new Set([
  "preflight-checker",
  "blurred-photos-detector",
  "pdf-text-extractor",
])

const approvalByDefaultTools = new Set([
  // External paid AI upscaling
  "image-enhancer",
  // Long-running AI clip selection/cutting
  "extract-highlights",
  // Can overwrite original metadata when outputPath is omitted
  "pdf-metadata-editor",
])

const highRiskTools = new Set([
  "background-remover",
  "pdf-merger",
  "pdf-splitter",
  "pdf-compressor",
  "pdf-to-images",
  "images-to-pdf",
  "audio-converter",
  "image-vectorizer",
  "transcribe",
  "remove-silence",
  "normalize-audio",
])

const criticalTools = new Set<string>([])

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
  if (criticalTools.has(toolName)) return "critical"
  if (highRiskTools.has(toolName)) return "high"
  if (lowRiskReadOnlyTools.has(toolName)) return "low"
  return "moderate"
}

export function resolvePolicyActionForTool(params: {
  toolName: string
  basePolicy: ToolPolicyDecision
}): ToolPolicyAction {
  if (params.basePolicy.action === "ask") {
    return "ask"
  }

  if (approvalByDefaultTools.has(params.toolName)) {
    return "ask"
  }

  const risk = classifyToolRisk(params.toolName)
  if (risk === "critical") return "ask"
  return params.basePolicy.action
}
