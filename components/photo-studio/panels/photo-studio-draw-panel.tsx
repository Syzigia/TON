"use client"

import { MousePointer2, Pencil, Highlighter, PenTool } from "lucide-react"

import { PhotoStudioColorPicker } from "@/components/photo-studio/photo-studio-color-picker"
import { Slider } from "@/components/ui/slider"
import type { PhotoStudioDrawTool } from "@/types/photo-studio"

type PhotoStudioDrawPanelProps = {
  drawTool: PhotoStudioDrawTool
  brushWidth: number
  brushColor: string
  onDrawToolChange: (tool: PhotoStudioDrawTool) => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
}

const sliderTrackClass =
  "[&_[data-slot=slider-range]]:bg-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:size-3 [&_[data-slot=slider-thumb]]:border-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:rounded-full [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:rounded-full [&_[data-slot=slider-track]]:bg-white/10"

export function PhotoStudioDrawPanel({
  drawTool,
  brushWidth,
  brushColor,
  onDrawToolChange,
  onBrushWidthChange,
  onBrushColorChange,
}: PhotoStudioDrawPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-4 py-4">
        <h3 className="text-sm font-bold tracking-wider text-white uppercase">
          Tool
        </h3>
      </div>

      <div className="space-y-6 px-4 py-4">
        {/* Tool Selection — row 1: Selection + Pen */}
        <div className="flex w-full overflow-hidden rounded-md border border-[var(--ps-border)] bg-[var(--ps-panel-strong)]">
          <button
            type="button"
            className={`flex flex-1 items-center justify-center gap-2 border-r border-[var(--ps-border)] px-2 py-2.5 text-xs transition ${
              drawTool === "selection"
                ? "border-b-2 border-b-[var(--ps-accent)] bg-[var(--ps-accent)]/20 text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
            }`}
            onClick={() => onDrawToolChange("selection")}
          >
            <MousePointer2 className="size-4" />
            Selection
          </button>
          <button
            type="button"
            className={`flex flex-1 items-center justify-center gap-2 px-2 py-2.5 text-xs transition ${
              drawTool === "pen"
                ? "border-b-2 border-b-[var(--ps-accent)] bg-[var(--ps-accent)]/20 text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
            }`}
            onClick={() => onDrawToolChange("pen")}
          >
            <PenTool className="size-4" />
            Pen
          </button>
        </div>

        {/* Tool Selection — row 2: Brush + Highlighter */}
        <div className="flex w-full overflow-hidden rounded-md border border-[var(--ps-border)] bg-[var(--ps-panel-strong)]">
          <button
            type="button"
            className={`flex flex-1 items-center justify-center gap-2 border-r border-[var(--ps-border)] px-2 py-2.5 text-xs transition ${
              drawTool === "brush"
                ? "border-b-2 border-b-[var(--ps-accent)] bg-[var(--ps-accent)]/20 text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
            }`}
            onClick={() => onDrawToolChange("brush")}
          >
            <Pencil className="size-4" />
            Brush
          </button>
          <button
            type="button"
            className={`flex flex-1 items-center justify-center gap-2 px-2 py-2.5 text-xs transition ${
              drawTool === "highlighter"
                ? "border-b-2 border-b-[var(--ps-accent)] bg-[var(--ps-accent)]/20 text-[var(--ps-accent)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
            }`}
            onClick={() => onDrawToolChange("highlighter")}
          >
            <Highlighter className="size-4" />
            Highlighter
          </button>
        </div>

        {/* Stroke Width */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--ps-text)]">
              Stroke Width
            </span>
            <div className="flex h-8 w-16 items-center justify-center rounded-md border border-[var(--ps-border-strong)] bg-black/20 text-sm text-[var(--ps-text)]">
              {brushWidth}
            </div>
          </div>
          <Slider
            min={1}
            max={100}
            step={1}
            value={[brushWidth]}
            onValueChange={([v]) => onBrushWidthChange(v)}
            className={sliderTrackClass}
          />
        </div>

        {/* Color */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--ps-text)]">
              Color
            </span>
            <div className="h-8 w-10 overflow-hidden rounded-sm border border-[var(--ps-border-strong)]">
              <PhotoStudioColorPicker
                value={brushColor}
                onChange={onBrushColorChange}
                label="Brush color"
                className="h-full w-full border-0 p-0"
              />
            </div>
          </div>
        </div>

        {/* Pen tool tips */}
        {drawTool === "pen" && (
          <div className="rounded-md border border-[var(--ps-border)] bg-white/5 px-3 py-2.5 text-xs text-[var(--ps-text-muted)] space-y-1">
            <div className="font-medium text-[var(--ps-text)]">Pen tool</div>
            <div>Click to add anchor points</div>
            <div>Click + drag to create curves</div>
            <div>Click first point to close path</div>
            <div>Double-click or Esc to finish</div>
          </div>
        )}
</div>
    </div>
  )
}
