"use client"

import { memo, useCallback, useState } from "react"
import { FileImage } from "lucide-react"
import { formatBytes } from "@/lib/format-utils"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import { FileActionButtons } from "@/components/workspace/file-action-buttons"
import { ProgressiveImage } from "@/components/ui/progressive-image"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type ImageCardProps = {
  projectId: string
  file: ProjectFileWithUrls
  imageMetadata: { width: number; height: number } | undefined
  onOpenPreview: (file: ProjectFileWithUrls) => void
  onRegisterImageMetadata: (path: string, width: number, height: number) => void
}

export const ImageCard = memo(function ImageCard({
  projectId,
  file,
  imageMetadata,
  onOpenPreview,
  onRegisterImageMetadata,
}: ImageCardProps) {
  const handleExpand = useCallback(() => {
    onOpenPreview(file)
  }, [file, onOpenPreview])
  const [hasError, setHasError] = useState(false)

  const previewSrc = buildProjectImageUrl(projectId, file.path, {
    width: 720,
    quality: 68,
    version: file.modifiedAt,
  })
  const placeholderSrc =
    file.imageBlurDataUrl ??
    buildProjectImageUrl(projectId, file.path, {
      width: 36,
      quality: 42,
      version: file.modifiedAt,
    })
  const downloadHref = buildProjectImageUrl(projectId, file.path, {
    version: file.modifiedAt,
    download: true,
  })

  return (
    <div className="flex flex-col">
      {/* Image preview -- natural aspect ratio, capped height */}
      <div className="relative max-h-[420px] w-full overflow-hidden bg-[#111417]">
        {hasError ? (
          <div
            className="flex w-full items-center justify-center py-16"
            aria-hidden
            style={{
              aspectRatio: imageMetadata
                ? `${imageMetadata.width}/${imageMetadata.height}`
                : file.imageWidth && file.imageHeight
                  ? `${file.imageWidth}/${file.imageHeight}`
                  : "1/1",
            }}
          >
            <FileImage className="size-10 text-[#3a4a52]" />
          </div>
        ) : (
          <ProgressiveImage
            src={previewSrc}
            placeholderSrc={placeholderSrc}
            alt={file.name}
            loading="lazy"
            decoding="async"
            containerStyle={{
              aspectRatio: imageMetadata
                ? `${imageMetadata.width}/${imageMetadata.height}`
                : file.imageWidth && file.imageHeight
                  ? `${file.imageWidth}/${file.imageHeight}`
                  : "1/1",
              maxHeight: "420px",
            }}
            imageClassName="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            onLoad={(event) =>
              onRegisterImageMetadata(
                file.path,
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight
              )
            }
            onError={() => setHasError(true)}
          />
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
              : file.imageWidth && file.imageHeight
                ? ` \u00b7 ${file.imageWidth}\u00d7${file.imageHeight}`
                : ""}
          </p>
        </div>

        <FileActionButtons onExpand={handleExpand} downloadUrl={downloadHref} />
      </div>
    </div>
  )
})
