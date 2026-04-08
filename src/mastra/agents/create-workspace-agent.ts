import { Agent } from "@mastra/core/agent"
import { TokenLimiterProcessor, ToolCallFilter } from "@mastra/core/processors"
import { agentMemory } from "../memory"
import { createSubAgentLogging } from "../lib/agent-step-logger"
import { wrapToolsWithLogging } from "../lib/tool-logger"
import { getWorkspace } from "../workspace/context"

type AgentConfig = ConstructorParameters<typeof Agent>[0]

type CreateWorkspaceAgentParams = {
  id: string
  name: string
  description: string
  instructions: string
  model: AgentConfig["model"]
  tools?: AgentConfig["tools"]
  inputProcessors?: unknown[]
  includeToolCallFilter?: boolean
  tokenLimit?: number
  memory?: AgentConfig["memory"]
  logAgentName: string
  logModelName: string
}

export function createWorkspaceAgent(params: CreateWorkspaceAgentParams) {
  const processors: unknown[] = [...(params.inputProcessors ?? [])]

  if (params.includeToolCallFilter ?? true) {
    processors.push(new ToolCallFilter())
  }

  const tokenLimit = params.tokenLimit ?? 120_000
  if (tokenLimit > 0) {
    processors.push(new TokenLimiterProcessor(tokenLimit))
  }

  const tools = params.tools
    ? (wrapToolsWithLogging(
        params.tools as Record<string, unknown>,
        params.logAgentName
      ) as AgentConfig["tools"])
    : undefined

  return new Agent({
    id: params.id,
    name: params.name,
    description: params.description,
    instructions: params.instructions,
    model: params.model as AgentConfig["model"],
    workspace: ({ requestContext }) => getWorkspace({ requestContext }),
    ...(tools ? { tools } : {}),
    ...(processors.length > 0
      ? { inputProcessors: processors as AgentConfig["inputProcessors"] }
      : {}),
    defaultOptions: {
      ...createSubAgentLogging(params.logAgentName, params.logModelName),
    },
    memory: params.memory ?? agentMemory,
  } as AgentConfig) as Agent
}
