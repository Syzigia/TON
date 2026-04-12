import { useEffect, useRef } from "react"

import type { Canvas as FabricCanvas, FabricObject } from "fabric"

import {
  findWorkspaceRect,
  isWorkspaceObject,
} from "@/lib/photo-studio-fabric-adapter"
import {
  buildLayoutGridSnapTargets,
  buildObjectSnapTarget,
  buildWorkspaceSnapTarget,
  computeSmartGuideSnap,
  getLayoutGridDisplayLines,
  getObjectBounds,
  type SmartGuideLine,
} from "@/lib/photo-studio-smart-guides"
import type {
  PhotoStudioLayoutGrid,
  PhotoStudioSmartGuides,
} from "@/types/photo-studio"

type UsePhotoStudioSmartGuidesProps = {
  canvas: FabricCanvas | null
  smartGuides: PhotoStudioSmartGuides | null | undefined
  layoutGrid: PhotoStudioLayoutGrid | null | undefined
}

type CanvasTransformEvent = {
  target?: FabricObject
}

const SMART_GUIDE_COLOR = "rgba(26, 182, 168, 1)"
const LAYOUT_GRID_MAJOR_COLOR = "rgba(122, 240, 223, 0.55)"
const LAYOUT_GRID_MINOR_COLOR = "rgba(122, 240, 223, 0.22)"

function drawLine(
  canvas: FabricCanvas,
  line: SmartGuideLine,
  color: string,
  width: number
) {
  const ctx = canvas.contextTop
  const viewportTransform = canvas.viewportTransform
  const zoom = canvas.getZoom() || 1
  if (!ctx || !viewportTransform) {
    return
  }

  ctx.save()
  ctx.transform(...viewportTransform)
  ctx.lineWidth = width / zoom
  ctx.strokeStyle = color
  ctx.beginPath()

  if (line.axis === "x") {
    ctx.moveTo(line.position, line.start)
    ctx.lineTo(line.position, line.end)
  } else {
    ctx.moveTo(line.start, line.position)
    ctx.lineTo(line.end, line.position)
  }

  ctx.stroke()
  ctx.restore()
}

function getExcludedObjects(target: FabricObject) {
  const excluded = new Set<FabricObject>([target])
  if (
    target.type === "activeSelection" ||
    target.type === "activeselection"
  ) {
    const selectionObjects =
      (
        target as FabricObject & { getObjects?: () => FabricObject[] }
      ).getObjects?.() ?? []
    selectionObjects.forEach((object) => excluded.add(object))
  }
  return excluded
}

function isSnappableObject(
  candidate: FabricObject,
  excluded: Set<FabricObject>
) {
  if (excluded.has(candidate)) {
    return false
  }

  if (isWorkspaceObject(candidate) || candidate.visible === false) {
    return false
  }

  if (
    candidate.lockMovementX ||
    candidate.lockMovementY ||
    candidate.evented === false ||
    candidate.selectable === false
  ) {
    return false
  }

  return true
}

export function usePhotoStudioSmartGuides({
  canvas,
  smartGuides,
  layoutGrid,
}: UsePhotoStudioSmartGuidesProps) {
  const smartGuidesRef = useRef<PhotoStudioSmartGuides | null>(
    smartGuides ?? null
  )
  const layoutGridRef = useRef<PhotoStudioLayoutGrid | null>(layoutGrid ?? null)
  const activeLinesRef = useRef<SmartGuideLine[]>([])

  useEffect(() => {
    smartGuidesRef.current = smartGuides ?? null
    layoutGridRef.current = layoutGrid ?? null
    canvas?.requestRenderAll()
  }, [canvas, layoutGrid, smartGuides])

  useEffect(() => {
    if (!canvas) {
      return
    }

    const clearLines = () => {
      activeLinesRef.current = []
    }

    const handleObjectMoving = (event: CanvasTransformEvent) => {
      const target = event.target
      const currentSmartGuides = smartGuidesRef.current
      const currentLayoutGrid = layoutGridRef.current
      const workspace = findWorkspaceRect(canvas)

      if (!target || !workspace || !currentSmartGuides?.enabled) {
        clearLines()
        return
      }

      // Ensure canvas-space coords (aCoords) are up-to-date before we read them.
      // Fabric updates aCoords via setCoords() before firing object:moving,
      // but calling it here is a cheap safety guard.
      target.setCoords()
      // Also refresh workspace coords in case canvas size changed since last render.
      workspace.setCoords()

      // threshold: snapThreshold is in screen pixels → divide by zoom to get canvas units,
      // which is the space aCoords lives in.
      const zoom = canvas.getZoom() || 1
      const threshold = currentSmartGuides.snapThreshold / zoom

      const workspaceBounds = getObjectBounds(workspace)
      const excluded = getExcludedObjects(target)
      const snapTargets = [buildWorkspaceSnapTarget(workspaceBounds)]

      if (
        currentLayoutGrid?.snap &&
        currentLayoutGrid.preset &&
        currentLayoutGrid.preset !== "none"
      ) {
        snapTargets.push(
          ...buildLayoutGridSnapTargets(workspaceBounds, currentLayoutGrid)
        )
      }

      canvas
        .getObjects()
        .filter((candidate) => isSnappableObject(candidate, excluded))
        .forEach((candidate) => {
          snapTargets.push(buildObjectSnapTarget(candidate))
        })

      const activeBounds = getObjectBounds(target)
      const result = computeSmartGuideSnap({
        activeBounds,
        workspaceBounds,
        snapTargets,
        threshold,
      })

      // result.deltaX/deltaY are in canvas-space (same as aCoords).
      // target.left/top are also canvas-space → apply directly, no zoom conversion needed.
      if (result.deltaX || result.deltaY) {
        target.set({
          left: (target.left ?? 0) + result.deltaX,
          top: (target.top ?? 0) + result.deltaY,
        })
        target.setCoords()
      }

      activeLinesRef.current = result.lines
    }

    const handleBeforeRender = () => {
      const ctx = canvas.contextTop
      if (!ctx) {
        return
      }

      canvas.clearContext(ctx)
    }

    const handleAfterRender = () => {
      const workspace = findWorkspaceRect(canvas)
      const currentLayoutGrid = layoutGridRef.current
      if (
        workspace &&
        currentLayoutGrid?.visible &&
        currentLayoutGrid.preset !== "none"
      ) {
        // Ensure aCoords reflects the current workspace dimensions after any resize.
        workspace.setCoords()
        const workspaceBounds = getObjectBounds(workspace)
        const { majorLines, minorLines } = getLayoutGridDisplayLines(
          workspaceBounds,
          currentLayoutGrid.preset
        )
        minorLines.forEach((line) =>
          drawLine(canvas, line, LAYOUT_GRID_MINOR_COLOR, 0.8)
        )
        majorLines.forEach((line) =>
          drawLine(canvas, line, LAYOUT_GRID_MAJOR_COLOR, 1)
        )
      }

      activeLinesRef.current.forEach((line) =>
        drawLine(canvas, line, SMART_GUIDE_COLOR, 1.2)
      )
    }

    const handleMouseUp = () => {
      clearLines()
      canvas.requestRenderAll()
    }

    canvas.on("object:moving", handleObjectMoving)
    canvas.on("before:render", handleBeforeRender)
    canvas.on("after:render", handleAfterRender)
    canvas.on("mouse:up", handleMouseUp)

    return () => {
      canvas.off("object:moving", handleObjectMoving)
      canvas.off("before:render", handleBeforeRender)
      canvas.off("after:render", handleAfterRender)
      canvas.off("mouse:up", handleMouseUp)
      clearLines()
    }
  }, [canvas])
}
