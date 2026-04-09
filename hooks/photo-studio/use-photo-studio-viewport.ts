import { useCallback, useState, useEffect } from "react"
import type { Canvas as FabricCanvas } from "fabric"

import {
  findWorkspaceRect,
  type PhotoStudioFabricModule,
} from "@/lib/photo-studio-fabric-adapter"
import { usePhotoStudioAutoResize } from "@/hooks/photo-studio/use-photo-studio-auto-resize"

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function applyWorkspaceViewportClip(params: {
  canvas: FabricCanvas
  fabricModule: PhotoStudioFabricModule
  workspace: NonNullable<ReturnType<typeof findWorkspaceRect>>
}) {
  params.canvas.clipPath = new params.fabricModule.Rect({
    left: params.workspace.left,
    top: params.workspace.top,
    width: params.workspace.width,
    height: params.workspace.height,
    absolutePositioned: true,
    rx: 4,
    ry: 4,
  })
}

type UsePhotoStudioViewportProps = {
  canvas: FabricCanvas | null
  container: HTMLDivElement | null
  fabricModule: PhotoStudioFabricModule | null
}

type CanvasPointerEvent = {
  e: (MouseEvent | TouchEvent) & {
    code?: string
    button?: number
    clientX?: number
    clientY?: number
  }
}

type CanvasWheelEvent = {
  e: WheelEvent & {
    offsetX: number
    offsetY: number
  }
}

export function usePhotoStudioViewport({
  canvas,
  container,
  fabricModule,
}: UsePhotoStudioViewportProps) {
  const [zoom, setZoom] = useState(1)

  const fitToScreen = useCallback(() => {
    if (!canvas || !container || !fabricModule) {
      return
    }

    const fabricCanvas = canvas
    const workspace = findWorkspaceRect(canvas)
    if (!workspace) {
      return
    }

    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) {
      return
    }

    fabricCanvas.setDimensions({ width, height })

    const scale = Math.min(
      (width * 0.8) / (workspace.width ?? 1),
      (height * 0.78) / (workspace.height ?? 1),
      1
    )

    const translateX =
      width / 2 - ((workspace.left ?? 0) + (workspace.width ?? 0) / 2) * scale
    const translateY =
      height / 2 - ((workspace.top ?? 0) + (workspace.height ?? 0) / 2) * scale

    fabricCanvas.setViewportTransform([
      scale,
      0,
      0,
      scale,
      translateX,
      translateY,
    ])
    applyWorkspaceViewportClip({
      canvas: fabricCanvas,
      fabricModule,
      workspace,
    })
    fabricCanvas.requestRenderAll()
    setZoom(scale)
  }, [canvas, container, fabricModule])

  const setCanvasZoom = useCallback(
    (nextZoom: number) => {
      if (!canvas || !fabricModule) {
        return
      }

      const clamped = clamp(nextZoom, 0.2, 4)
      const center = canvas.getCenter()
      canvas.zoomToPoint(
        new fabricModule.Point(center.left, center.top),
        clamped
      )
      canvas.requestRenderAll()
      setZoom(clamped)
    },
    [canvas, fabricModule]
  )

  usePhotoStudioAutoResize({
    container,
    onResize: fitToScreen,
  })

  // Add panning and scroll wheel support
  useEffect(() => {
    if (!canvas || !fabricModule) return

    let isDragging = false
    let lastPosX = 0
    let lastPosY = 0

    const handleWheel = (opt: CanvasWheelEvent) => {
      const evt = opt.e
      evt.preventDefault()
      evt.stopPropagation()

      if (evt.ctrlKey || evt.metaKey) {
        const delta = evt.deltaY
        let newZoom = canvas.getZoom()
        newZoom *= 0.999 ** delta
        newZoom = clamp(newZoom, 0.2, 4)
        canvas.zoomToPoint(
          new fabricModule.Point(evt.offsetX, evt.offsetY),
          newZoom
        )
        setZoom(newZoom)
      }
    }

    const handleMouseDown = (opt: CanvasPointerEvent) => {
      const evt = opt.e
      if (
        typeof evt.clientX !== "number" ||
        typeof evt.clientY !== "number"
      ) {
        return
      }

      if (evt.altKey || evt.button === 1 || evt.code === "Space") {
        isDragging = true
        canvas.selection = false
        lastPosX = evt.clientX
        lastPosY = evt.clientY
        evt.preventDefault()
        evt.stopPropagation()
      }
    }

    const handleMouseMove = (opt: CanvasPointerEvent) => {
      if (isDragging) {
        const e = opt.e
        if (
          typeof e.clientX !== "number" ||
          typeof e.clientY !== "number"
        ) {
          return
        }

        const vpt = canvas.viewportTransform
        if (vpt) {
          vpt[4] += e.clientX - lastPosX
          vpt[5] += e.clientY - lastPosY
          canvas.setViewportTransform(vpt)
          canvas.requestRenderAll()
          lastPosX = e.clientX
          lastPosY = e.clientY
        }
      }
    }

    const handleMouseUp = () => {
      canvas.setViewportTransform(canvas.viewportTransform)
      isDragging = false
      canvas.selection = true
    }

    canvas.on("mouse:wheel", handleWheel)
    canvas.on("mouse:down", handleMouseDown)
    canvas.on("mouse:move", handleMouseMove)
    canvas.on("mouse:up", handleMouseUp)

    return () => {
      canvas.off("mouse:wheel", handleWheel)
      canvas.off("mouse:down", handleMouseDown)
      canvas.off("mouse:move", handleMouseMove)
      canvas.off("mouse:up", handleMouseUp)
    }
  }, [canvas, fabricModule])

  return {
    zoom,
    fitToScreen,
    setCanvasZoom,
    zoomIn: () => setCanvasZoom(zoom + 0.1),
    zoomOut: () => setCanvasZoom(zoom - 0.1),
  }
}
