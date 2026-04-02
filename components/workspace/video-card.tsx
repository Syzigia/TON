"use client"

import { memo, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Download, Expand, Pause, Play } from "lucide-react"
import { formatBytes, formatDuration } from "@/lib/format-utils"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type VideoCardProps = {
  file: ProjectFileWithUrls
  fileDuration: number | undefined
  isPlaying: boolean
  onTogglePlayback: (file: ProjectFileWithUrls) => void
  onExpandFullscreen: (file: ProjectFileWithUrls) => void
  onRegisterDuration: (path: string, duration: number) => void
  onPlayStateChange: (path: string, playing: boolean) => void
  cardVideoRef: (path: string, el: HTMLVideoElement | null) => void
}

export const VideoCard = memo(function VideoCard({
  file,
  fileDuration,
  isPlaying,
  onTogglePlayback,
  onExpandFullscreen,
  onRegisterDuration,
  onPlayStateChange,
  cardVideoRef,
}: VideoCardProps) {
  const handleTogglePlayback = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation()
      onTogglePlayback(file)
    },
    [file, onTogglePlayback]
  )

  const handleExpand = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation()
      onExpandFullscreen(file)
    },
    [file, onExpandFullscreen]
  )

  return (
    <>
      <div
        className="relative w-full overflow-hidden bg-black/30"
        style={{ aspectRatio: "16/9" }}
      >
        {file.inlineUrl ? (
          <video
            ref={(element) => {
              cardVideoRef(file.path, element)
            }}
            src={file.inlineUrl}
            className="h-full w-full object-cover"
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) =>
              onRegisterDuration(file.path, event.currentTarget.duration)
            }
            onPlay={() => onPlayStateChange(file.path, true)}
            onPause={() => onPlayStateChange(file.path, false)}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[#6f8088]">
            Preview no disponible
          </div>
        )}
      </div>

      <div className="bg-gradient-to-t from-black/75 to-transparent p-3">
        <p className="truncate text-sm font-semibold text-[#edf6f8]">
          {file.name}
        </p>
        <div className="mt-1 flex items-center justify-between text-xs text-[#b7c7cc]">
          <span>{formatBytes(file.size)}</span>
          <span>{formatDuration(fileDuration)}</span>
        </div>
      </div>

      <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={handleTogglePlayback}
          className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
        >
          {isPlaying ? (
            <Pause className="size-3.5" />
          ) : (
            <Play className="size-3.5" />
          )}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={handleExpand}
          className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
        >
          <Expand className="size-3.5" />
        </Button>

        {file.downloadUrl && (
          <a
            href={file.downloadUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
            >
              <Download className="size-3.5" />
            </Button>
          </a>
        )}
      </div>
    </>
  )
})
