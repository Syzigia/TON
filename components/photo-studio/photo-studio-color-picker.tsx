"use client"

import { useCallback } from "react"
import { HexColorPicker, HexColorInput } from "react-colorful"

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

export function PhotoStudioColorPicker({
  value,
  onChange,
  label,
  className,
  allowTransparent = false,
}: PhotoStudioColorPickerProps) {
  const transparent = isTransparentColor(value)
  const pickerColor = transparent ? "#ffffff" : value
  const handlePreset = useCallback(
    (color: string) => {
      onChange(color)
    },
    [onChange]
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
            style={transparent ? undefined : { backgroundColor: value }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[232px] rounded-2xl border border-white/10 bg-[var(--ps-panel-strong)] p-3 shadow-[var(--ps-shadow)]"
        sideOffset={8}
        align="start"
        onPointerDownOutside={(event) => {
          const target = event.target as HTMLElement | null
          if (target?.closest(".react-colorful")) {
            event.preventDefault()
          }
        }}
      >
        <HexColorPicker
          color={pickerColor}
          onChange={onChange}
          style={{ width: "100%" }}
        />
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[10px] font-medium text-[var(--ps-text-dim)]">
            HEX
          </span>
          <HexColorInput
            color={pickerColor}
            onChange={onChange}
            prefixed
            className="h-7 flex-1 rounded-lg border border-white/10 bg-black/20 px-2 text-xs text-[var(--ps-text)] outline-none focus:border-[var(--ps-accent)]"
          />
        </div>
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
              style={{ backgroundColor: color }}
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
