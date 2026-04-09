"use client"

import { Circle, Diamond, Minus, Square, Star, Triangle } from "lucide-react"

type VisiblePhotoStudioShapeKind =
  | "rect"
  | "circle"
  | "ellipse"
  | "triangle"
  | "line"
  | "star"

type PhotoStudioShapesPanelProps = {
  onAddShape: (kind: VisiblePhotoStudioShapeKind) => void
}

const SHAPES: Array<{
  kind: VisiblePhotoStudioShapeKind
  icon: typeof Square
}> = [
  { kind: "rect", icon: Square },
  { kind: "circle", icon: Circle },
  { kind: "ellipse", icon: Diamond },
  { kind: "triangle", icon: Triangle },
  { kind: "line", icon: Minus },
  { kind: "star", icon: Star },
]

export function PhotoStudioShapesPanel({
  onAddShape,
}: PhotoStudioShapesPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Shapes
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Add geometric elements and style them from the floating toolbar.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3 p-4">
        {SHAPES.map(({ kind, icon: Icon }) => (
          <button
            key={kind}
            type="button"
            onClick={() => onAddShape(kind)}
            className="flex aspect-square items-center justify-center rounded-md border border-transparent bg-[var(--ps-panel-strong)] text-[var(--ps-text)] transition hover:bg-[var(--ps-accent-soft)] hover:text-[var(--ps-accent)] focus:border-[var(--ps-accent)] focus:outline-none"
          >
            <Icon className="size-8 stroke-[1.5]" />
          </button>
        ))}
      </div>
    </div>
  )
}
