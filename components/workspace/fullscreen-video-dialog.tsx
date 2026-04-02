"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Download, Pause, Play, Volume2, VolumeX, X } from "lucide-react"
import { formatDuration } from "@/lib/format-utils"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type FullscreenVideoDialogProps = {
  file: ProjectFileWithUrls | null
  open: boolean
  onClose: () => void
}

/**
 * Fullscreen video dialog with INTERNAL player state.
 * The timeupdate listener fires at ~4Hz and now only re-renders this dialog,
 * not the entire page component.
 */
export function FullscreenVideoDialog({
  file,
  open,
  onClose,
}: FullscreenVideoDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playerState, setPlayerState] = useState({
    duration: 0,
    currentTime: 0,
    isPlaying: false,
    volume: 1,
    muted: false,
  })

  // Sync video element events to local state
  useEffect(() => {
    const videoElement = videoRef.current
    if (!videoElement || !open) return

    const sync = () => {
      setPlayerState({
        duration: Number.isFinite(videoElement.duration)
          ? videoElement.duration
          : 0,
        currentTime: videoElement.currentTime,
        isPlaying: !videoElement.paused,
        volume: videoElement.volume,
        muted: videoElement.muted,
      })
    }

    sync()
    const eventNames = [
      "timeupdate",
      "loadedmetadata",
      "play",
      "pause",
      "volumechange",
    ] as const

    for (const eventName of eventNames) {
      videoElement.addEventListener(eventName, sync)
    }

    void videoElement.play().catch(() => undefined)

    return () => {
      for (const eventName of eventNames) {
        videoElement.removeEventListener(eventName, sync)
      }
    }
  }, [open, file?.inlineUrl])

  function togglePlayback() {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      void v.play().catch(() => undefined)
    } else {
      v.pause()
    }
  }

  function handleSeek(seconds: number) {
    const v = videoRef.current
    if (v) v.currentTime = seconds
  }

  function handleVolume(volume: number) {
    const v = videoRef.current
    if (!v) return
    const clamped = Math.max(0, Math.min(1, volume))
    v.volume = clamped
    v.muted = clamped === 0
  }

  function toggleMute() {
    const v = videoRef.current
    if (v) v.muted = !v.muted
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-w-[min(96vw,1280px)] rounded-2xl border-white/12 bg-[#0d1114] p-3"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{file?.name ?? "Reproductor"}</DialogTitle>
        </DialogHeader>

        <div className="overflow-hidden rounded-xl border border-white/12 bg-black">
          <div className="relative aspect-video w-full bg-black">
            {file?.inlineUrl ? (
              <video
                ref={videoRef}
                src={file.inlineUrl}
                className="h-full w-full object-contain"
                playsInline
                preload="metadata"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#8ea0a8]">
                Cargando video...
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-white/10 bg-[#11161a] px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-[#dce9ee]">
                {file?.name ?? "Video"}
              </p>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={togglePlayback}
                  className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                >
                  {playerState.isPlaying ? (
                    <Pause className="size-3.5" />
                  ) : (
                    <Play className="size-3.5" />
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={toggleMute}
                  className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                >
                  {playerState.muted || playerState.volume === 0 ? (
                    <VolumeX className="size-3.5" />
                  ) : (
                    <Volume2 className="size-3.5" />
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={onClose}
                  className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="min-w-[3rem] text-xs text-[#9eb1ba]">
                {formatDuration(playerState.currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(playerState.duration, 0.001)}
                step={0.1}
                value={Math.min(playerState.currentTime, playerState.duration)}
                onChange={(event) =>
                  handleSeek(Number(event.currentTarget.value))
                }
                className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/25"
              />
              <span className="min-w-[3rem] text-right text-xs text-[#9eb1ba]">
                {formatDuration(playerState.duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Volume2 className="size-4 text-[#9eb1ba]" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={playerState.muted ? 0 : playerState.volume}
                onChange={(event) =>
                  handleVolume(Number(event.currentTarget.value))
                }
                className="h-1 w-32 cursor-pointer appearance-none rounded-full bg-white/25"
              />

              {file?.downloadUrl && (
                <a
                  href={file.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto"
                >
                  <Button
                    type="button"
                    className="rounded-lg border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    <Download className="size-4" />
                    Descargar
                  </Button>
                </a>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
