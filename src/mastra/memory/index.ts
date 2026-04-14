import { Memory } from "@mastra/memory"
import { ConvexStore } from "@mastra/convex"
import { gpt5MiniModelId } from "../models/azure-openai"

const observationalMemoryModel =
  process.env.OBSERVATIONAL_MEMORY_MODEL?.trim() || gpt5MiniModelId
const enableObservationalMemory =
  process.env.ENABLE_OBSERVATIONAL_MEMORY?.trim() === "1"
// Tool-call working memory is optional; keep it off by default until the
// installed Mastra stream stack is aligned and stable in this app.
const enableWorkingMemory = process.env.ENABLE_WORKING_MEMORY?.trim() === "1"

const deploymentUrl =
  process.env.CONVEX_URL?.trim() || process.env.NEXT_PUBLIC_CONVEX_URL?.trim()
const adminAuthToken =
  process.env.CONVEX_DEPLOY_KEY?.trim() || process.env.CONVEX_ADMIN_KEY?.trim()

if (!deploymentUrl) {
  throw new Error(
    "CONVEX_URL or NEXT_PUBLIC_CONVEX_URL environment variable is required"
  )
}

if (!adminAuthToken) {
  throw new Error(
    "CONVEX_DEPLOY_KEY environment variable is required (legacy: CONVEX_ADMIN_KEY)"
  )
}

export const sharedStore = new ConvexStore({
  id: "mastra-storage",
  deploymentUrl,
  adminAuthToken,
})

export const coordinatorMemory = new Memory({
  storage: sharedStore,
  options: {
    lastMessages: 20,
    ...(enableWorkingMemory
      ? {
          workingMemory: {
            enabled: true,
            scope: "thread",
            template: `# Session Context
- **Language**: [es/en]
- **Current Task**: [brief description of what the user is working on right now]
- **Pending Approvals**: [workflow step waiting for user confirmation, if any]
- **User Preferences**: [any explicit preferences the user has stated, e.g. style, format]`,
          },
        }
      : {}),
    ...(enableObservationalMemory
      ? {
          observationalMemory: {
            model: observationalMemoryModel,
            scope: "thread",
            observation: {
              messageTokens: 18_000,
              previousObserverTokens: 2_000,
              bufferTokens: 0.25,
            },
            reflection: {
              observationTokens: 28_000,
            },
            shareTokenBudget: false,
          },
        }
      : {}),
  },
})

export const agentMemory = new Memory({
  storage: sharedStore,
  options: {
    lastMessages: 10,
  },
})
