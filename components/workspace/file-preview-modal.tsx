"use client"

import { Download } from "lucide-react"
import Lightbox from "yet-another-react-lightbox"
import Zoom from "yet-another-react-lightbox/plugins/zoom"

import "yet-another-react-lightbox/styles.css"

import { Button } from "@/components/ui/button"
import { ProgressiveImage } from "@/components/ui/progressive-image"
import { formatBytes, formatFileDate } from "@/lib/format-utils"
import { buildProjectImageUrl } from "@/lib/project-image-url"

type PreviewKind = "pdf" | "image" | "video" | "audio" | "other"

type PreviewFile = {
  path: string
  name: string
  size: number
  modifiedAt: string | null
  kind: PreviewKind
  inlineUrl: string | null
  downloadUrl: string | null
  imageBlurDataUrl?: string | null
}

type FilePreviewModalProps = {
  open: boolean
  projectId: string
  file: PreviewFile | null
  onOpenChange: (open: boolean) => void
}

export function FilePreviewModal({
  open,
  projectId,
  file,
  onOpenChange,
}: FilePreviewModalProps) {
  const canShowImage = file?.kind === "image" && Boolean(file.inlineUrl)

  if (!open || !file) return null

  const imagePreviewSrc = buildProjectImageUrl(projectId, file.path, {
    width: 1600,
    quality: 84,
    version: file.modifiedAt,
  })
  const imagePlaceholderSrc = buildProjectImageUrl(projectId, file.path, {
    width: 48,
    quality: 40,
    version: file.modifiedAt,
  })
  const imageDownloadHref = buildProjectImageUrl(projectId, file.path, {
    version: file.modifiedAt,
    download: true,
  })

  if (file.kind === "image") {
    return (
      <Lightbox
        open={open}
        close={() => onOpenChange(false)}
        plugins={[Zoom]}
        carousel={{ finite: true }}
        controller={{ closeOnBackdropClick: true }}
        styles={{
          container: { backgroundColor: "rgba(8, 12, 16, 0.9)" },
        }}
        slides={[{ src: imagePreviewSrc, alt: file.name }]}
        render={{
          buttonPrev: () => null,
          buttonNext: () => null,
          slide: () => (
            <div className="mx-auto flex h-[min(88svh,980px)] w-[min(92vw,1380px)] flex-col items-center justify-center gap-3 p-3 sm:p-4">
              {/* Image — centered, max size constrained */}
              <ProgressiveImage
                src={imagePreviewSrc}
                placeholderSrc={file.imageBlurDataUrl ?? imagePlaceholderSrc}
                alt={file.name}
                decoding="async"
                containerClassName="max-h-[calc(min(88svh,980px)-100px)] max-w-full rounded-xl"
                imageClassName="max-h-[calc(min(88svh,980px)-100px)] max-w-full rounded-xl object-contain"
              />

              {/* Info bar below the image */}
              <div className="flex w-full max-w-[1100px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10161c]/88 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#dce9ee]">
                    {file.name}
                  </p>
                  <p className="text-xs text-[#8da0a8]">
                    {formatBytes(file.size)} · {formatFileDate(file.modifiedAt)}
                  </p>
                </div>

                <a href={imageDownloadHref} target="_blank" rel="noreferrer">
                  <Button
                    type="button"
                    className="rounded-lg border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    <Download className="size-4" />
                    Download
                  </Button>
                </a>
              </div>
            </div>
          ),
        }}
      />
    )
  }

  return (
    <Lightbox
      open={open}
      close={() => onOpenChange(false)}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      styles={{
        container: { backgroundColor: "rgba(8, 12, 16, 0.9)" },
      }}
      slides={[{ src: "" }]}
      render={{
        buttonPrev: () => null,
        buttonNext: () => null,
        slide: () => (
          <div className="mx-auto flex h-[min(88svh,980px)] w-[min(92vw,1380px)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#11161a] p-3 sm:p-4">
            <div className="grid flex-1 place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#0d1114]">
              {file.kind === "pdf" && file.inlineUrl ? (
                <iframe
                  src={file.inlineUrl}
                  title={file.name}
                  className="h-full w-full"
                />
              ) : file.kind === "video" && file.inlineUrl ? (
                <video
                  src={file.inlineUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : file.kind === "audio" && file.inlineUrl ? (
                <div className="w-full max-w-2xl rounded-xl border border-white/12 bg-black/20 p-4">
                  <p className="mb-2 truncate text-sm font-semibold text-[#dce9ee]">
                    {file.name}
                  </p>
                  <audio src={file.inlineUrl} controls className="w-full" />
                </div>
              ) : (
                <div className="text-sm text-[#8ea0a8]">
                  No preview available.
                </div>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10161c]/88 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#dce9ee]">
                  {file.name}
                </p>
                <p className="text-xs text-[#8da0a8]">
                  {formatBytes(file.size)} · {formatFileDate(file.modifiedAt)}
                </p>
              </div>

              {file.downloadUrl && (
                <a href={file.downloadUrl} target="_blank" rel="noreferrer">
                  <Button
                    type="button"
                    className="rounded-lg border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    <Download className="size-4" />
                    Download
                  </Button>
                </a>
              )}
            </div>
          </div>
        ),
      }}
    />
  )
}
