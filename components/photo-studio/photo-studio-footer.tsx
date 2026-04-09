"use client"

import { Minimize, ZoomIn, ZoomOut } from "lucide-react"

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
  selectedCount,
  canvasWidth,
  canvasHeight,
  zoom,
  onFit,
  onZoomIn,
  onZoomOut,
}: PhotoStudioFooterProps) {
  return (
    <footer className="pointer-events-none absolute right-5 bottom-5 z-20 flex items-center gap-3 rounded-[22px] border border-white/10 bg-[#0c1316]/90 px-3 py-2 text-xs text-[var(--ps-text-muted)] shadow-[0_12px_30px_rgba(0,0,0,0.24)] backdrop-blur-xl">
      <span>{selectedCount} selected</span>
      <span>
        {canvasWidth} x {canvasHeight}
      </span>
      <div className="h-5 w-px bg-white/10" />
      <div className="pointer-events-auto flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onZoomOut}
        >
          <ZoomOut className="size-4" />
        </Button>
        <div className="min-w-12 text-center font-medium text-[var(--ps-text)]">
          {Math.round(zoom * 100)}%
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onZoomIn}
        >
          <ZoomIn className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onFit}
        >
          <Minimize className="size-4" />
        </Button>
      </div>
    </footer>
  )
}
