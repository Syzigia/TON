"use client"

import type { ComponentType } from "react"
import {
  LayoutTemplate,
  Image as ImageIcon,
  Layers3,
  MousePointer2,
  PenTool,
  Shapes,
  Smile,
  Type,
} from "lucide-react"

import { cn } from "@/lib/utils"
import type { PhotoStudioPanel } from "@/types/photo-studio"

function UnsplashIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 6V2h8v4H8Zm8 4h6v12H2V10h6v4h8v-4Z" fill="currentColor" />
    </svg>
  )
}

const PANELS: Array<{
  panel: PhotoStudioPanel
  label: string
  shortLabel: string
  icon: ComponentType<{ className?: string }>
}> = [
  { panel: "workspace", label: "Images", shortLabel: "I", icon: ImageIcon },
  { panel: "text", label: "Text", shortLabel: "T", icon: Type },
  { panel: "photos", label: "Photos", shortLabel: "P", icon: UnsplashIcon },
  { panel: "icons", label: "Icons", shortLabel: "I", icon: Smile },
  { panel: "shapes", label: "Shapes", shortLabel: "S", icon: Shapes },
  { panel: "draw", label: "Draw", shortLabel: "D", icon: PenTool },
  { panel: "layers", label: "Layers", shortLabel: "L", icon: Layers3 },
  { panel: "canvas", label: "Canvas", shortLabel: "C", icon: LayoutTemplate },
]

type PhotoStudioSidebarRailProps = {
  activePanel: PhotoStudioPanel
  isSelectActive: boolean
  onSelectTool: () => void
  onSelectPanel: (panel: PhotoStudioPanel) => void
}

export function PhotoStudioSidebarRail({
  activePanel,
  isSelectActive,
  onSelectTool,
  onSelectPanel,
}: PhotoStudioSidebarRailProps) {
  return (
    <aside className="flex h-full w-[80px] flex-col items-center border-r border-[#333] bg-[#1a1a1a] py-2">
      <div className="flex w-full flex-col items-center gap-1">
        <button
          type="button"
          onClick={onSelectTool}
          aria-label="Select"
          className={cn(
            "group relative flex w-[72px] flex-col items-center gap-1.5 rounded-lg py-3 text-[10px] font-medium transition",
            isSelectActive
              ? "bg-[#2b2b2b] text-[var(--ps-accent)]"
              : "text-[#aaaaaa] hover:bg-[#2b2b2b] hover:text-[var(--ps-accent)]"
          )}
        >
          <MousePointer2 className="size-6 stroke-[1.5]" />
          <span className="leading-none">Select</span>
        </button>
        {PANELS.map(({ panel, label, icon: Icon }) => (
          <button
            key={panel}
            type="button"
            onClick={() => onSelectPanel(panel)}
            aria-label={label}
            className={cn(
              "group relative flex w-[72px] flex-col items-center gap-1.5 rounded-lg py-3 text-[10px] font-medium transition",
              activePanel === panel
                ? "bg-[#2b2b2b] text-[var(--ps-accent)]"
                : "text-[#aaaaaa] hover:bg-[#2b2b2b] hover:text-[var(--ps-accent)]"
            )}
          >
            <Icon className="size-6 stroke-[1.5]" />
            <span className="leading-none">{label}</span>
          </button>
        ))}
      </div>
    </aside>
  )
}
