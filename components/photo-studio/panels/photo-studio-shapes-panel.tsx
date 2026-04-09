"use client"

import { Circle, Diamond, Minus, Square, Triangle } from "lucide-react"

type VisiblePhotoStudioShapeKind =
  | "rect"
  | "circle"
  | "ellipse"
  | "triangle"
  | "line"

type PhotoStudioShapesPanelProps = {
  onAddShape: (kind: VisiblePhotoStudioShapeKind) => void
}

const SHAPES: Array<{
  label: string
  kind: VisiblePhotoStudioShapeKind
  icon: typeof Square
}> = [
  { label: "Rectangle", kind: "rect", icon: Square },
  { label: "Circle", kind: "circle", icon: Circle },
  { label: "Ellipse", kind: "ellipse", icon: Diamond },
  { label: "Triangle", kind: "triangle", icon: Triangle },
  { label: "Line", kind: "line", icon: Minus },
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
      <div className="grid grid-cols-2 gap-3 p-4">
        {SHAPES.map(({ label, kind, icon: Icon }) => (
          <button
            key={kind}
            type="button"
            onClick={() => onAddShape(kind)}
            className="flex flex-col items-start gap-3 rounded-[22px] border border-white/8 bg-[var(--ps-panel-strong)] px-4 py-4 text-left transition hover:border-[var(--ps-border-strong)] hover:bg-[#162125]"
          >
            <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]">
              <Icon className="size-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-[var(--ps-text)]">
                {label}
              </div>
              <div className="text-xs text-[var(--ps-text-muted)]">
                Insert shape layer
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
