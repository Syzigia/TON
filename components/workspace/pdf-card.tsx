"use client"

import { memo, useCallback } from "react"
import { formatBytes } from "@/lib/format-utils"
import { FileActionButtons } from "@/components/workspace/file-action-buttons"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type PdfCardProps = {
  file: ProjectFileWithUrls
  onOpenPreview: (file: ProjectFileWithUrls) => void
}

export const PdfCard = memo(function PdfCard({
  file,
  onOpenPreview,
}: PdfCardProps) {
  const handleExpand = useCallback(() => {
    onOpenPreview(file)
  }, [file, onOpenPreview])

  return (
    <div className="flex flex-col">
      <div
        className="relative w-full overflow-hidden bg-[#0f1317]"
        style={{ aspectRatio: "5/6" }}
      >
        {file.inlineUrl ? (
          <iframe
            src={`${file.inlineUrl}#toolbar=0&navpanes=0&scrollbar=0`}
            title={file.name}
            className="h-full w-full"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[#6f8088]">
            Preview no disponible
          </div>
        )}
      </div>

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
