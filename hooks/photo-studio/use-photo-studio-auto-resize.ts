import { useEffect } from "react"

type UsePhotoStudioAutoResizeProps = {
  container: HTMLDivElement | null
  onResize: () => void
}

export function usePhotoStudioAutoResize({
  container,
  onResize,
}: UsePhotoStudioAutoResizeProps) {
  useEffect(() => {
    if (!container) {
      return
    }

    const observer = new ResizeObserver(() => {
      onResize()
    })

    observer.observe(container)
    return () => observer.disconnect()
  }, [container, onResize])
}
