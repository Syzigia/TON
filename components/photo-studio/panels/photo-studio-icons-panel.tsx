"use client"

import { Loader2, Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import type { PhotoStudioIconSearchResult } from "@/types/photo-studio"

type PhotoStudioIconsPanelProps = {
  iconQuery: string
  onIconQueryChange: (value: string) => void
  iconResults: PhotoStudioIconSearchResult[]
  isLoading: boolean
  error: string | null
  importingIconId: string | null
  onImportIcon: (iconId: string) => Promise<void>
}

export function PhotoStudioIconsPanel({
  iconQuery,
  onIconQueryChange,
  iconResults,
  isLoading,
  error,
  importingIconId,
  onImportIcon,
}: PhotoStudioIconsPanelProps) {
  const trimmedQuery = iconQuery.trim()
  const showMinLengthHint = trimmedQuery.length > 0 && trimmedQuery.length < 2
  const showEmptyState =
    !isLoading && !error && trimmedQuery.length >= 2 && iconResults.length === 0

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--ps-panel)]">
      <div className="shrink-0 border-b border-[var(--ps-border)] px-4 pt-4 pb-3">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Icons
        </div>
        <p className="mt-2 pr-10 text-sm text-[var(--ps-text-muted)]">
          Search open-source icons from curated libraries and drop them into the canvas.
        </p>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ps-text-dim)]" />
          <Input
            value={iconQuery}
            onChange={(event) => onIconQueryChange(event.target.value)}
            placeholder="Search icons..."
            className="h-10 rounded-md border border-[var(--ps-border-strong)] bg-black/20 pl-9 text-sm text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)] focus-visible:border-[var(--ps-accent)] focus-visible:ring-1 focus-visible:ring-[var(--ps-accent)]"
          />
        </div>
      </div>

      <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
        {showMinLengthHint ? (
          <div className="rounded-md border border-dashed border-white/10 bg-black/10 px-4 py-8 text-center text-sm text-[var(--ps-text-muted)]">
            Type at least 2 characters to search.
          </div>
        ) : null}

        {error ? (
          <div className="rounded-md border border-[#6b2d2d] bg-[#2b1414] px-4 py-8 text-center text-sm text-[#f2b8b5]">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex min-h-[180px] items-center justify-center text-[var(--ps-text-muted)]">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Searching icons...
          </div>
        ) : null}

        {showEmptyState ? (
          <div className="rounded-md border border-dashed border-white/10 bg-black/10 px-4 py-8 text-center text-sm text-[var(--ps-text-muted)]">
            No icons match this search.
          </div>
        ) : null}

        {!isLoading && !error && iconResults.length > 0 ? (
          <div className="grid grid-cols-4 gap-3">
            {iconResults.map((icon) => {
              const isImporting = importingIconId === icon.id
              return (
                <button
                  key={icon.id}
                  type="button"
                  onClick={() => void onImportIcon(icon.id)}
                  disabled={isImporting}
                  title={`${icon.collection}${icon.license ? ` - ${icon.license}` : ""}`}
                  className="group flex min-h-[112px] flex-col justify-between rounded-xl border border-white/6 bg-[var(--ps-panel-strong)] p-3 text-left transition hover:border-[var(--ps-border-strong)] hover:bg-[#162125] focus:border-[var(--ps-accent)] focus:outline-none disabled:cursor-wait disabled:opacity-70"
                >
                  <div className="flex h-10 items-center justify-center rounded-lg bg-black/20 text-[var(--ps-text)]">
                    {isImporting ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <img
                        src={icon.previewUrl}
                        alt={icon.name}
                        className="h-7 w-7 object-contain"
                        loading="lazy"
                      />
                    )}
                  </div>
                  <div className="mt-3">
                    <div className="truncate text-xs font-medium text-[var(--ps-text)]">
                      {icon.name}
                    </div>
                    <div className="truncate text-[11px] text-[var(--ps-text-muted)]">
                      {icon.collection}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}
