"use client"

import { memo, useCallback } from "react"
import { FileImage } from "lucide-react"
import { formatBytes } from "@/lib/format-utils"
import { FileActionButtons } from "@/components/workspace/file-action-buttons"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type ImageCardProps = {
  file: ProjectFileWithUrls
  imageMetadata: { width: number; height: number } | undefined
  onOpenPreview: (file: ProjectFileWithUrls) => void
  onRegisterImageMetadata: (path: string, width: number, height: number) => void
}

export const ImageCard = memo(function ImageCard({
  file,
  imageMetadata,
  onOpenPreview,
  onRegisterImageMetadata,
}: ImageCardProps) {
  const handleExpand = useCallback(() => {
    onOpenPreview(file)
  }, [file, onOpenPreview])

  return (
    <div className="flex flex-col">
      {/* Image preview -- natural aspect ratio, capped height */}
      <div className="relative max-h-[420px] w-full overflow-hidden bg-[#111417]">
        {file.inlineUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={file.inlineUrl}
              alt={file.name}
              className="w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              style={{
                aspectRatio: imageMetadata
                  ? `${imageMetadata.width}/${imageMetadata.height}`
                  : "1/1",
                maxHeight: "420px",
              }}
              onLoad={(event) =>
                onRegisterImageMetadata(
                  file.path,
                  event.currentTarget.naturalWidth,
                  event.currentTarget.naturalHeight
                )
              }
              onError={(event) => {
                const img = event.currentTarget
                img.style.display = "none"
                const fallback = img.nextElementSibling as HTMLElement | null
                if (fallback) fallback.style.display = "flex"
              }}
            />
            {/* Error fallback (hidden by default, shown via onError) */}
            <div
              className="hidden w-full items-center justify-center py-16"
              aria-hidden
            >
              <FileImage className="size-10 text-[#3a4a52]" />
            </div>
          </>
        ) : (
          /* Loading skeleton */
          <div
            className="flex max-h-[420px] w-full items-center justify-center"
            style={{
              aspectRatio: imageMetadata
                ? `${imageMetadata.width}/${imageMetadata.height}`
                : "1/1",
            }}
          >
            <div className="flex flex-col items-center gap-2">
              <div className="size-10 animate-pulse rounded-lg bg-white/6" />
              <span className="text-[10px] text-[#4a5a62]">Cargando...</span>
            </div>
          </div>
        )}
      </div>

      {/* Info bar below the image -- matches video/PDF style */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#171d21] p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#e6f0f3]">
            {file.name}
          </p>
          <p className="text-xs text-[#8ca0a8]">
            {formatBytes(file.size)}
            {imageMetadata
              ? ` \u00b7 ${imageMetadata.width}\u00d7${imageMetadata.height}`
              : ""}
          </p>
        </div>

        <FileActionButtons
          onExpand={handleExpand}
          downloadUrl={file.downloadUrl}
        />
      </div>
    </div>
  )
})
