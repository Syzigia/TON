import { useEffect, useRef } from "react"

type UsePhotoStudioLoadStateProps = {
  ready: boolean
  onLoad: () => Promise<void>
}

export function usePhotoStudioLoadState({
  ready,
  onLoad,
}: UsePhotoStudioLoadStateProps) {
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!ready) {
      initializedRef.current = false
      return
    }

    if (initializedRef.current) {
      return
    }

    initializedRef.current = true
    void onLoad()
  }, [onLoad, ready])
}
