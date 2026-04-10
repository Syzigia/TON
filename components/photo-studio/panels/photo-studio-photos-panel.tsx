"use client"

import type { DragEvent } from "react"
import { Loader2, Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import type {
  PhotoStudioCanvasAssetRef,
  PhotoStudioPhotoSearchResult,
} from "@/types/photo-studio"

type PhotoStudioPhotosPanelProps = {
  photoQuery: string
  onPhotoQueryChange: (value: string) => void
  photoResults: PhotoStudioPhotoSearchResult[]
  isLoading: boolean
  error: string | null
  insertingPhotoId: string | null
  onInsertPhoto: (photo: PhotoStudioPhotoSearchResult) => Promise<void>
}

export function PhotoStudioPhotosPanel({
  photoQuery,
  onPhotoQueryChange,
  photoResults,
  isLoading,
  error,
  insertingPhotoId,
  onInsertPhoto,
}: PhotoStudioPhotosPanelProps) {
  const trimmedQuery = photoQuery.trim()
  const showEmptyState =
    !isLoading &&
    !error &&
    trimmedQuery.length >= 2 &&
    photoResults.length === 0
  const onDragStart = (
    event: DragEvent<HTMLButtonElement>,
    asset: PhotoStudioCanvasAssetRef
  ) => {
    event.dataTransfer.effectAllowed = "copy"
    event.dataTransfer.setData(
      "application/x-photo-studio-asset",
      JSON.stringify(asset)
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--ps-panel)]">
      <div className="shrink-0 border-b border-[var(--ps-border)] px-4 pt-4 pb-3">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Photos
        </div>
        <p className="mt-2 pr-10 text-sm text-[var(--ps-text-muted)]">
          Browse Unsplash photos and place them directly on the canvas.
        </p>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ps-text-dim)]" />
          <Input
            value={photoQuery}
            onChange={(event) => onPhotoQueryChange(event.target.value)}
            placeholder="Search photos..."
            className="h-10 rounded-md border border-[var(--ps-border-strong)] bg-black/20 pl-9 text-sm text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)] focus-visible:border-[var(--ps-accent)] focus-visible:ring-1 focus-visible:ring-[var(--ps-accent)]"
          />
        </div>
      </div>

      <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
        {error ? (
          <div className="rounded-md border border-[#6b2d2d] bg-[#2b1414] px-4 py-8 text-center text-sm text-[#f2b8b5]">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex min-h-[180px] items-center justify-center text-[var(--ps-text-muted)]">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Loading photos...
          </div>
        ) : null}

        {showEmptyState ? (
          <div className="rounded-md border border-dashed border-white/10 bg-black/10 px-4 py-8 text-center text-sm text-[var(--ps-text-muted)]">
            No photos match this search.
          </div>
        ) : null}

        {!isLoading && !error && photoResults.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {photoResults.map((photo) => {
              const isInserting = insertingPhotoId === photo.id
              return (
                <article
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-white/6 bg-[var(--ps-panel-strong)]"
                >
                  <button
                    type="button"
                    draggable={!isInserting}
                    onClick={() => void onInsertPhoto(photo)}
                    onDragStart={(event) =>
                      onDragStart(event, {
                        name:
                          photo.description ?? `${photo.photographer} photo`,
                        modifiedAt: null,
                        path: null,
                        sourceKind: "unsplash",
                        sourceUrl: photo.insertUrl,
                        attribution: {
                          provider: "unsplash",
                          photographer: photo.photographer,
                          photographerUrl: photo.photographerUrl,
                          photoUrl: photo.photoUrl,
                          downloadLocation: photo.downloadLocation,
                        },
                      })
                    }
                    disabled={isInserting}
                    className="group block w-full text-left transition focus:outline-none disabled:cursor-wait disabled:opacity-70"
                  >
                    <div
                      className="relative bg-black/20"
                      style={{
                        aspectRatio: `${photo.width} / ${photo.height}`,
                      }}
                    >
                      {isInserting ? (
                        <div className="absolute inset-0 flex items-center justify-center text-[var(--ps-text)]">
                          <Loader2 className="size-5 animate-spin" />
                        </div>
                      ) : (
                        <img
                          src={photo.previewUrl}
                          alt={
                            photo.description ??
                            `Photo by ${photo.photographer}`
                          }
                          className="absolute inset-0 h-full w-full object-cover"
                          loading="lazy"
                        />
                      )}
                    </div>
                  </button>
                  <div className="space-y-1 px-3 py-3">
                    <div className="truncate text-xs font-medium text-[var(--ps-text)]">
                      {photo.description ?? "Untitled photo"}
                    </div>
                    <a
                      href={photo.photographerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-[11px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]"
                    >
                      Photo by {photo.photographer}
                    </a>
                  </div>
                </article>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}
