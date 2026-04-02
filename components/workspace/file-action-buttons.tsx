"use client"

import { memo } from "react"
import { Button } from "@/components/ui/button"
import { Download, Expand } from "lucide-react"

export type FileActionButtonsProps = {
  onExpand?: (event: React.MouseEvent) => void
  downloadUrl: string | null
}

export const FileActionButtons = memo(function FileActionButtons({
  onExpand,
  downloadUrl,
}: FileActionButtonsProps) {
  return (
    <div className="flex items-center gap-1">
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
