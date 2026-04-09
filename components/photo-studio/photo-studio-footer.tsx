"use client"

import { Play, ZoomIn, ZoomOut } from "lucide-react"

import { Button } from "@/components/ui/button"

type PhotoStudioFooterProps = {
  selectedCount: number
  canvasWidth: number
  canvasHeight: number
  zoom: number
  onFit: () => void
  onZoomIn: () => void
  onZoomOut: () => void
}

export function PhotoStudioFooter({
  zoom,
  onFit,
  onZoomIn,
  onZoomOut,
}: PhotoStudioFooterProps) {
  return (
    <footer className="pointer-events-none absolute right-0 bottom-0 left-0 z-20 flex h-14 items-center justify-between px-4 pb-2">
      {/* Left */}
      <div className="pointer-events-auto">
        <Button
          type="button"
          variant="ghost"
          className="h-8 gap-2 rounded bg-[var(--ps-panel-strong)] px-4 text-xs text-[var(--ps-text)] shadow-[var(--ps-shadow)] hover:bg-white/10"
        >
          <Play className="size-3 fill-current" />
          Pages
        </Button>
      </div>

      {/* Center - Zoom Controls */}
      <div className="pointer-events-auto flex items-center gap-1 rounded bg-[var(--ps-panel-strong)] px-1 py-1 shadow-[var(--ps-shadow)]">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-6 rounded text-[var(--ps-text)] hover:bg-white/10"
          onClick={onZoomOut}
        >
          <ZoomOut className="size-3.5" />
        </Button>
        <button
          type="button"
          onClick={onFit}
          className="min-w-[3rem] rounded py-1 text-center text-xs font-medium text-[var(--ps-text)] hover:bg-white/10"
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-6 rounded text-[var(--ps-text)] hover:bg-white/10"
          onClick={onZoomIn}
        >
          <ZoomIn className="size-3.5" />
        </Button>
      </div>

      {/* Right */}
      <div className="pointer-events-auto text-xs text-[var(--ps-text-dim)]">
        Powered by Studio
      </div>
    </footer>
  )
}
