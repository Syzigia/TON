"use client"

import Link from "next/link"
import { ArrowLeft, ChevronRight, X } from "lucide-react"

import { Button } from "@/components/ui/button"

type WorkspaceBreadcrumb = {
  label: string
  path: string
}

type WorkspaceToolbarProps = {
  projectId: string
  activeWorkspacePath: string | null
  breadcrumbs: WorkspaceBreadcrumb[]
  visibleItemCount: number
  selectedWorkspaceCount: number
  selectedWorkspaceLabel: string
  onGoToRoot: () => void
  onNavigateToCrumb: (path: string) => void
  onNavigateUp: () => void
  onClearSelection: () => void
}

export function WorkspaceToolbar({
  projectId,
  activeWorkspacePath,
  breadcrumbs,
  visibleItemCount,
  selectedWorkspaceCount,
  selectedWorkspaceLabel,
  onGoToRoot,
  onNavigateToCrumb,
  onNavigateUp,
  onClearSelection,
}: WorkspaceToolbarProps) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-[10px] font-semibold tracking-[0.24em] text-[#728088]">
          WORKSPACE
        </p>
        {activeWorkspacePath ? (
          <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold sm:text-base">
            <button
              type="button"
              onClick={onGoToRoot}
              className="text-[#7ab8b0] transition-colors hover:text-[#01aa99]"
            >
              Principal
            </button>
            {breadcrumbs.map((crumb) => (
              <span key={crumb.path} className="flex items-center gap-1.5">
                <ChevronRight className="size-3.5 text-[#4a5f66]" />
                {crumb.path === activeWorkspacePath ? (
                  <span className="text-[#dbe8ed]">{crumb.label}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateToCrumb(crumb.path)}
                    className="text-[#7ab8b0] transition-colors hover:text-[#01aa99]"
                  >
                    {crumb.label}
                  </button>
                )}
              </span>
            ))}
            <span className="ml-1 text-xs font-normal text-[#728088]">
              ({visibleItemCount})
            </span>
          </div>
        ) : (
          <h2 className="mt-1 text-sm font-semibold text-[#dbe8ed] sm:text-base">
            Project files and folders ({visibleItemCount})
          </h2>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Link href={`/dashboard/${projectId}/photo-studio`}>
          <Button
            type="button"
            size="sm"
            className="h-9 rounded-lg border border-[#1aa99d]/40 bg-[#102125] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#c8f7f0] hover:bg-[#16353b]"
          >
            PHOTO STUDIO
          </Button>
        </Link>

        {activeWorkspacePath && (
          <Button
            type="button"
            size="sm"
            onClick={onNavigateUp}
            className="h-9 rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#031918] shadow-[0_0_20px_rgba(0,169,152,0.25)] hover:from-[#2ad3c2] hover:to-[#0da99b]"
          >
            <ArrowLeft className="size-3.5" />
            BACK
          </Button>
        )}

        {selectedWorkspaceCount > 0 ? (
          <button
            type="button"
            onClick={onClearSelection}
            className="inline-flex items-center gap-2 rounded-xl border border-[#01aa99]/45 bg-[#123237]/65 px-3 py-1.5 text-xs text-[#daf8f3]"
          >
            <span className="max-w-[12rem] truncate">
              {selectedWorkspaceLabel}
            </span>
            <X className="size-3.5" />
          </button>
        ) : (
          <span className="rounded-xl border border-white/12 bg-black/22 px-3 py-1.5 text-xs text-[#9aacb2]">
            Selecciona un archivo para usarlo con el chat
          </span>
        )}
      </div>
    </div>
  )
}
