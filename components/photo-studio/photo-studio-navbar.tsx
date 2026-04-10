"use client"

import type { ChangeEvent } from "react"
import Link from "next/link"
import { ChevronDown, Menu, User } from "lucide-react"

import { Button } from "@/components/ui/button"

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
  documentName,
  saveStateLabel,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDocumentNameChange,
  onOpenExport,
  projectId,
  projectName,
}: PhotoStudioNavbarProps) {
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[var(--ps-border)] bg-[var(--ps-chrome)] px-4 backdrop-blur-xl">
      {/* Left: Logo, Menu, Document Name */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="size-5 rounded-sm bg-[var(--ps-accent)]" />
          <span className="text-xl font-bold tracking-tight text-[var(--ps-text)]">
            Studio
          </span>
        </div>

        <Button
          asChild
          variant="ghost"
          size="icon-sm"
          className="ml-2 rounded-lg text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
          aria-label={`Back to ${projectName} studio`}
        >
          <Link href={`/dashboard/${projectId}/studio`}>
            <Menu className="size-5" />
          </Link>
        </Button>

        <div className="ml-2 flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-lg text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)] disabled:opacity-50"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-undo-2"
            >
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
            </svg>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-lg text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)] disabled:opacity-50"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-redo-2"
            >
              <path d="m15 14 5-5-5-5" />
              <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13" />
            </svg>
          </Button>
        </div>

        <div className="ml-2 flex items-center rounded-xl bg-black/20 px-2 py-1">
          <input
            type="text"
            value={documentName}
            onChange={onDocumentNameChange}
            className="h-6 w-32 bg-transparent text-sm text-[var(--ps-text)] placeholder:text-[var(--ps-text-dim)] hover:text-[var(--ps-text)] focus:ring-0 focus:outline-none"
            placeholder="Design name"
          />
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-4">
        <Button
          className="h-8 gap-2 rounded-xl bg-[var(--ps-accent)] text-xs font-semibold text-black hover:bg-[var(--ps-accent)] hover:brightness-110"
          onClick={onOpenExport}
        >
          <ChevronDown className="size-3.5" />
          Export
        </Button>
      </div>
    </header>
  )
}
