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

    let animationFrame: number | null = null
    const observer = new ResizeObserver(() => {
      if (animationFrame !== null) {
        return
      }

      animationFrame = requestAnimationFrame(() => {
        animationFrame = null
        onResize()
      })
    })

    observer.observe(container)
    return () => {
      observer.disconnect()
      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame)
      }
    }
  }, [container, onResize])
}
