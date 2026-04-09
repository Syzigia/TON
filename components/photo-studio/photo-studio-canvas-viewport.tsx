"use client"

import Link from "next/link"
import { AlertTriangle, RefreshCw, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { PhotoStudioSurfaceState } from "@/types/photo-studio"

type PhotoStudioCanvasViewportProps = {
  projectId: string
  canvasRef: (node: HTMLCanvasElement | null) => void
  containerRef: (node: HTMLDivElement | null) => void
  surfaceState: PhotoStudioSurfaceState
  surfaceError: string | null
  busyLabel: string | null
  loadError: string | null
  assetLoadError: string | null
  lastAttemptedAssetPath: string | null
  onRetry: () => void
  onRetryAsset: () => void
}

export function PhotoStudioCanvasViewport({
  projectId,
  canvasRef,
  containerRef,
  surfaceState,
  surfaceError,
  busyLabel,
  loadError,
  assetLoadError,
  lastAttemptedAssetPath,
  onRetry,
  onRetryAsset,
}: PhotoStudioCanvasViewportProps) {
  return (
    <div
      ref={containerRef}
      className="photo-studio-grid relative flex flex-1 items-center justify-center overflow-hidden bg-[#161a1d]"
      style={{
        backgroundImage: `
          linear-gradient(45deg, rgba(0, 0, 0, 0.1) 25%, transparent 25%),
          linear-gradient(-45deg, rgba(0, 0, 0, 0.1) 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.1) 75%),
          linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.1) 75%)
        `,
        backgroundSize: "20px 20px",
        backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
      }}
    >
      <canvas ref={canvasRef} />

      {surfaceState === "booting" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#071014]/78 backdrop-blur-[2px]">
          <div className="rounded-[24px] border border-white/10 bg-[#10171b]/95 px-5 py-4 text-sm text-[var(--ps-text)] shadow-[var(--ps-shadow)]">
            Initializing studio surface...
          </div>
        </div>
      ) : null}

      {surfaceState === "failed" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#071014]/88 px-4">
          <div className="max-w-md rounded-[28px] border border-[var(--ps-border)] bg-[#10171b]/98 p-6 text-center shadow-[var(--ps-shadow)]">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[var(--ps-danger-soft)] text-[var(--ps-danger)]">
              <AlertTriangle className="size-5" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-[var(--ps-text)]">
              The canvas surface failed to start
            </h3>
            <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
              {surfaceError ??
                "Please retry the studio surface. The document is still safe."}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                asChild
                variant="outline"
                className="rounded-2xl border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
              >
                <Link href={`/dashboard/${projectId}`}>Back To Workspace</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-2xl border-[#19b8aa]/30 bg-[#19b8aa]/16 text-[#dcfffb] hover:bg-[#19b8aa]/22"
                onClick={onRetry}
              >
                <RefreshCw className="size-4" />
                Retry
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {busyLabel ? (
        <div className="absolute top-4 left-4 rounded-full border border-white/10 bg-[#0b1316]/90 px-3 py-2 text-xs text-[var(--ps-text-muted)] shadow-lg backdrop-blur-xl">
          {busyLabel}
        </div>
      ) : null}

      {loadError ? (
        <div className="absolute top-4 right-4 max-w-[320px] rounded-2xl border border-[var(--ps-danger)]/20 bg-[#170f11]/92 px-3 py-2 text-xs text-[var(--ps-danger)] shadow-lg backdrop-blur-xl">
          {loadError}
        </div>
      ) : null}

      {assetLoadError ? (
        <div className="absolute top-[68px] right-4 max-w-[360px] rounded-[22px] border border-[var(--ps-border-strong)] bg-[#0d171a]/92 p-3 text-xs text-[var(--ps-text)] shadow-lg backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-8 items-center justify-center rounded-xl bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]">
              <TriangleAlert className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium">Asset load issue</div>
              <div className="mt-1 text-[var(--ps-text-muted)]">
                {assetLoadError}
              </div>
              {lastAttemptedAssetPath ? (
                <div className="mt-2 truncate text-[10px] tracking-[0.14em] text-[var(--ps-text-dim)] uppercase">
                  {lastAttemptedAssetPath}
                </div>
              ) : null}
              <div className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-2xl border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
                  onClick={onRetryAsset}
                >
                  <RefreshCw className="size-4" />
                  Retry Asset
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
