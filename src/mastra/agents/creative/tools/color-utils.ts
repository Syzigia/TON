import pantoneColors from "pantone-colors"

export type RgbColor = {
  r: number
  g: number
  b: number
}

export type CmykColor = {
  c: number
  m: number
  y: number
  k: number
}

export type PantoneMatch = {
  code: string
  name: string
  hex: string
  rgb: RgbColor
  distance: number
}

export type ParsedColor = {
  format: "hex" | "rgb" | "cmyk" | "pantone"
  rgb: RgbColor
  originalPantone?: string
}

const pantoneColorMap = pantoneColors as Record<string, string>
const pantoneEntries = Object.entries(pantoneColorMap).map(([code, hex]) => ({
  code,
  name: `PANTONE ${code} C`,
  hex: normalizeHexColor(hex),
  rgb: hexToRgb(hex),
}))

const namedColors: Record<string, string> = {
  black: "#000000",
  white: "#FFFFFF",
  red: "#FF0000",
  green: "#008000",
  blue: "#0000FF",
  yellow: "#FFFF00",
  cyan: "#00FFFF",
  magenta: "#FF00FF",
  gray: "#808080",
  grey: "#808080",
  orange: "#FFA500",
  purple: "#800080",
  pink: "#FFC0CB",
  brown: "#A52A2A",
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function parseChannel(value: string, max: number) {
  const trimmed = value.trim()
  if (trimmed.endsWith("%")) {
    return clamp((Number(trimmed.slice(0, -1)) / 100) * max, 0, max)
  }

  return clamp(Number(trimmed), 0, max)
}

function parsePercent(value: string) {
  const trimmed = value.trim()
  const numeric = trimmed.endsWith("%")
    ? Number(trimmed.slice(0, -1))
    : Number(trimmed)

  return clamp(numeric, 0, 100)
}

export function normalizeHexColor(value: string) {
  const trimmed = value.trim().toUpperCase()
  const match = trimmed.match(/^#?([0-9A-F]{3}|[0-9A-F]{6}|[0-9A-F]{8})$/)
  if (!match) {
    throw new Error(`Invalid HEX color: ${value}`)
  }

  const raw = match[1]
  if (raw.length === 3) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
  }

  return `#${raw.slice(0, 6)}`
}

export function rgbToHex(rgb: RgbColor) {
  const toHex = (value: number) =>
    clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0")

  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase()
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHexColor(hex)
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  }
}

export function rgbToCmyk(rgb: RgbColor): CmykColor {
  const r = clamp(rgb.r, 0, 255) / 255
  const g = clamp(rgb.g, 0, 255) / 255
  const b = clamp(rgb.b, 0, 255) / 255
  const k = 1 - Math.max(r, g, b)

  if (k >= 1) {
    return { c: 0, m: 0, y: 0, k: 100 }
  }

  return {
    c: round(((1 - r - k) / (1 - k)) * 100, 1),
    m: round(((1 - g - k) / (1 - k)) * 100, 1),
    y: round(((1 - b - k) / (1 - k)) * 100, 1),
    k: round(k * 100, 1),
  }
}

export function cmykToRgb(cmyk: CmykColor): RgbColor {
  const c = clamp(cmyk.c, 0, 100) / 100
  const m = clamp(cmyk.m, 0, 100) / 100
  const y = clamp(cmyk.y, 0, 100) / 100
  const k = clamp(cmyk.k, 0, 100) / 100

  return {
    r: Math.round(255 * (1 - c) * (1 - k)),
    g: Math.round(255 * (1 - m) * (1 - k)),
    b: Math.round(255 * (1 - y) * (1 - k)),
  }
}

export function formatRgb(rgb: RgbColor) {
  return `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`
}

export function formatCmyk(cmyk: CmykColor) {
  return `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`
}

export function colorDistance(left: RgbColor, right: RgbColor) {
  const dr = left.r - right.r
  const dg = left.g - right.g
  const db = left.b - right.b
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

export function findNearestPantone(rgb: RgbColor): PantoneMatch {
  let best = pantoneEntries[0]
  let bestDistance = Number.POSITIVE_INFINITY

  for (const entry of pantoneEntries) {
    const distance = colorDistance(rgb, entry.rgb)
    if (distance < bestDistance) {
      best = entry
      bestDistance = distance
    }
  }

  return {
    ...best,
    distance: round(bestDistance, 2),
  }
}

export function parsePantoneCode(value: string) {
  const normalized = value
    .trim()
    .replace(/^pantone\s+/i, "")
    .replace(/\s+(c|u|coated|uncoated)$/i, "")
    .trim()

  return normalized || value.trim()
}

export function pantoneToRgb(value: string) {
  const code = parsePantoneCode(value)
  const hex = pantoneColorMap[code]
  if (!hex) {
    throw new Error(`Unknown Pantone approximation: ${value}`)
  }

  return {
    code,
    name: `PANTONE ${code} C`,
    hex: normalizeHexColor(hex),
    rgb: hexToRgb(hex),
  }
}

export function parseColor(
  value: string,
  format: string = "auto"
): ParsedColor {
  const trimmed = value.trim()
  const normalizedFormat = format.toLowerCase()

  if (
    normalizedFormat === "hex" ||
    (normalizedFormat === "auto" && /^#?[0-9a-fA-F]{3,8}$/.test(trimmed))
  ) {
    return { format: "hex", rgb: hexToRgb(trimmed) }
  }

  if (
    normalizedFormat === "rgb" ||
    (normalizedFormat === "auto" && /^rgba?\(/i.test(trimmed))
  ) {
    const match = trimmed.match(/^rgba?\(([^)]+)\)$/i)
    if (!match) {
      throw new Error(`Invalid RGB color: ${value}`)
    }
    const channels = match[1].split(",").map((part) => part.trim())
    if (channels.length < 3) {
      throw new Error(`Invalid RGB color: ${value}`)
    }

    return {
      format: "rgb",
      rgb: {
        r: Math.round(parseChannel(channels[0], 255)),
        g: Math.round(parseChannel(channels[1], 255)),
        b: Math.round(parseChannel(channels[2], 255)),
      },
    }
  }

  if (
    normalizedFormat === "cmyk" ||
    (normalizedFormat === "auto" && /^cmyk\(/i.test(trimmed))
  ) {
    const raw = trimmed.match(/^cmyk\(([^)]+)\)$/i)?.[1] ?? trimmed
    const channels = raw.split(",").map((part) => part.trim())
    if (channels.length !== 4) {
      throw new Error(`Invalid CMYK color: ${value}`)
    }

    return {
      format: "cmyk",
      rgb: cmykToRgb({
        c: parsePercent(channels[0]),
        m: parsePercent(channels[1]),
        y: parsePercent(channels[2]),
        k: parsePercent(channels[3]),
      }),
    }
  }

  if (
    normalizedFormat === "pantone" ||
    /^pantone\s+/i.test(trimmed) ||
    pantoneColorMap[parsePantoneCode(trimmed)]
  ) {
    const pantone = pantoneToRgb(trimmed)
    return {
      format: "pantone",
      rgb: pantone.rgb,
      originalPantone: pantone.name,
    }
  }

  const named = namedColors[trimmed.toLowerCase()]
  if (normalizedFormat === "auto" && named) {
    return { format: "hex", rgb: hexToRgb(named) }
  }

  throw new Error(`Unsupported color format: ${value}`)
}
