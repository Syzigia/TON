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

export function parseDateMs(input?: string): number | undefined {
  if (!input) return undefined
  const parsed = Date.parse(input)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function toIsoString(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }

  return new Date(value).toISOString()
}
