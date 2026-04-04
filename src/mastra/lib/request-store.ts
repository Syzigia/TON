import { AsyncLocalStorage } from "node:async_hooks"

export type LoggingContext = {
  userId: string
  projectId: string
  chatId: string
  runId: string
}

export const requestStore = new AsyncLocalStorage<LoggingContext>()
