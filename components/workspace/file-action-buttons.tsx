"use client"

import { memo } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Aperture, Download, Expand } from "lucide-react"

export type FileActionButtonsProps = {
  onExpand?: (event: React.MouseEvent) => void
  downloadUrl: string | null
  photoStudioHref?: string | null
}

export const FileActionButtons = memo(function FileActionButtons({
  onExpand,
  downloadUrl,
  photoStudioHref = null,
}: FileActionButtonsProps) {
  return (
    <div className="flex items-center gap-1">
      {photoStudioHref ? (
        <Link href={photoStudioHref} onClick={(event) => event.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="rounded-md border border-[#18a094]/35 bg-[#102125] text-[#b5f2ea] hover:bg-[#15343a]"
          >
            <Aperture className="size-3.5" />
          </Button>
        </Link>
      ) : null}

      {onExpand && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={(event) => {
            event.stopPropagation()
            onExpand(event)
          }}
          className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
        >
          <Expand className="size-3.5" />
        </Button>
      )}

      {downloadUrl && (
        <a
          href={downloadUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
          >
            <Download className="size-3.5" />
          </Button>
        </a>
      )}
    </div>
  )
})
