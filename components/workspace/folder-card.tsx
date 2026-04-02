"use client"

import { memo } from "react"
import { cn } from "@/lib/utils"
import { Folder } from "lucide-react"
import { hoverLiftEnter, hoverLiftLeave } from "@/hooks/use-gsap-dashboard"

export type FolderCardProps = {
  folderKey: string
  label: string
  count: number
  isSelected: boolean
  onToggleSelection: (
    folderKey: string,
    event: React.MouseEvent<HTMLElement>
  ) => void
  onNavigate: (folderKey: string) => void
}

export const FolderCard = memo(function FolderCard({
  folderKey,
  label,
  count,
  isSelected,
  onToggleSelection,
  onNavigate,
}: FolderCardProps) {
  return (
    <article
      onClick={(event: React.MouseEvent<HTMLElement>) => {
        onToggleSelection(folderKey, event)
      }}
      onDoubleClick={(event: React.MouseEvent<HTMLElement>) => {
        event.stopPropagation()
        onNavigate(folderKey)
      }}
      onMouseEnter={(e) => hoverLiftEnter(e.currentTarget)}
      onMouseLeave={(e) => hoverLiftLeave(e.currentTarget)}
      data-workspace-card="true"
      data-card-key={`folder-${folderKey}`}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-white/12 bg-[#1e2529] px-4 py-8 shadow-[0_18px_36px_rgba(0,0,0,0.34)]",
        isSelected && "border-[#01aa99]/65 ring-1 ring-[#01aa99]/30"
      )}
    >
      <div className="grid size-14 place-items-center rounded-2xl border border-[#028e80] bg-[#01aa99]">
        <Folder className="size-7 text-[#07332f]" />
      </div>
      <p className="mt-3 truncate text-sm font-semibold text-[#dce7eb] sm:text-base">
        {label}
      </p>
      <p className="mt-1 text-xs text-[#839198]">{count} archivos</p>
    </article>
  )
})
