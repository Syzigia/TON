"use client"

import { useMemo, useState } from "react"
import { Circle, Diamond, Minus, Square, Star, Triangle } from "lucide-react"

import { Input } from "@/components/ui/input"
import { PHOTO_STUDIO_LIBRARY_SHAPES } from "@/lib/photo-studio-shape-library"

type VisiblePhotoStudioShapeKind =
  | "rect"
  | "circle"
  | "ellipse"
  | "triangle"
  | "line"
  | "star"

type VisiblePhotoStudioLibraryShapeKind =
  (typeof PHOTO_STUDIO_LIBRARY_SHAPES)[number]["kind"]

type PhotoStudioShapesPanelProps = {
  onAddShape: (
    kind: VisiblePhotoStudioShapeKind | VisiblePhotoStudioLibraryShapeKind
  ) => void
}

const SHAPES: Array<{
  kind: VisiblePhotoStudioShapeKind
  label: string
  icon: typeof Square
}> = [
  { kind: "rect", label: "Rectangle", icon: Square },
  { kind: "circle", label: "Circle", icon: Circle },
  { kind: "ellipse", label: "Ellipse", icon: Diamond },
  { kind: "triangle", label: "Triangle", icon: Triangle },
  { kind: "line", label: "Line", icon: Minus },
  { kind: "star", label: "Star", icon: Star },
]

export function PhotoStudioShapesPanel({
  onAddShape,
}: PhotoStudioShapesPanelProps) {
  const [query, setQuery] = useState("")
  const normalizedQuery = query.trim().toLowerCase()

  const allShapes = useMemo(
    () => [
      ...SHAPES.map((shape) => ({
        kind: shape.kind,
        label: shape.label,
        render: (
          <shape.icon className="size-8 stroke-[1.5]" aria-hidden="true" />
        ),
      })),
      ...PHOTO_STUDIO_LIBRARY_SHAPES.map((shape) => ({
        kind: shape.kind,
        label: shape.label,
        render: (
          <svg
            viewBox={`0 0 ${shape.viewBoxWidth} ${shape.viewBoxHeight}`}
            className="size-8 fill-current"
            aria-hidden="true"
          >
            <path d={shape.path} />
          </svg>
        ),
      })),
    ],
    []
  )

  const filteredShapes = useMemo(() => {
    if (!normalizedQuery) {
      return allShapes
    }

    return allShapes.filter((shape) => {
      return (
        shape.label.toLowerCase().includes(normalizedQuery) ||
        shape.kind.toLowerCase().includes(normalizedQuery)
      )
    })
  }, [allShapes, normalizedQuery])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Shapes
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Add geometric elements and style them from the floating toolbar.
        </p>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search shapes..."
          className="mt-3 h-9 rounded-xl border-white/10 bg-black/20 px-3 text-xs text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)]"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-3 gap-3">
          {filteredShapes.map((shape) => (
            <button
              key={shape.kind}
              type="button"
              onClick={() => onAddShape(shape.kind)}
              className="flex aspect-square items-center justify-center rounded-md border border-transparent bg-[var(--ps-panel-strong)] text-[var(--ps-text)] transition hover:bg-[var(--ps-accent-soft)] hover:text-[var(--ps-accent)] focus:border-[var(--ps-accent)] focus:outline-none"
              title={shape.label}
            >
              {shape.render}
            </button>
          ))}
        </div>

        {filteredShapes.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--ps-text-dim)]">
            No shapes found for "{query}".
          </p>
        ) : null}
      </div>
    </div>
  )
}
