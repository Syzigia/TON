import { useEffect } from "react"

import type { Canvas as FabricCanvas } from "fabric"

type UsePhotoStudioCanvasEventsProps = {
  canvas: FabricCanvas | null
  onSelectionChange: () => void
  onSceneChange: () => void
}

export function usePhotoStudioCanvasEvents({
  canvas,
  onSelectionChange,
  onSceneChange,
}: UsePhotoStudioCanvasEventsProps) {
  useEffect(() => {
    if (!canvas) {
      return
    }

    canvas.on("selection:created", onSelectionChange)
    canvas.on("selection:updated", onSelectionChange)
    canvas.on("selection:cleared", onSelectionChange)
    canvas.on("object:modified", onSceneChange)
    canvas.on("text:changed", onSceneChange)

    return () => {
      canvas.off("selection:created", onSelectionChange)
      canvas.off("selection:updated", onSelectionChange)
      canvas.off("selection:cleared", onSelectionChange)
      canvas.off("object:modified", onSceneChange)
      canvas.off("text:changed", onSceneChange)
    }
  }, [canvas, onSceneChange, onSelectionChange])
}
