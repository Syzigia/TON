"use client"

import { memo, useCallback, useEffect, useState } from "react"
import { formatBytes } from "@/lib/format-utils"
import { FileActionButtons } from "@/components/workspace/file-action-buttons"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type TextCardProps = {
  file: ProjectFileWithUrls
  onOpenPreview: (file: ProjectFileWithUrls) => void
}

const MAX_PREVIEW_BYTES = 4_000

export const TextCard = memo(function TextCard({
  file,
  onOpenPreview,
}: TextCardProps) {
  const handleExpand = useCallback(() => {
    onOpenPreview(file)
  }, [file, onOpenPreview])

  const [preview, setPreview] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!file.inlineUrl) {
      return
    }

    let cancelled = false

    fetch(file.inlineUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error("fetch failed")
        const text = await res.text()
        if (!cancelled) {
          setPreview(
            text.length > MAX_PREVIEW_BYTES
              ? text.slice(0, MAX_PREVIEW_BYTES)
              : text
          )
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [file.inlineUrl])

  const previewUnavailable = !file.inlineUrl || failed

  return (
    <div className="flex flex-col">
      {/* Text preview area */}
      <div
        className="relative w-full overflow-hidden bg-[#0f1317]"
        style={{ maxHeight: 280 }}
      >
        {previewUnavailable || preview === null ? (
          <div
            className="flex w-full items-center justify-center"
            style={{ minHeight: 120 }}
          >
            {previewUnavailable ? (
              <div className="text-sm text-[#6f8088]">
                Preview not available
              </div>
            ) : (
              <div className="size-4 animate-spin rounded-full border-2 border-white/20 border-t-white/60" />
            )}
          </div>
        ) : (
          <pre className="p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-[#c5d4da]">
            {preview}
          </pre>
        )}

        {/* Fade-out gradient at bottom */}
        {preview && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0f1317] to-transparent" />
        )}
      </div>

      {/* Info bar */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#171d21] p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#e6f0f3]">
            {file.name}
          </p>
          <p className="text-xs text-[#8ca0a8]">{formatBytes(file.size)}</p>
        </div>

        <FileActionButtons
          onExpand={handleExpand}
          downloadUrl={file.downloadUrl}
        />
      </div>
    </div>
  )
})
