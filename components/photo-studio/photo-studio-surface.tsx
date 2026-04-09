"use client"

import { PhotoStudioCanvasViewport } from "@/components/photo-studio/photo-studio-canvas-viewport"
import { PhotoStudioFooter } from "@/components/photo-studio/photo-studio-footer"
import type { PhotoStudioSurfaceState } from "@/types/photo-studio"

type PhotoStudioSurfaceProps = {
  projectId: string
  canvasRef: (node: HTMLCanvasElement | null) => void
  containerRef: (node: HTMLDivElement | null) => void
  surfaceState: PhotoStudioSurfaceState
  surfaceError: string | null
  busyLabel: string | null
  loadError: string | null
  assetLoadError: string | null
  lastAttemptedAssetPath: string | null
  onRetrySurface: () => void
  onRetryAsset: () => void
  selectedCount: number
  canvasWidth: number
  canvasHeight: number
  zoom: number
  onFit: () => void
  onZoomIn: () => void
  onZoomOut: () => void
}

export function PhotoStudioSurface({
  projectId,
  canvasRef,
  containerRef,
  surfaceState,
  surfaceError,
  busyLabel,
  loadError,
  assetLoadError,
  lastAttemptedAssetPath,
  onRetrySurface,
  onRetryAsset,
  selectedCount,
  canvasWidth,
  canvasHeight,
  zoom,
  onFit,
  onZoomIn,
  onZoomOut,
}: PhotoStudioSurfaceProps) {
  return (
    <main className="relative flex min-h-[720px] flex-1 overflow-hidden bg-transparent">
      <PhotoStudioCanvasViewport
        projectId={projectId}
        canvasRef={canvasRef}
        containerRef={containerRef}
        surfaceState={surfaceState}
        surfaceError={surfaceError}
        busyLabel={busyLabel}
        loadError={loadError}
        assetLoadError={assetLoadError}
        lastAttemptedAssetPath={lastAttemptedAssetPath}
        onRetry={onRetrySurface}
        onRetryAsset={onRetryAsset}
      />
      <PhotoStudioFooter
        selectedCount={selectedCount}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        zoom={zoom}
        onFit={onFit}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
      />
    </main>
  )
}
