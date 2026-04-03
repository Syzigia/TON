export function sanitizeFilename(filename: string): string {
  const accentedChars: Record<string, string> = {
    á: "a",
    é: "e",
    í: "i",
    ó: "o",
    ú: "u",
    ü: "u",
    ñ: "n",
    Á: "A",
    É: "E",
    Í: "I",
    Ó: "O",
    Ú: "U",
    Ü: "U",
    Ñ: "N",
  }

  let sanitized = filename

  for (const [char, replacement] of Object.entries(accentedChars)) {
    sanitized = sanitized.split(char).join(replacement)
  }

  sanitized = sanitized.replace(/\s+/g, "_")

  sanitized = sanitized.replace(/[^a-zA-Z0-9_.\-]/g, "")

  return sanitized
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === "string") return error
  return String(error)
}

export function hasTextString(value: unknown): value is { str: string } {
  if (typeof value !== "object" || value === null) return false
  if (!("str" in value)) return false

  return typeof (value as { str?: unknown }).str === "string"
}
