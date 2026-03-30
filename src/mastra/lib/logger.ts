import * as fs from "fs"
import * as path from "path"

const DEBUG_DIR = path.join(process.cwd(), "debug")

export interface LogEntry {
  timestamp: string
  level: "ERROR" | "WARN" | "INFO" | "DEBUG"
  source: string
  message: string
  details?: Record<string, unknown>
  stack?: string
}

function ensureDebugDir(): void {
  if (!fs.existsSync(DEBUG_DIR)) {
    fs.mkdirSync(DEBUG_DIR, { recursive: true })
  }
}

function getLogFilePath(): string {
  const now = new Date()
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "")
  return path.join(DEBUG_DIR, `mastra-${dateStr}.log`)
}

function formatLogEntry(entry: LogEntry): string {
  const lines = [
    `[${entry.timestamp}] [${entry.level}] [${entry.source}] ${entry.message}`,
  ]

  if (entry.details) {
    lines.push(`  Details: ${JSON.stringify(entry.details, null, 2)}`)
  }

  if (entry.stack) {
    lines.push(`  Stack: ${entry.stack}`)
  }

  return lines.join("\n")
}

function writeLog(entry: LogEntry): void {
  ensureDebugDir()
  const logPath = getLogFilePath()
  const formatted = formatLogEntry(entry)
  fs.appendFileSync(logPath, formatted + "\n\n")
}

export const logger = {
  error(
    source: string,
    message: string,
    details?: Record<string, unknown>,
    stack?: string
  ): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "ERROR",
      source,
      message,
      details,
      stack,
    }
    writeLog(entry)
    console.error(`[DEBUG-ERROR] ${source}: ${message}`, details || "")
  },

  warn(
    source: string,
    message: string,
    details?: Record<string, unknown>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "WARN",
      source,
      message,
      details,
    }
    writeLog(entry)
    console.warn(`[DEBUG-WARN] ${source}: ${message}`, details || "")
  },

  info(
    source: string,
    message: string,
    details?: Record<string, unknown>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "INFO",
      source,
      message,
      details,
    }
    writeLog(entry)
    console.log(`[DEBUG-INFO] ${source}: ${message}`, details || "")
  },

  debug(
    source: string,
    message: string,
    details?: Record<string, unknown>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: "DEBUG",
      source,
      message,
      details,
    }
    writeLog(entry)
  },

  getDebugDir(): string {
    return DEBUG_DIR
  },
}
