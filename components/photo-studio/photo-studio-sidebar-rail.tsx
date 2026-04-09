"use client"

import type { ComponentType } from "react"
import {
  Files,
  Layers3,
  MousePointer2,
  PanelsTopLeft,
  Shapes,
  Type,
} from "lucide-react"

import { cn } from "@/lib/utils"
import type { PhotoStudioPanel } from "@/types/photo-studio"

const PANELS: Array<{
  panel: PhotoStudioPanel
  label: string
  shortLabel: string
  icon: ComponentType<{ className?: string }>
}> = [
  { panel: "workspace", label: "Assets", shortLabel: "A", icon: Files },
  { panel: "text", label: "Text", shortLabel: "T", icon: Type },
  { panel: "shapes", label: "Shapes", shortLabel: "S", icon: Shapes },
  { panel: "layers", label: "Layers", shortLabel: "L", icon: Layers3 },
  { panel: "canvas", label: "Canvas", shortLabel: "C", icon: PanelsTopLeft },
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
    <aside className="flex h-full w-[72px] flex-col items-center border-r border-[var(--ps-border)] bg-[var(--ps-rail)] py-2">
      <div className="flex w-full flex-col items-center gap-1">
        {PANELS.map(({ panel, label, icon: Icon }) => (
          <button
            key={panel}
            type="button"
            onClick={() => onSelectPanel(panel)}
            aria-label={label}
            className={cn(
              "group relative flex w-full flex-col items-center gap-1.5 py-3 text-[10px] font-medium transition",
              activePanel === panel
                ? "bg-white/5 text-[var(--ps-text)]"
                : "text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
            )}
          >
            {activePanel === panel && (
              <div className="absolute top-1/2 left-0 h-8 w-1 -translate-y-1/2 rounded-r-full bg-[var(--ps-accent)]" />
            )}
            <Icon className="size-6" />
            <span className="leading-none">{label}</span>
          </button>
        ))}
      </div>
    </aside>
  )
}
