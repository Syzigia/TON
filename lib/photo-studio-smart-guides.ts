import type { FabricObject } from "fabric"

import type {
  PhotoStudioLayoutGrid,
  PhotoStudioLayoutGridPreset,
} from "@/types/photo-studio"

type Axis = "x" | "y"
type AnchorRole = "start" | "center" | "end"
type GuideSource = "workspace" | "layout-grid" | "object"

export type SmartGuideBounds = {
  left: number
  top: number
  width: number
  height: number
  right: number
  bottom: number
  centerX: number
  centerY: number
}

type AxisAnchor = {
  axis: Axis
  role: AnchorRole
  value: number
}

type SnapTarget = {
  source: GuideSource
  bounds: SmartGuideBounds
  anchors: AxisAnchor[]
}

export type SmartGuideLine = {
  axis: Axis
  position: number
  start: number
  end: number
  source: GuideSource
}

export type SmartGuideComputation = {
  deltaX: number
  deltaY: number
  lines: SmartGuideLine[]
}

function round(value: number) {
  return Math.round(value * 1000) / 1000
}

export function getObjectBounds(object: FabricObject): SmartGuideBounds {
  // Use aCoords (canvas-space corner coordinates, before viewport transform).
  // getBoundingRect() returns screen-space (after viewport transform), which
  // would cause a double-transform when rendered via ctx.transform(viewportTransform),
  // making the grid break at any zoom level other than 100%.
  const coords = object.aCoords as
    | { tl: { x: number; y: number }; tr: { x: number; y: number }; bl: { x: number; y: number }; br: { x: number; y: number } }
    | undefined

  if (coords) {
    const xs = [coords.tl.x, coords.tr.x, coords.bl.x, coords.br.x]
    const ys = [coords.tl.y, coords.tr.y, coords.bl.y, coords.br.y]
    const left = Math.min(...xs)
    const top = Math.min(...ys)
    const right = Math.max(...xs)
    const bottom = Math.max(...ys)
    const width = right - left
    const height = bottom - top
    return {
      left,
      top,
      width,
      height,
      right,
      bottom,
      centerX: left + width / 2,
      centerY: top + height / 2,
    }
  }

  // Fallback for objects that haven't called setCoords() yet
  const left = object.left ?? 0
  const top = object.top ?? 0
  const width = (object.width ?? 0) * (object.scaleX ?? 1)
  const height = (object.height ?? 0) * (object.scaleY ?? 1)
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  }
}

export function getBoundsAnchors(bounds: SmartGuideBounds): AxisAnchor[] {
  return [
    { axis: "x", role: "start", value: bounds.left },
    { axis: "x", role: "center", value: bounds.centerX },
    { axis: "x", role: "end", value: bounds.right },
    { axis: "y", role: "start", value: bounds.top },
    { axis: "y", role: "center", value: bounds.centerY },
    { axis: "y", role: "end", value: bounds.bottom },
  ]
}

export function getLayoutGridFractions(
  preset: PhotoStudioLayoutGridPreset
): number[] {
  if (preset === "thirds") {
    return [1 / 3, 2 / 3]
  }

  if (preset === "quarters") {
    return [1 / 4, 1 / 2, 3 / 4]
  }

  return []
}

export function getLayoutGridLines(
  bounds: SmartGuideBounds,
  preset: PhotoStudioLayoutGridPreset
): SmartGuideLine[] {
  const fractions = getLayoutGridFractions(preset)
  const lines: SmartGuideLine[] = []

  for (const fraction of fractions) {
    const x = bounds.left + bounds.width * fraction
    lines.push({
      axis: "x",
      position: round(x),
      start: bounds.top,
      end: bounds.bottom,
      source: "layout-grid",
    })

    const y = bounds.top + bounds.height * fraction
    lines.push({
      axis: "y",
      position: round(y),
      start: bounds.left,
      end: bounds.right,
      source: "layout-grid",
    })
  }

  return lines
}

export function getLayoutGridDisplayLines(
  bounds: SmartGuideBounds,
  preset: PhotoStudioLayoutGridPreset
) {
  const majorFractions = getLayoutGridFractions(preset)
  const majorCount = preset === "thirds" ? 3 : preset === "quarters" ? 4 : 0
  const minorPerMajor = 4

  const majorLines = getLayoutGridLines(bounds, preset)
  const minorLines: SmartGuideLine[] = []

  if (!majorCount) {
    return {
      majorLines,
      minorLines,
    }
  }

  const totalSteps = majorCount * minorPerMajor
  for (let index = 1; index < totalSteps; index += 1) {
    const fraction = index / totalSteps
    if (majorFractions.some((value) => Math.abs(value - fraction) < 0.0001)) {
      continue
    }

    const x = bounds.left + bounds.width * fraction
    minorLines.push({
      axis: "x",
      position: round(x),
      start: bounds.top,
      end: bounds.bottom,
      source: "layout-grid",
    })

    const y = bounds.top + bounds.height * fraction
    minorLines.push({
      axis: "y",
      position: round(y),
      start: bounds.left,
      end: bounds.right,
      source: "layout-grid",
    })
  }

  return {
    majorLines,
    minorLines,
  }
}

export function buildWorkspaceSnapTarget(bounds: SmartGuideBounds): SnapTarget {
  return {
    source: "workspace",
    bounds,
    anchors: getBoundsAnchors(bounds),
  }
}

export function buildLayoutGridSnapTargets(
  bounds: SmartGuideBounds,
  layoutGrid: Pick<PhotoStudioLayoutGrid, "preset">
): SnapTarget[] {
  return getLayoutGridLines(bounds, layoutGrid.preset).map((line) => ({
    source: "layout-grid",
    bounds,
    anchors: [
      {
        axis: line.axis,
        role: "center",
        value: line.position,
      },
    ],
  }))
}

export function buildObjectSnapTarget(object: FabricObject): SnapTarget {
  const bounds = getObjectBounds(object)
  return {
    source: "object",
    bounds,
    anchors: getBoundsAnchors(bounds),
  }
}

type BestAxisMatch = {
  delta: number
  distance: number
  line: SmartGuideLine
}

function createGuideLine(params: {
  axis: Axis
  source: GuideSource
  position: number
  activeBounds: SmartGuideBounds
  targetBounds: SmartGuideBounds
}): SmartGuideLine {
  if (params.axis === "x") {
    return {
      axis: "x",
      position: round(params.position),
      start: Math.min(params.activeBounds.top, params.targetBounds.top),
      end: Math.max(params.activeBounds.bottom, params.targetBounds.bottom),
      source: params.source,
    }
  }

  return {
    axis: "y",
    position: round(params.position),
    start: Math.min(params.activeBounds.left, params.targetBounds.left),
    end: Math.max(params.activeBounds.right, params.targetBounds.right),
    source: params.source,
  }
}

export function computeSmartGuideSnap(params: {
  activeBounds: SmartGuideBounds
  workspaceBounds: SmartGuideBounds
  snapTargets: SnapTarget[]
  threshold: number
}): SmartGuideComputation {
  const activeAnchors = getBoundsAnchors(params.activeBounds)
  let bestX: BestAxisMatch | null = null
  let bestY: BestAxisMatch | null = null

  for (const target of params.snapTargets) {
    for (const activeAnchor of activeAnchors) {
      for (const targetAnchor of target.anchors) {
        if (activeAnchor.axis !== targetAnchor.axis) {
          continue
        }

        const distance = Math.abs(activeAnchor.value - targetAnchor.value)
        if (distance > params.threshold) {
          continue
        }

        const match: BestAxisMatch = {
          delta: targetAnchor.value - activeAnchor.value,
          distance,
          line: createGuideLine({
            axis: activeAnchor.axis,
            source: target.source,
            position: targetAnchor.value,
            activeBounds: params.activeBounds,
            targetBounds:
              target.source === "object"
                ? target.bounds
                : params.workspaceBounds,
          }),
        }

        if (activeAnchor.axis === "x") {
          if (!bestX || match.distance < bestX.distance) {
            bestX = match
          }
        } else if (!bestY || match.distance < bestY.distance) {
          bestY = match
        }
      }
    }
  }

  const lines: SmartGuideLine[] = []
  if (bestX) {
    lines.push(bestX.line)
  }
  if (bestY) {
    lines.push(bestY.line)
  }

  return {
    deltaX: round(bestX?.delta ?? 0),
    deltaY: round(bestY?.delta ?? 0),
    lines,
  }
}
