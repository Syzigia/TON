import { Memory } from "@mastra/memory"
import { LibSQLStore } from "@mastra/libsql"

const observationalMemoryModel =
  process.env.OBSERVATIONAL_MEMORY_MODEL?.trim() || "openai/gpt-4o-mini"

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
    workingMemory: {
      enabled: true,
      template: `# Session Context
- **Language**: [es/en]
- **Current Task**: [brief description of what the user is working on right now]
- **Active Workflow RunIds**: [runId1, runId2, ...]
- **Pending Approvals**: [workflow step waiting for user confirmation, if any]
- **User Preferences**: [any explicit preferences the user has stated, e.g. style, format]`,
    },
    observationalMemory: {
      model: observationalMemoryModel,
      observation: {
        messageTokens: 30_000,
      },
      reflection: {
        observationTokens: 40_000,
      },
    },
  },
})

export const agentMemory = new Memory({
  storage: sharedStore,
  options: {
    lastMessages: 20,
  },
})
