"use client"

import type { ChangeEvent } from "react"
import Link from "next/link"
import { ArrowLeft, Download, Redo2, Save, Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

type PhotoStudioNavbarProps = {
  projectId: string
  projectName: string
  documentName: string
  saveStateLabel: string
  canUndo: boolean
  canRedo: boolean
  onDocumentNameChange: (event: ChangeEvent<HTMLInputElement>) => void
  onUndo: () => void
  onRedo: () => void
  onSave: () => void
  onOpenExport: () => void
}

export function PhotoStudioNavbar({
  projectId,
  projectName,
  documentName,
  saveStateLabel,
  canUndo,
  canRedo,
  onDocumentNameChange,
  onUndo,
  onRedo,
  onSave,
  onOpenExport,
}: PhotoStudioNavbarProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <header className="flex h-[52px] items-center justify-between gap-3 border-b border-white/8 bg-[var(--ps-chrome)] px-4 backdrop-blur-xl">
        {/* Left: Menu/Back, Undo/Redo, Saved */}
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                variant="ghost"
                size="icon-sm"
                className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
                aria-label={`Back to ${projectName} studio`}
              >
                <Link href={`/dashboard/${projectId}/studio`}>
                  <ArrowLeft className="size-4" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              className="rounded-lg bg-[var(--ps-panel-strong)] text-[var(--ps-text)]"
            >
              Back to studio
            </TooltipContent>
          </Tooltip>

          <div className="mx-1 h-6 w-px bg-white/8" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
                disabled={!canUndo}
                onClick={onUndo}
              >
                <Undo2 className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              className="rounded-lg bg-[var(--ps-panel-strong)] text-[var(--ps-text)]"
            >
              Undo
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
                disabled={!canRedo}
                onClick={onRedo}
              >
                <Redo2 className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              className="rounded-lg bg-[var(--ps-panel-strong)] text-[var(--ps-text)]"
            >
              Redo
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
                onClick={onSave}
              >
                <Save className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              className="rounded-lg bg-[var(--ps-panel-strong)] text-[var(--ps-text)]"
            >
              Save
            </TooltipContent>
          </Tooltip>

          <span className="ml-2 rounded-full border border-white/10 bg-white/6 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[var(--ps-text-muted)] uppercase">
            {saveStateLabel}
          </span>
        </div>

        {/* Right: Document name + Export */}
        <div className="flex items-center gap-3">
          <Input
            value={documentName}
            onChange={onDocumentNameChange}
            className="h-8 w-48 max-w-[280px] min-w-0 rounded-xl border-transparent bg-transparent px-2 text-sm font-medium text-[var(--ps-text)] shadow-none hover:border-white/10 hover:bg-white/5 focus:border-white/14 focus:bg-black/20"
          />

          <Button
            type="button"
            className="rounded-xl bg-white text-black hover:bg-white/90"
            size="sm"
            onClick={onOpenExport}
          >
            <Download className="mr-1 size-3.5" />
            Export
          </Button>
        </div>
      </header>
    </TooltipProvider>
  )
}
