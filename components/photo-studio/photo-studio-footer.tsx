"use client"

import { useState } from "react"
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Copy, GripVertical, Plus, Trash2, ZoomIn, ZoomOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import { cn } from "@/lib/utils"
import type { PhotoStudioPage } from "@/types/photo-studio"

type SortablePageCardProps = {
  projectId: string
  documentId: string
  page: PhotoStudioPage
  active: boolean
  thumbnailSrc?: string
  canDelete: boolean
  onSelect: (pageId: string) => void
  onDuplicate: () => void
  onDelete: () => void
}

function SortablePageCard({
  projectId,
  documentId,
  page,
  active,
  thumbnailSrc,
  canDelete,
  onSelect,
  onDuplicate,
  onDelete,
}: SortablePageCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: page.id })
  const [persistedLoaded, setPersistedLoaded] = useState(false)

  const persistedThumbnailPath = `.studio/photo-studio/thumbnails/${documentId}/${page.id}.webp`
  const ratio = Math.max(
    0.25,
    Math.min(2.5, page.canvas.width / Math.max(1, page.canvas.height))
  )

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "group relative flex shrink-0 gap-2.5 rounded-[20px] border p-2.5 transition",
        active
          ? "border-[var(--ps-accent)]/45 bg-[var(--ps-accent-soft)] shadow-[0_18px_30px_rgba(0,0,0,0.26)]"
          : "border-white/8 bg-[#10161a] hover:border-white/16 hover:bg-[#131b20]"
      )}
    >
      <button
        type="button"
        className="flex min-w-0 items-center gap-3"
        onClick={() => onSelect(page.id)}
      >
        <div
          className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-black/20 text-[var(--ps-text-dim)]"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </div>

        <div
          className="relative overflow-hidden rounded-[16px] border border-white/10 bg-[#0d1317]"
          style={{ width: Math.round(72 * ratio), height: 72 }}
        >
          {thumbnailSrc ? (
            <img
              src={thumbnailSrc}
              alt={page.name}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <img
              src={buildProjectImageUrl(projectId, persistedThumbnailPath, {
                width: 320,
                version: page.updatedAt,
              })}
              alt={page.name}
              className="absolute inset-0 h-full w-full object-cover"
              onLoad={() => setPersistedLoaded(true)}
              onError={(event) => {
                event.currentTarget.style.display = "none"
              }}
            />
          )}

          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center text-[10px] font-semibold tracking-[0.18em] uppercase",
              thumbnailSrc || persistedLoaded
                ? "hidden"
                : "bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.28))]"
            )}
            style={{ backgroundColor: page.canvas.background }}
          >
            <span className="rounded-full border border-black/10 bg-white/75 px-2 py-1 text-[#101418]">
              {page.canvas.width} x {page.canvas.height}
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-[var(--ps-text)]">
            {page.name}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--ps-text-dim)]">
            {page.canvas.displayUnit === "px"
              ? `${page.canvas.width} x ${page.canvas.height} px`
              : `${page.canvas.displayWidth} x ${page.canvas.displayHeight} ${page.canvas.displayUnit}`}
          </div>
        </div>
      </button>

      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
        <button
          type="button"
          disabled={!active}
          onClick={onDuplicate}
          className="rounded-lg border border-white/10 bg-black/35 p-1.5 text-[var(--ps-text)] hover:bg-black/55 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={!active || !canDelete}
          onClick={onDelete}
          className="rounded-lg border border-white/10 bg-black/35 p-1.5 text-[var(--ps-text)] hover:bg-black/55 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

type PhotoStudioFooterProps = {
  projectId: string
  documentId: string
  pages: PhotoStudioPage[]
  activePageId: string
  pageThumbnails: Record<string, string>
  canDeletePage: boolean
  zoom: number
  onFit: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onSelectPage: (pageId: string) => void
  onAddPage: () => void
  onDuplicatePage: () => void
  onDeletePage: () => void
  onReorderPages: (pageIds: string[]) => void
}

export function PhotoStudioFooter({
  projectId,
  documentId,
  pages,
  activePageId,
  pageThumbnails,
  canDeletePage,
  zoom,
  onFit,
  onZoomIn,
  onZoomOut,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onReorderPages,
}: PhotoStudioFooterProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }

    const orderedIds = pages.map((page) => page.id)
    const oldIndex = orderedIds.indexOf(String(active.id))
    const newIndex = orderedIds.indexOf(String(over.id))
    if (oldIndex < 0 || newIndex < 0) {
      return
    }

    onReorderPages(arrayMove(orderedIds, oldIndex, newIndex))
  }

  return (
    <footer className="shrink-0 border-t border-[var(--ps-border)] bg-[#0e1418]/96 px-4 py-2 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 rounded-2xl border-[var(--ps-accent)]/30 bg-[var(--ps-accent-soft)] px-4 text-[var(--ps-accent)] hover:bg-[var(--ps-accent)]/20"
          onClick={onAddPage}
        >
          <Plus className="size-4" />
          Add Page
        </Button>

        <div className="mb-[-8px] min-w-0 flex-1 overflow-x-auto overflow-y-hidden pb-2">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={pages.map((page) => page.id)}
              strategy={horizontalListSortingStrategy}
            >
              <div className="flex w-max items-center gap-3 px-1">
                {pages.map((page) => (
                  <SortablePageCard
                    key={page.id}
                    projectId={projectId}
                    documentId={documentId}
                    page={page}
                    active={page.id === activePageId}
                    thumbnailSrc={pageThumbnails[page.id]}
                    canDelete={canDeletePage}
                    onSelect={onSelectPage}
                    onDuplicate={onDuplicatePage}
                    onDelete={onDeletePage}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        <div className="flex h-11 shrink-0 items-center gap-1 rounded-2xl border border-white/8 bg-[var(--ps-panel-strong)] px-1 py-1 shadow-[var(--ps-shadow)]">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-8 rounded-xl text-[var(--ps-text)] hover:bg-white/10"
            onClick={onZoomOut}
          >
            <ZoomOut className="size-4" />
          </Button>
          <button
            type="button"
            onClick={onFit}
            className="min-w-[3.5rem] rounded-xl px-2 py-1 text-center text-xs font-medium text-[var(--ps-text)] hover:bg-white/10"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-8 rounded-xl text-[var(--ps-text)] hover:bg-white/10"
            onClick={onZoomIn}
          >
            <ZoomIn className="size-4" />
          </Button>
        </div>
      </div>
    </footer>
  )
}
