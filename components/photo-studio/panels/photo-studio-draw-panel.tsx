"use client"

import { Pencil } from "lucide-react"

import { PhotoStudioColorPicker } from "@/components/photo-studio/photo-studio-color-picker"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"

type PhotoStudioDrawPanelProps = {
  isDrawing: boolean
  brushWidth: number
  brushColor: string
  onToggleDrawing: () => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
}

const sliderTrackClass =
  "[&_[data-slot=slider-range]]:bg-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:size-3 [&_[data-slot=slider-thumb]]:border-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:rounded-full [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:rounded-full [&_[data-slot=slider-track]]:bg-white/10"

export function PhotoStudioDrawPanel({
  isDrawing,
  brushWidth,
  brushColor,
  onToggleDrawing,
  onBrushWidthChange,
  onBrushColorChange,
}: PhotoStudioDrawPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-4 py-4">
        <h3 className="text-sm font-medium text-[var(--ps-text)]">
          Freehand Draw
        </h3>
        <p className="mt-1 text-[11px] text-[var(--ps-text-dim)]">
          Draw directly on the canvas with a brush
        </p>
      </div>

      <div className="space-y-5 px-4 py-4">
        <Button
          type="button"
          variant={isDrawing ? "default" : "outline"}
          className={
            isDrawing
              ? "w-full rounded-xl bg-[var(--ps-accent)] text-white hover:bg-[var(--ps-accent)]/90"
              : "w-full rounded-xl border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
          }
          onClick={onToggleDrawing}
        >
          <Pencil className="size-4" />
          {isDrawing ? "Stop Drawing" : "Start Drawing"}
        </Button>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs text-[var(--ps-text-muted)]">
              Brush Size
            </span>
            <span className="text-[11px] tabular-nums text-[var(--ps-text-dim)]">
              {brushWidth}px
            </span>
          </div>
          <Slider
            min={1}
            max={50}
            step={1}
            value={[brushWidth]}
            onValueChange={([v]) => onBrushWidthChange(v)}
            className={sliderTrackClass}
          />
        </div>

        <div>
          <span className="mb-2 block text-xs text-[var(--ps-text-muted)]">
            Brush Color
          </span>
          <div className="flex items-center gap-3">
            <PhotoStudioColorPicker
              value={brushColor}
              onChange={onBrushColorChange}
              label="Brush color"
            />
            <span className="text-xs text-[var(--ps-text-dim)]">
              {brushColor}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
