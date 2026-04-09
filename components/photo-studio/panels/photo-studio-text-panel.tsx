"use client"

import { AlignLeft, Heading1, Pilcrow, Type } from "lucide-react"

import { Button } from "@/components/ui/button"

type PhotoStudioTextPanelProps = {
  onAddText: (preset?: {
    text?: string
    width?: number
    fill?: string
    fontFamily?: string
    fontSize?: number
    fontWeight?: string
    fontStyle?: string
  }) => void
}

const PRESETS = [
  {
    label: "Poster Title",
    icon: Heading1,
    preset: {
      text: "Poster Title",
      fontFamily: "Palatino Linotype",
      fontSize: 68,
      fontWeight: "700",
      width: 360,
    },
  },
  {
    label: "Caption",
    icon: Type,
    preset: {
      text: "Short caption",
      fontFamily: "Trebuchet MS",
      fontSize: 26,
      fontWeight: "600",
      width: 420,
    },
  },
  {
    label: "Body Copy",
    icon: Pilcrow,
    preset: {
      text: "Body copy",
      fontFamily: "Helvetica Neue",
      fontSize: 18,
      fontWeight: "400",
      width: 420,
    },
  },
]

export function PhotoStudioTextPanel({ onAddText }: PhotoStudioTextPanelProps) {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Text
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Add bold editorial blocks and refine them directly on the canvas.
        </p>
      </div>
      <div className="grid gap-3 p-4">
        {PRESETS.map(({ label, icon: Icon, preset }) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            className="h-auto justify-start rounded-[22px] border-white/8 bg-[var(--ps-panel-strong)] px-4 py-4 text-left text-[var(--ps-text)] hover:border-[var(--ps-border-strong)] hover:bg-[#162125]"
            onClick={() => onAddText(preset)}
          >
            <div className="mr-3 flex size-9 items-center justify-center rounded-xl bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]">
              <Icon className="size-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-[var(--ps-text)]">
                {label}
              </div>
              <div className="text-xs text-[var(--ps-text-muted)]">
                Insert styled text block
              </div>
            </div>
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          className="justify-start rounded-[22px] border-white/8 bg-black/10 text-[var(--ps-text)] hover:border-[var(--ps-border-strong)] hover:bg-[#162125]"
          onClick={() => onAddText()}
        >
          <AlignLeft className="size-4" />
          Add custom text
        </Button>
      </div>
    </div>
  )
}
