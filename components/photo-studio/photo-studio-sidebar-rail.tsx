"use client"

import type { ComponentType } from "react"
import {
  Image as ImageIcon,
  LayoutTemplate,
  PenTool,
  Shapes,
  Smile,
  Type,
  UploadCloud,
} from "lucide-react"

import { cn } from "@/lib/utils"
import type { PhotoStudioPanel } from "@/types/photo-studio"

const PANELS: Array<{
  panel: PhotoStudioPanel
  label: string
  shortLabel: string
  icon: ComponentType<{ className?: string }>
}> = [
  {
    panel: "templates",
    label: "Templates",
    shortLabel: "T",
    icon: LayoutTemplate,
  },
  { panel: "text", label: "Text", shortLabel: "T", icon: Type },
  { panel: "workspace", label: "Images", shortLabel: "I", icon: ImageIcon },
  { panel: "icons", label: "Icons", shortLabel: "I", icon: Smile },
  { panel: "shapes", label: "Shapes", shortLabel: "S", icon: Shapes },
  { panel: "draw", label: "Draw", shortLabel: "D", icon: PenTool },
  { panel: "upload", label: "Upload", shortLabel: "U", icon: UploadCloud },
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
        {PANELS.map(({ panel, label, icon: Icon }) => (
          <button
            key={panel}
            type="button"
            onClick={() => onSelectPanel(panel)}
            aria-label={label}
            className={cn(
              "group relative flex w-[72px] flex-col items-center gap-1.5 rounded-lg py-3 text-[10px] font-medium transition",
              activePanel === panel
                ? "bg-[#2b2b2b] text-white"
                : "text-[#aaaaaa] hover:bg-[#2b2b2b] hover:text-white"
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
