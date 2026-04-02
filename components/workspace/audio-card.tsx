"use client"

import { memo, useCallback, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Download, Pause, Play } from "lucide-react"
import { formatBytes, formatDuration } from "@/lib/format-utils"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type AudioCardProps = {
  file: ProjectFileWithUrls
  fileDuration: number | undefined
  isPlaying: boolean
  onTogglePlayback: (file: ProjectFileWithUrls) => void
  onRegisterDuration: (path: string, duration: number) => void
  onPlayStateChange: (path: string, playing: boolean) => void
  audioRef: (path: string, el: HTMLAudioElement | null) => void
}

/**
 * Audio card with INTERNAL progress state. The onTimeUpdate fires at ~4Hz
 * and now only causes this leaf component to re-render -- not the entire page.
 */
export const AudioCard = memo(function AudioCard({
  file,
  fileDuration,
  isPlaying,
  onTogglePlayback,
  onRegisterDuration,
  onPlayStateChange,
  audioRef,
}: AudioCardProps) {
  // Progress state is local -- high-frequency updates stay in this leaf
  const [progress, setProgress] = useState(0)
  const audioElRef = useRef<HTMLAudioElement | null>(null)

  const handleTogglePlayback = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation()
      onTogglePlayback(file)
    },
    [file, onTogglePlayback]
  )

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation()
    const time = Number(e.target.value)
    if (audioElRef.current) {
      audioElRef.current.currentTime = time
    }
    setProgress(time)
  }, [])

  return (
    <div className="flex h-24 flex-col justify-center p-3">
      <audio
        ref={(element) => {
          audioElRef.current = element
          audioRef(file.path, element)
        }}
        src={file.inlineUrl ?? undefined}
        preload="metadata"
        onLoadedMetadata={(event) =>
          onRegisterDuration(file.path, event.currentTarget.duration)
        }
        onTimeUpdate={(event) => {
          const currentTime =
            (event.currentTarget as HTMLAudioElement)?.currentTime ?? 0
          setProgress(currentTime)
        }}
        onPlay={() => onPlayStateChange(file.path, true)}
        onPause={() => onPlayStateChange(file.path, false)}
        onEnded={() => onPlayStateChange(file.path, false)}
      />

      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={handleTogglePlayback}
          className="btn-teal-glow shrink-0 rounded-full border border-white/15 bg-[#01aa99]/15 text-[#01aa99] hover:bg-[#01aa99]/30 hover:text-white"
        >
          {isPlaying ? (
            <Pause className="size-4" />
          ) : (
            <Play className="size-4" />
          )}
        </Button>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-[#e6f0f3]">
              {file.name}
            </p>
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
                  className="shrink-0 rounded-md text-[#8ca0a8] hover:bg-black/25 hover:text-[#c4d3d8]"
                >
                  <Download className="size-3.5" />
                </Button>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[#8ca0a8]">
            <span className="w-10 tabular-nums">
              {formatDuration(progress || 0)}
            </span>
            <input
              type="range"
              min={0}
              max={fileDuration || 100}
              value={progress || 0}
              step="any"
              onClick={(e) => e.stopPropagation()}
              onChange={handleSeek}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-black/30 accent-[#01aa99]"
            />
            <span className="w-10 text-right tabular-nums">
              {formatDuration(fileDuration)}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
})
