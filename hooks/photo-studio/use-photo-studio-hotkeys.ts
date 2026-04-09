import { useEffect } from "react"

type UsePhotoStudioHotkeysProps = {
  onDelete: () => void
  onDuplicate: () => void
  onUndo: () => void
  onRedo: () => void
  onGroup: () => void
  onUngroup: () => void
  onSelectTool: () => void
  onImagesTool: () => void
  onTextTool: () => void
  onShapesTool: () => void
  onLayersTool: () => void
  onSettingsTool: () => void
  onFit: () => void
  onActualSize: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onBringForward: () => void
  onSendBackward: () => void
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return Boolean(target.closest('input, textarea, [contenteditable="true"]'))
}

export function usePhotoStudioHotkeys({
  onDelete,
  onDuplicate,
  onUndo,
  onRedo,
  onGroup,
  onUngroup,
  onSelectTool,
  onImagesTool,
  onTextTool,
  onShapesTool,
  onLayersTool,
  onSettingsTool,
  onFit,
  onActualSize,
  onZoomIn,
  onZoomOut,
  onBringForward,
  onSendBackward,
}: UsePhotoStudioHotkeysProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return
      }

      const modifier = event.ctrlKey || event.metaKey

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault()
        onDelete()
        return
      }

      if (modifier && event.key.toLowerCase() === "d") {
        event.preventDefault()
        onDuplicate()
        return
      }

      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault()
        if (event.shiftKey) {
          onRedo()
        } else {
          onUndo()
        }
        return
      }

      if (modifier && event.key.toLowerCase() === "g") {
        event.preventDefault()
        if (event.shiftKey) {
          onUngroup()
        } else {
          onGroup()
        }
        return
      }

      if (modifier && event.key === "0") {
        event.preventDefault()
        onFit()
        return
      }

      if (modifier && event.key === "1") {
        event.preventDefault()
        onActualSize()
        return
      }

      if (modifier && event.key === "=") {
        event.preventDefault()
        onZoomIn()
        return
      }

      if (modifier && event.key === "-") {
        event.preventDefault()
        onZoomOut()
        return
      }

      if (event.key === "[") {
        event.preventDefault()
        onSendBackward()
        return
      }

      if (event.key === "]") {
        event.preventDefault()
        onBringForward()
        return
      }

      if (event.key === "v" || event.key === "V") {
        onSelectTool()
      } else if (event.key === "i" || event.key === "I") {
        onImagesTool()
      } else if (event.key === "t" || event.key === "T") {
        onTextTool()
      } else if (event.key === "s" || event.key === "S") {
        if (!modifier) {
          onShapesTool()
        }
      } else if (event.key === "l" || event.key === "L") {
        onLayersTool()
      } else if (event.key === ",") {
        onSettingsTool()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    onDelete,
    onDuplicate,
    onFit,
    onGroup,
    onImagesTool,
    onActualSize,
    onBringForward,
    onLayersTool,
    onRedo,
    onSelectTool,
    onSendBackward,
    onSettingsTool,
    onShapesTool,
    onTextTool,
    onUngroup,
    onUndo,
    onZoomIn,
    onZoomOut,
  ])
}
