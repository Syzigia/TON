"use client"

import { useMemo, useState, type DragEvent, type UIEvent } from "react"
import { Search } from "lucide-react"

import { ProgressiveImage } from "@/components/ui/progressive-image"
import { Input } from "@/components/ui/input"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import type { PhotoStudioCanvasAssetRef } from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioWorkspacePanelProps = {
  projectId: string
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  isLoading?: boolean
  onAddImage: (file: ProjectFileWithUrls) => void
}

const WORKSPACE_IMAGE_BATCH_SIZE = 48

export function PhotoStudioWorkspacePanel({
  projectId,
  assetQuery,
  onAssetQueryChange,
  imageAssets,
  isLoading = false,
  onAddImage,
}: PhotoStudioWorkspacePanelProps) {
  const assetListKey = `${assetQuery}\0${imageAssets.length}`
  const [visibleState, setVisibleState] = useState({
    key: assetListKey,
    count: WORKSPACE_IMAGE_BATCH_SIZE,
  })
  const visibleCount =
    visibleState.key === assetListKey
      ? visibleState.count
      : WORKSPACE_IMAGE_BATCH_SIZE
  const visibleAssets = useMemo(
    () => imageAssets.slice(0, visibleCount),
    [imageAssets, visibleCount]
  )
  const hasMoreAssets = visibleCount < imageAssets.length

  const onAssetScroll = (event: UIEvent<HTMLDivElement>) => {
    if (!hasMoreAssets) {
      return
    }

    const target = event.currentTarget
    const remaining =
      target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining < 360) {
      setVisibleState((current) => {
        const currentCount =
          current.key === assetListKey
            ? current.count
            : WORKSPACE_IMAGE_BATCH_SIZE

        return {
          key: assetListKey,
          count: Math.min(
            currentCount + WORKSPACE_IMAGE_BATCH_SIZE,
            imageAssets.length
          ),
        }
      })
    }
  }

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
      {/* Search Header */}
      <div className="shrink-0 border-b border-[var(--ps-border)] px-4 pt-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ps-text-dim)]" />
          <Input
            value={assetQuery}
            onChange={(event) => onAssetQueryChange(event.target.value)}
            placeholder="Search..."
            className="h-10 rounded-md border border-[var(--ps-border-strong)] bg-black/20 pl-9 text-sm text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)] focus-visible:border-[var(--ps-accent)] focus-visible:ring-1 focus-visible:ring-[var(--ps-accent)]"
          />
        </div>
      </div>

      {/* Grid of Images */}
      <div
        className="custom-scrollbar flex-1 overflow-y-auto p-4"
        onScroll={onAssetScroll}
      >
        <div className="grid grid-cols-2 gap-2">
          {visibleAssets.map((file) => (
            <button
              key={file.path}
              type="button"
              draggable
              onClick={() => onAddImage(file)}
              onDragStart={(event) =>
                onDragStart(event, {
                  path: file.path,
                  name: file.name,
                  modifiedAt: file.modifiedAt,
                  imageWidth: file.imageWidth ?? null,
                  imageHeight: file.imageHeight ?? null,
                })
              }
              className="group relative overflow-hidden rounded-md transition hover:opacity-90 focus:ring-2 focus:ring-[var(--ps-accent)] focus:outline-none"
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: "150px",
              }}
            >
              <ProgressiveImage
                src={buildProjectImageUrl(projectId, file.path, {
                  width: 300,
                  quality: 68,
                  version: file.modifiedAt,
                })}
                placeholderSrc={
                  file.imageBlurDataUrl ??
                  buildProjectImageUrl(projectId, file.path, {
                    width: 32,
                    quality: 42,
                    version: file.modifiedAt,
                  })
                }
                alt={file.name}
                containerStyle={{
                  aspectRatio:
                    file.imageWidth && file.imageHeight
                      ? `${file.imageWidth} / ${file.imageHeight}`
                      : "1 / 1",
                }}
                imageClassName="object-cover absolute inset-0 w-full h-full"
              />
            </button>
          ))}
          {hasMoreAssets ? (
            <div className="col-span-2 py-3 text-center text-xs text-[var(--ps-text-dim)]">
              Scroll for more assets.
            </div>
          ) : null}
          {isLoading && !imageAssets.length ? (
            <div className="col-span-2 rounded-md border border-dashed border-white/10 bg-black/10 px-4 py-8 text-center text-sm text-[var(--ps-text-muted)]">
              Loading workspace images...
            </div>
          ) : null}
          {!isLoading && !imageAssets.length ? (
            <div className="col-span-2 rounded-md border border-dashed border-white/10 bg-black/10 px-4 py-8 text-center text-sm text-[var(--ps-text-muted)]">
              No photos match this search.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
