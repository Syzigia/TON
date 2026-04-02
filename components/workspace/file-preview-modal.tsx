"use client"

import { Download } from "lucide-react"
import Lightbox from "yet-another-react-lightbox"
import Zoom from "yet-another-react-lightbox/plugins/zoom"

import "yet-another-react-lightbox/styles.css"

import { Button } from "@/components/ui/button"

type PreviewKind = "pdf" | "image" | "video" | "audio" | "other"

type PreviewFile = {
  name: string
  size: number
  modifiedAt: string | null
  kind: PreviewKind
  inlineUrl: string | null
  downloadUrl: string | null
}

type FilePreviewModalProps = {
  open: boolean
  file: PreviewFile | null
  onOpenChange: (open: boolean) => void
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  const value = bytes / 1024 ** exponent
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

function formatFileDate(isoDate: string | null): string {
  if (!isoDate) return "Sin fecha"
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return "Sin fecha"

  return parsed.toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

export function FilePreviewModal({
  open,
  file,
  onOpenChange,
}: FilePreviewModalProps) {
  const canShowImage = file?.kind === "image" && Boolean(file.inlineUrl)

  if (!open || !file) return null

  if (canShowImage && file.inlineUrl) {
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
        slides={[{ src: file.inlineUrl, alt: file.name }]}
        render={{
          buttonPrev: () => null,
          buttonNext: () => null,
          slide: () => (
            <div className="mx-auto flex h-[min(88svh,980px)] w-[min(92vw,1380px)] flex-col items-center justify-center gap-3 p-3 sm:p-4">
              {/* Image — centered, max size constrained */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={file.inlineUrl!}
                alt={file.name}
                className="max-h-[calc(min(88svh,980px)-100px)] max-w-full rounded-xl object-contain"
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

                {file.downloadUrl && (
                  <a href={file.downloadUrl} target="_blank" rel="noreferrer">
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
                  No hay vista previa disponible.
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
                    Descargar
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
