"use client"

import { memo } from "react"
import { File } from "lucide-react"
import { formatBytes, formatFileDate } from "@/lib/format-utils"
import type { ProjectFileWithUrls } from "@/types/workspace"

export type OtherFileCardProps = {
  file: ProjectFileWithUrls
}

export const OtherFileCard = memo(function OtherFileCard({
  file,
}: OtherFileCardProps) {
  return (
    <div
      className="flex flex-col justify-between p-3"
      style={{ minHeight: 120 }}
    >
      <div className="flex items-start gap-2">
        <div className="grid size-10 place-items-center rounded-xl border border-white/15 bg-black/20 text-[#9bb0b8]">
          <File className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#e6f0f3]">
            {file.name}
          </p>
          <p className="text-xs text-[#8ca0a8]">{formatBytes(file.size)}</p>
        </div>
      </div>

      <div className="text-xs text-[#81949b]">
        {formatFileDate(file.modifiedAt)}
      </div>
    </div>
  )
})
