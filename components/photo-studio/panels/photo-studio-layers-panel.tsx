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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Layers3,
  Lock,
  LockOpen,
  Square,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import type { PhotoStudioLayer } from "@/types/photo-studio"

const LAYER_ICONS: Record<PhotoStudioLayer["type"], LucideIcon> = {
  image: ImagePlus,
  text: Type,
  group: Layers3,
  shape: Square,
  frame: Square,
}

function SortableLayerRow({
  layer,
  selected,
  onSelect,
  onToggleVisible,
  onToggleLocked,
  onRename,
}: {
  layer: PhotoStudioLayer
  selected: boolean
  onSelect: (id: string) => void
  onToggleVisible: (id: string) => void
  onToggleLocked: (id: string) => void
  onRename: (id: string, name: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: layer.id })
  const [draftName, setDraftName] = useState(layer.name)
  const Icon = LAYER_ICONS[layer.type]

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "flex items-center gap-3 rounded-[22px] border px-3 py-3 transition",
        selected
          ? "border-[var(--ps-border-strong)] bg-[#152125]"
          : "border-white/8 bg-[var(--ps-panel-strong)] hover:border-[var(--ps-border-strong)]"
      )}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        onClick={() => onSelect(layer.id)}
      >
        <div
          className="flex size-9 cursor-grab items-center justify-center rounded-xl bg-white/6 text-[var(--ps-text-muted)]"
          {...attributes}
          {...listeners}
        >
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <Input
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={() => onRename(layer.id, draftName)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur()
                onRename(layer.id, draftName)
              }
            }}
            className="h-8 border-none bg-transparent px-0 text-sm font-medium text-[var(--ps-text)] shadow-none"
          />
          <div className="text-[11px] text-[var(--ps-text-dim)] capitalize">
            {layer.type}
          </div>
        </div>
      </button>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onToggleVisible(layer.id)}
          className="rounded-lg p-2 text-[var(--ps-text-muted)] transition hover:bg-white/8 hover:text-[var(--ps-text)]"
        >
          {layer.visible ? (
            <Eye className="size-4" />
          ) : (
            <EyeOff className="size-4" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onToggleLocked(layer.id)}
          className="rounded-lg p-2 text-[var(--ps-text-muted)] transition hover:bg-white/8 hover:text-[var(--ps-text)]"
        >
          {layer.locked ? (
            <Lock className="size-4" />
          ) : (
            <LockOpen className="size-4" />
          )}
        </button>
      </div>
    </div>
  )
}

type PhotoStudioLayersPanelProps = {
  layers: PhotoStudioLayer[]
  selectedLayerIds: string[]
  onSelectLayer: (layerId: string) => void
  onToggleVisibility: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onReorderLayers: (displayLayerIds: string[]) => void
  onDuplicate: () => void
  onDelete: () => void
}

export function PhotoStudioLayersPanel({
  layers,
  selectedLayerIds,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onReorderLayers,
  onDuplicate,
  onDelete,
}: PhotoStudioLayersPanelProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  )

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }

    const displayOrder = layers.map((layer) => layer.id)
    const oldIndex = displayOrder.indexOf(String(active.id))
    const newIndex = displayOrder.indexOf(String(over.id))
    if (oldIndex < 0 || newIndex < 0) {
      return
    }

    onReorderLayers(arrayMove(displayOrder, oldIndex, newIndex))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
              Layers
            </div>
            <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
              Reorder and manage the current document stack.
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-2xl border-white/8 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
            onClick={onDuplicate}
          >
            <Copy className="size-4" />
            Duplicate
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-2xl border-[var(--ps-danger)]/20 bg-[var(--ps-danger-soft)] text-[var(--ps-danger)] hover:bg-[var(--ps-danger-soft)]"
            onClick={onDelete}
          >
            <Trash2 className="size-4" />
            Delete
          </Button>
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-4">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={layers.map((layer) => layer.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {layers.map((layer) => (
                  <SortableLayerRow
                    key={layer.id}
                    layer={layer}
                    selected={selectedLayerIds.includes(layer.id)}
                    onSelect={onSelectLayer}
                    onToggleVisible={onToggleVisibility}
                    onToggleLocked={onToggleLock}
                    onRename={onRenameLayer}
                  />
                ))}
                {!layers.length ? (
                  <div className="rounded-[24px] border border-dashed border-white/10 bg-black/10 px-4 py-10 text-sm text-[var(--ps-text-muted)]">
                    No layers yet. Add an image, shape, or text block to start.
                  </div>
                ) : null}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </ScrollArea>
    </div>
  )
}
