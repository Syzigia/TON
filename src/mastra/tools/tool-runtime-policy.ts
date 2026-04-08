import { getToolSemantics, type ToolRuntimeProfile } from "./tool-semantics"

export type ToolRuntimePolicy = {
  timeoutMs: number
  retries: number
  concurrencyKey?: string
  concurrencySize?: number
  logLevel: "info" | "warn"
  approvalDefault: boolean
  expensive: boolean
}

const profileDefaults: Record<ToolRuntimeProfile, Omit<ToolRuntimePolicy, "approvalDefault">> =
  {
    light: {
      timeoutMs: 60_000,
      retries: 0,
      concurrencySize: 4,
      logLevel: "info",
      expensive: false,
    },
    standard: {
      timeoutMs: 120_000,
      retries: 0,
      concurrencySize: 2,
      logLevel: "info",
      expensive: false,
    },
    "heavy-cpu": {
      timeoutMs: 240_000,
      retries: 0,
      concurrencySize: 1,
      logLevel: "warn",
      expensive: true,
    },
    "heavy-network": {
      timeoutMs: 300_000,
      retries: 1,
      concurrencySize: 1,
      logLevel: "warn",
      expensive: true,
    },
    workflow: {
      timeoutMs: 420_000,
      retries: 1,
      concurrencySize: 1,
      logLevel: "warn",
      expensive: true,
    },
  }

export function getToolRuntimePolicy(toolId: string): ToolRuntimePolicy {
  const semantics = getToolSemantics(toolId)
  if (!semantics) {
    return {
      timeoutMs: 120_000,
      retries: 0,
      concurrencyKey: toolId,
      concurrencySize: 2,
      logLevel: "info",
      approvalDefault: false,
      expensive: false,
    }
  }

  const defaults = profileDefaults[semantics.runtimeProfile]
  return {
    ...defaults,
    concurrencyKey: `${semantics.domain}:${toolId}`,
    approvalDefault: semantics.approvalByDefault,
  }
}
