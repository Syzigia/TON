"use client"

import { useCallback, useMemo, useState } from "react"
import { HexColorInput, HexColorPicker } from "react-colorful"

import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const PRESET_COLORS = [
  "#000000",
  "#ffffff",
  "#19b8aa",
  "#ef7c6d",
  "#f3efe8",
  "#28353d",
  "#3b82f6",
  "#f59e0b",
]

function isTransparentColor(value: string) {
  const normalized = value.trim().toLowerCase()
  return (
    normalized === "transparent" ||
    normalized === "#0000" ||
    normalized === "#00000000" ||
    normalized === "rgba(0,0,0,0)" ||
    normalized === "rgba(0, 0, 0, 0)"
  )
}

type PhotoStudioColorPickerProps = {
  value: string
  onChange: (color: string) => void
  label?: string
  className?: string
  allowTransparent?: boolean
}

type PhotoStudioColorFieldProps = {
  value: string
  onChange: (color: string) => void
  label?: string
  className?: string
  inputClassName?: string
  pickerClassName?: string
  allowTransparent?: boolean
}

type GradientKind = "linear" | "radial"

type ParsedGradient = {
  kind: GradientKind
  angle: number
  stops: Array<{ color: string; position: number }>
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function normalizeHexColor(value: string) {
  const normalized = value.trim().toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(normalized)) {
    const r = normalized[1]
    const g = normalized[2]
    const b = normalized[3]
    return `#${r}${r}${g}${g}${b}${b}`
  }

  if (/^#[0-9a-f]{6}$/i.test(normalized)) {
    return normalized
  }

  if (/^#[0-9a-f]{8}$/i.test(normalized)) {
    return normalized.slice(0, 7)
  }

  const rgbMatch = normalized.match(/^rgba?\(([^)]+)\)$/i)
  if (rgbMatch?.[1]) {
    const [rRaw, gRaw, bRaw] = rgbMatch[1]
      .split(",")
      .map((segment) => Number(segment.trim()))
    const r = clamp(Number.isFinite(rRaw) ? rRaw : 0, 0, 255)
    const g = clamp(Number.isFinite(gRaw) ? gRaw : 0, 0, 255)
    const b = clamp(Number.isFinite(bRaw) ? bRaw : 0, 0, 255)
    const toHex = (channel: number) =>
      Math.round(channel).toString(16).padStart(2, "0")
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`
  }

  return "#000000"
}

function splitGradientArgs(input: string) {
  return input.split(/,(?![^()]*\))/).map((part) => part.trim())
}

function parseGradient(value: string): ParsedGradient | null {
  const normalized = value.trim()
  const gradientMatch = normalized.match(/^(linear|radial)-gradient\((.*)\)$/i)
  if (!gradientMatch?.[1] || !gradientMatch[2]) {
    return null
  }

  const kind = gradientMatch[1].toLowerCase() === "radial" ? "radial" : "linear"
  const args = splitGradientArgs(gradientMatch[2])
  if (args.length < 2) {
    return null
  }

  let angle = 90
  let startIndex = 0

  if (kind === "linear") {
    const firstArg = args[0] ?? ""
    if (/deg$/i.test(firstArg)) {
      const parsed = Number.parseFloat(firstArg)
      angle = Number.isFinite(parsed) ? clamp(parsed, 0, 360) : 90
      startIndex = 1
    }
  } else {
    const firstArg = args[0] ?? ""
    if (/circle|ellipse|at\s+/i.test(firstArg)) {
      startIndex = 1
    }
  }

  const rawStops: Array<{ color: string; position: number | null }> = []
  for (let index = startIndex; index < args.length; index += 1) {
    const part = args[index] ?? ""
    const stopMatch = part.match(
      /^(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)(?:\s+(-?\d+(?:\.\d+)?)%?)?$/
    )
    if (!stopMatch?.[1]) {
      continue
    }

    rawStops.push({
      color: normalizeHexColor(stopMatch[1]),
      position:
        typeof stopMatch[2] === "string"
          ? clamp(Number.parseFloat(stopMatch[2]), 0, 100)
          : null,
    })
  }

  if (rawStops.length < 2) {
    return null
  }

  const lastIndex = Math.max(rawStops.length - 1, 1)
  const stops = rawStops.map((stop, index) => ({
    color: stop.color,
    position: stop.position ?? Math.round((index / lastIndex) * 100),
  }))

  return {
    kind,
    angle,
    stops,
  }
}

function buildGradientString(gradient: ParsedGradient) {
  const sortedStops = [...gradient.stops].sort(
    (left, right) => left.position - right.position
  )
  const renderedStops = sortedStops
    .map((stop) => `${stop.color} ${Math.round(clamp(stop.position, 0, 100))}%`)
    .join(", ")

  if (gradient.kind === "radial") {
    return `radial-gradient(circle, ${renderedStops})`
  }

  return `linear-gradient(${Math.round(clamp(gradient.angle, 0, 360))}deg, ${renderedStops})`
}

export function PhotoStudioColorPicker({
  value,
  onChange,
  label,
  className,
  allowTransparent = false,
}: PhotoStudioColorPickerProps) {
  const transparent = isTransparentColor(value)
  const gradient = useMemo(() => parseGradient(value), [value])
  const [selectedStopIndex, setSelectedStopIndex] = useState(0)

  const baseSolidColor = useMemo(() => {
    if (transparent) {
      return "#ffffff"
    }

    if (gradient) {
      return gradient.stops[0]?.color ?? "#ffffff"
    }

    return normalizeHexColor(value)
  }, [gradient, transparent, value])

  const safeSelectedStopIndex = clamp(
    selectedStopIndex,
    0,
    Math.max((gradient?.stops.length ?? 1) - 1, 0)
  )
  const activeStop = gradient?.stops[safeSelectedStopIndex] ?? null

  const handleColorChange = useCallback(
    (newColor: string) => {
      if (!gradient || !activeStop) {
        if (newColor !== value) {
          onChange(newColor)
        }
        return
      }

      const nextStops = gradient.stops.map((stop, index) =>
        index === safeSelectedStopIndex ? { ...stop, color: newColor } : stop
      )
      onChange(
        buildGradientString({
          ...gradient,
          stops: nextStops,
        })
      )
    },
    [activeStop, gradient, onChange, safeSelectedStopIndex, value]
  )

  const handlePreset = useCallback(
    (color: string) => {
      handleColorChange(color)
    },
    [handleColorChange]
  )

  const handleSetMode = useCallback(
    (mode: "solid" | GradientKind) => {
      if (mode === "solid") {
        onChange(baseSolidColor)
        return
      }

      const nextGradient: ParsedGradient = gradient
        ? { ...gradient, kind: mode }
        : {
            kind: mode,
            angle: 90,
            stops: [
              { color: baseSolidColor, position: 0 },
              { color: "#ffffff", position: 100 },
            ],
          }

      onChange(buildGradientString(nextGradient))
    },
    [baseSolidColor, gradient, onChange]
  )

  const handleAngleChange = useCallback(
    (angle: number) => {
      if (!gradient || gradient.kind !== "linear") {
        return
      }

      onChange(
        buildGradientString({
          ...gradient,
          angle,
        })
      )
    },
    [gradient, onChange]
  )

  const handlePositionChange = useCallback(
    (position: number) => {
      if (!gradient || !activeStop) {
        return
      }

      const nextStops = gradient.stops.map((stop, index) =>
        index === safeSelectedStopIndex ? { ...stop, position } : stop
      )

      onChange(
        buildGradientString({
          ...gradient,
          stops: nextStops,
        })
      )
    },
    [activeStop, gradient, onChange, safeSelectedStopIndex]
  )

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ?? "Pick color"}
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/12 transition hover:border-white/24",
            className
          )}
        >
          <span
            className={cn(
              "size-4 rounded-md border border-white/10",
              transparent &&
                "bg-[linear-gradient(45deg,#ffffff_25%,#e5e7eb_25%,#e5e7eb_50%,#ffffff_50%,#ffffff_75%,#e5e7eb_75%,#e5e7eb_100%)] bg-[length:8px_8px]"
            )}
            style={transparent ? undefined : { background: value }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[312px] rounded-2xl border border-white/10 bg-[var(--ps-panel-strong)] p-3 shadow-[var(--ps-shadow)]"
        sideOffset={8}
        align="start"
        onPointerDownOutside={(event) => {
          const target = event.target as HTMLElement | null
          if (target?.closest(".react-colorful")) {
            event.preventDefault()
          }
        }}
      >
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-black/10 p-1">
          <button
            type="button"
            onClick={() => handleSetMode("solid")}
            className={cn(
              "h-7 rounded-md text-xs transition",
              !gradient
                ? "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]"
            )}
          >
            Solid
          </button>
          <button
            type="button"
            onClick={() => handleSetMode("linear")}
            className={cn(
              "h-7 rounded-md text-xs transition",
              gradient?.kind === "linear"
                ? "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]"
            )}
          >
            Linear
          </button>
          <button
            type="button"
            onClick={() => handleSetMode("radial")}
            className={cn(
              "h-7 rounded-md text-xs transition",
              gradient?.kind === "radial"
                ? "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]"
            )}
          >
            Radial
          </button>
        </div>

        <HexColorPicker
          color={activeStop?.color ?? baseSolidColor}
          onChange={handleColorChange}
          style={{ width: "100%" }}
        />

        <div className="mt-2 flex items-center gap-2">
          <HexColorInput
            color={activeStop?.color ?? baseSolidColor}
            onChange={handleColorChange}
            prefixed
            className="h-7 flex-1 rounded-lg border border-white/10 bg-black/20 px-2 text-xs text-[var(--ps-text)] outline-none focus:border-[var(--ps-accent)]"
          />
          <Input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-7 w-[160px] rounded-lg border border-white/10 bg-black/20 px-2 text-[10px] text-[var(--ps-text)] outline-none focus:border-[var(--ps-accent)]"
          />
        </div>

        {gradient ? (
          <>
            <div className="mt-3 rounded-lg border border-white/10 p-2">
              <div className="mb-2 text-[10px] tracking-wide text-[var(--ps-text-dim)] uppercase">
                Gradient Preview
              </div>
              <div
                className="h-8 rounded-md border border-white/10"
                style={{ background: value }}
              />
            </div>

            <div className="mt-3 flex items-center gap-2">
              {gradient.stops.map((stop, index) => (
                <button
                  key={`${stop.color}-${index}`}
                  type="button"
                  onClick={() => setSelectedStopIndex(index)}
                  className={cn(
                    "flex h-8 min-w-0 items-center gap-2 rounded-md border px-2 text-xs",
                    safeSelectedStopIndex === index
                      ? "border-[var(--ps-accent)] text-[var(--ps-text)]"
                      : "border-white/10 text-[var(--ps-text-muted)]"
                  )}
                >
                  <span
                    className="size-3 rounded-full border border-white/20"
                    style={{ background: stop.color }}
                  />
                  {Math.round(stop.position)}%
                </button>
              ))}
            </div>

            <div className="mt-2">
              <div className="mb-1 text-[10px] tracking-wide text-[var(--ps-text-dim)] uppercase">
                Stop Position
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={activeStop?.position ?? 0}
                onChange={(event) =>
                  handlePositionChange(
                    Number.parseFloat(event.target.value) || 0
                  )
                }
                className="w-full"
              />
            </div>

            {gradient.kind === "linear" ? (
              <div className="mt-2">
                <div className="mb-1 text-[10px] tracking-wide text-[var(--ps-text-dim)] uppercase">
                  Direction ({Math.round(gradient.angle)}deg)
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={gradient.angle}
                  onChange={(event) =>
                    handleAngleChange(
                      Number.parseFloat(event.target.value) || 0
                    )
                  }
                  className="w-full"
                />
              </div>
            ) : null}
          </>
        ) : null}

        {allowTransparent ? (
          <button
            type="button"
            onClick={() => onChange("transparent")}
            className={cn(
              "mt-2 flex h-8 w-full items-center justify-center rounded-lg border text-xs transition",
              transparent
                ? "border-[var(--ps-accent)] bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                : "border-white/10 bg-black/10 text-[var(--ps-text-muted)] hover:border-white/20 hover:text-[var(--ps-text)]"
            )}
          >
            Transparent fill
          </button>
        ) : null}

        <div className="mt-2 flex gap-1.5">
          {PRESET_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => handlePreset(color)}
              className={cn(
                "size-5 rounded-md border transition hover:scale-110",
                value.toLowerCase() === color.toLowerCase()
                  ? "border-[var(--ps-accent)] ring-1 ring-[var(--ps-accent)]"
                  : "border-white/12"
              )}
              style={{ background: color }}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function PhotoStudioColorField({
  value,
  onChange,
  label,
  className,
  inputClassName,
  pickerClassName,
  allowTransparent = false,
}: PhotoStudioColorFieldProps) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <PhotoStudioColorPicker
        value={value}
        onChange={onChange}
        label={label}
        className={pickerClassName}
        allowTransparent={allowTransparent}
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-9 rounded-xl border-white/10 bg-black/20 px-3 text-xs text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)]",
          inputClassName
        )}
      />
    </div>
  )
}
