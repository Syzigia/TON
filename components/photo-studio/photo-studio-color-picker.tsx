"use client"

import dynamic from "next/dynamic"

import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const PhotoStudioColorPickerContent = dynamic(
  () =>
    import("@/components/photo-studio/photo-studio-color-picker-content").then(
      (module) => ({
        default: module.PhotoStudioColorPickerContent,
      })
    ),
  {
    ssr: false,
    loading: () => (
      <div className="py-8 text-center text-xs text-[var(--ps-text-muted)]">
        Loading color picker...
      </div>
    ),
  }
)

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
        <PhotoStudioColorPickerContent
          value={value}
          onChange={onChange}
          allowTransparent={allowTransparent}
        />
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
