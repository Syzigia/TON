"use client"

import { Input } from "@/components/ui/input"

type PhotoStudioSettingsPanelProps = {
  canvasWidth: number
  canvasHeight: number
  canvasBackground: string
  onCanvasWidthChange: (value: number) => void
  onCanvasHeightChange: (value: number) => void
  onCanvasBackgroundChange: (value: string) => void
}

const PRESETS = [
  ["Square", 1600, 1600],
  ["Portrait", 1200, 1600],
  ["Landscape", 1600, 1200],
  ["Story", 1080, 1920],
] as const

export function PhotoStudioSettingsPanel({
  canvasWidth,
  canvasHeight,
  canvasBackground,
  onCanvasWidthChange,
  onCanvasHeightChange,
  onCanvasBackgroundChange,
}: PhotoStudioSettingsPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Canvas
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Adjust the artboard size and surface color for the current document.
        </p>
      </div>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          {PRESETS.map(([label, width, height]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                onCanvasWidthChange(width)
                onCanvasHeightChange(height)
              }}
              className="rounded-[22px] border border-white/8 bg-[var(--ps-panel-strong)] px-4 py-3 text-left transition hover:border-[var(--ps-border-strong)] hover:bg-[#162125]"
            >
              <div className="text-sm font-medium text-[var(--ps-text)]">
                {label}
              </div>
              <div className="mt-1 text-xs text-[var(--ps-text-muted)]">
                {width} x {height}
              </div>
            </button>
          ))}
        </div>

        <label className="grid gap-2">
          <span className="text-xs font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Width
          </span>
          <Input
            type="number"
            value={canvasWidth}
            onChange={(event) =>
              onCanvasWidthChange(Number(event.target.value) || canvasWidth)
            }
            className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)]"
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Height
          </span>
          <Input
            type="number"
            value={canvasHeight}
            onChange={(event) =>
              onCanvasHeightChange(Number(event.target.value) || canvasHeight)
            }
            className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)]"
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Background
          </span>
          <div className="flex items-center gap-3 rounded-[22px] border border-white/10 bg-black/20 p-2">
            <input
              type="color"
              value={canvasBackground}
              onChange={(event) => onCanvasBackgroundChange(event.target.value)}
              className="h-10 w-12 border border-white/10 bg-transparent"
            />
            <Input
              value={canvasBackground}
              onChange={(event) => onCanvasBackgroundChange(event.target.value)}
              className="h-10 border-none bg-transparent px-1 text-[var(--ps-text)] shadow-none"
            />
          </div>
        </label>
      </div>
    </div>
  )
}
