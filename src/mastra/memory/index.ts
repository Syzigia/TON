import { Memory } from "@mastra/memory"
import { LibSQLStore } from "@mastra/libsql"
import { gpt5MiniModelId } from "../models/azure-openai"

const observationalMemoryModel =
  process.env.OBSERVATIONAL_MEMORY_MODEL?.trim() || gpt5MiniModelId
const enableObservationalMemory =
  process.env.ENABLE_OBSERVATIONAL_MEMORY?.trim() === "1"
// Tool-call working memory is optional; keep it off by default until the
// installed Mastra stream stack is aligned and stable in this app.
const enableWorkingMemory = process.env.ENABLE_WORKING_MEMORY?.trim() === "1"

const databaseUrl = process.env.DATABASE_URL
const databaseToken = process.env.DATABASE_TOKEN

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is required")
}

export const sharedStore = new LibSQLStore({
  id: "mastra-storage",
  url: databaseUrl,
  authToken: databaseToken,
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
