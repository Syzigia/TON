export type errorResult = {
  file: string
  error: string
}

export function toErrorResult(file: string, error: unknown): errorResult {
  return {
    file,
    error: error instanceof Error ? error.message : String(error),
  }
}
