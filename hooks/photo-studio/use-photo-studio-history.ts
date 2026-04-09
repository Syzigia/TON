import { useCallback, useMemo, useState } from "react"

import type { PhotoStudioDocument } from "@/types/photo-studio"

type HistoryState = {
  past: PhotoStudioDocument[]
  future: PhotoStudioDocument[]
}

export function usePhotoStudioHistory() {
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    future: [],
  })

  const canUndo = useMemo(() => history.past.length > 0, [history.past.length])
  const canRedo = useMemo(
    () => history.future.length > 0,
    [history.future.length]
  )

  const push = useCallback((document: PhotoStudioDocument) => {
    setHistory((current) => ({
      past: [...current.past.slice(-39), document],
      future: [],
    }))
  }, [])

  const reset = useCallback(() => {
    setHistory({
      past: [],
      future: [],
    })
  }, [])

  const undo = useCallback((current: PhotoStudioDocument) => {
    let previous: PhotoStudioDocument | null = null

    setHistory((state) => {
      if (!state.past.length) {
        return state
      }

      previous = state.past[state.past.length - 1]
      return {
        past: state.past.slice(0, -1),
        future: [current, ...state.future].slice(0, 40),
      }
    })

    return previous
  }, [])

  const redo = useCallback((current: PhotoStudioDocument) => {
    let next: PhotoStudioDocument | null = null

    setHistory((state) => {
      if (!state.future.length) {
        return state
      }

      next = state.future[0]
      return {
        past: [...state.past, current].slice(-40),
        future: state.future.slice(1),
      }
    })

    return next
  }, [])

  return {
    canUndo,
    canRedo,
    push,
    reset,
    undo,
    redo,
  }
}
