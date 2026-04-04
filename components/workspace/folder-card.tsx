"use client"

import { memo } from "react"
import { cn } from "@/lib/utils"
import { Folder } from "lucide-react"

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
      data-workspace-card="true"
      data-card-key={`folder-${folderKey}`}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border px-4 py-8",
        "transition-all duration-300 ease-out will-change-transform",
        isSelected
          ? "scale-[1.10] border-[#01aa99] bg-[#1e2529] hover:scale-[1.12]"
          : "scale-100 border-white/12 bg-[#1e2529] hover:-translate-y-1 hover:scale-[1.02] hover:border-white/20"
      )}
      style={
        isSelected
          ? {
              boxShadow: `
                inset 0 1px 0 0 rgba(255,255,255,0.5),
                inset 0 -1px 0 0 rgba(1,170,153,0.3),
                0 0 0 1px rgba(1,170,153,0.8),
                0 0 20px rgba(1,170,153,0.6),
                0 0 40px rgba(1,170,153,0.3),
                0 8px 24px rgba(0,0,0,0.5)
              `,
            }
          : {
              boxShadow: "0 18px 36px rgba(0,0,0,0.34)",
            }
      }
    >
      {isSelected && (
        <>
          {/* Chrome crown - bright highlight at top */}
          <div
            className="pointer-events-none absolute top-0 right-0 left-0"
            style={{
              height: "4px",
              background: `linear-gradient(
                180deg,
                rgba(255,255,255,0.9) 0%,
                rgba(255,255,255,0.6) 30%,
                rgba(20,201,183,0.5) 60%,
                transparent 100%
              )`,
            }}
          />

          {/* Inner chrome sheen */}
          <div
            className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{
              background: `linear-gradient(
                180deg,
                rgba(255,255,255,0.15) 0%,
                rgba(20,201,183,0.1) 20%,
                transparent 50%
              )`,
            }}
          />

          {/* Bright top bezel line */}
          <div
            className="pointer-events-none absolute top-0 right-2 left-2"
            style={{
              height: "1px",
              background: `linear-gradient(
                90deg,
                transparent 0%,
                rgba(255,255,255,0.8) 15%,
                rgba(255,255,255,1) 50%,
                rgba(255,255,255,0.8) 85%,
                transparent 100%
              )`,
            }}
          />

          {/* Inner ring glow */}
          <div
            className="pointer-events-none absolute inset-[2px] rounded-xl"
            style={{
              boxShadow: "inset 0 0 20px rgba(1,170,153,0.2)",
            }}
          />
        </>
      )}

      <div className="relative z-10 grid size-14 place-items-center rounded-2xl border border-[#028e80] bg-[#01aa99]">
        <Folder className="size-7 text-[#07332f]" />
      </div>
      <p className="relative z-10 mt-3 truncate text-sm font-semibold text-[#dce7eb] sm:text-base">
        {label}
      </p>
      <p className="relative z-10 mt-1 text-xs text-[#839198]">{count} files</p>
    </article>
  )
})
