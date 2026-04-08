import { gt, lt } from "drizzle-orm"
import {
  errorLogs,
  fileOperationLogs,
  sessionLogs,
  usageLogs,
} from "./schema"

export type TimestampColumn =
  | typeof usageLogs.timestamp
  | typeof fileOperationLogs.timestamp
  | typeof sessionLogs.timestamp
  | typeof errorLogs.timestamp

export function buildTimestampConditions(
  column: TimestampColumn,
  dateFrom?: string,
  dateTo?: string
) {
  const conditions = []

  if (dateFrom) {
    conditions.push(gt(column, dateFrom))
  }

  if (dateTo) {
    conditions.push(lt(column, dateTo))
  }

  return conditions
}

export function safeSerialize(input: unknown): string {
  try {
    return JSON.stringify(input)
  } catch {
    return "{}"
  }
}

export function safeParse<T>(input: string | null): T | null {
  if (!input) return null

  try {
    return JSON.parse(input) as T
  } catch {
    return null
  }
}

export function safeSerializeWorkspacePayload(input: unknown): string | null {
  if (input === undefined) return null

  try {
    return JSON.stringify(input)
  } catch {
    return "{}"
  }
}
