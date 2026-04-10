"use client"

import { useEffect, useRef } from "react"
import type { Canvas as FabricCanvas } from "fabric"

import type {
  PhotoStudioFabricModule,
  PhotoStudioRuntimeObject,
} from "@/lib/photo-studio-fabric-adapter"
import type { PhotoStudioDrawState } from "@/types/photo-studio"

// ─── Types ────────────────────────────────────────────────────────────────────

type Vec2 = { x: number; y: number }

type PenAnchor = {
  x: number
  y: number
  cpIn: Vec2 | null   // incoming bezier handle (canvas-space)
  cpOut: Vec2 | null  // outgoing bezier handle (canvas-space)
}

type PenToolState = {
  isDrawing: boolean
  anchors: PenAnchor[]
  isDragging: boolean
  mouseDownPoint: Vec2 | null
  cursorX: number
  cursorY: number
}

type FabricPointerEvent = {
  e: MouseEvent
  pointer?: Vec2
  scenePoint?: Vec2
}

// ─── Props ────────────────────────────────────────────────────────────────────

type UsePhotoStudioPenToolProps = {
  canvas: FabricCanvas | null
  fabricModule: PhotoStudioFabricModule | null
  isActive: boolean
  drawState: PhotoStudioDrawState
  containerElement: HTMLDivElement | null
  onCommit: () => void
  onFinish: () => void
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CLOSE_THRESHOLD_PX = 10
const ACCENT_COLOR = "#19b8aa"
const HANDLE_COLOR = "#19b8aa"
const NODE_SIZE = 6

// ─── Helpers ──────────────────────────────────────────────────────────────────

function canvasToScreen(pt: Vec2, vpt: number[]): Vec2 {
  return {
    x: vpt[0] * pt.x + vpt[2] * pt.y + vpt[4],
    y: vpt[1] * pt.x + vpt[3] * pt.y + vpt[5],
  }
}

function screenDist(a: Vec2, b: Vec2): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
}

function getCanvasPoint(canvas: FabricCanvas, e: MouseEvent): Vec2 {
  const rect = (canvas as unknown as { upperCanvasEl: HTMLCanvasElement }).upperCanvasEl.getBoundingClientRect()
  const screenX = e.clientX - rect.left
  const screenY = e.clientY - rect.top
  const vpt = canvas.viewportTransform as number[]
  const a = vpt[0], d = vpt[3], e_ = vpt[4], f = vpt[5]
  return {
    x: (screenX - e_) / a,
    y: (screenY - f) / d,
  }
}

// Build SVG path string in canvas-space — used when committing to Fabric.js
function buildSvgPath(anchors: PenAnchor[], close: boolean): string {
  if (anchors.length === 0) return ""
  const parts: string[] = [`M ${anchors[0].x} ${anchors[0].y}`]

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i]
    const b = anchors[i + 1]
    if (!a.cpOut && !b.cpIn) {
      parts.push(`L ${b.x} ${b.y}`)
    } else {
      const cp1 = a.cpOut ?? { x: a.x, y: a.y }
      const cp2 = b.cpIn ?? { x: b.x, y: b.y }
      parts.push(`C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${b.x} ${b.y}`)
    }
  }

  if (close && anchors.length > 1) {
    const a = anchors[anchors.length - 1]
    const b = anchors[0]
    if (!a.cpOut && !b.cpIn) {
      parts.push("Z")
    } else {
      const cp1 = a.cpOut ?? { x: a.x, y: a.y }
      const cp2 = b.cpIn ?? { x: b.x, y: b.y }
      parts.push(`C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${b.x} ${b.y} Z`)
    }
  }

  return parts.join(" ")
}

// Build SVG path string in screen-space — used for the SVG overlay display
function buildSvgPathScreen(anchors: PenAnchor[], close: boolean, vpt: number[]): string {
  if (anchors.length === 0) return ""
  const first = canvasToScreen(anchors[0], vpt)
  const parts: string[] = [`M ${first.x} ${first.y}`]

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i]
    const b = anchors[i + 1]
    const bScreen = canvasToScreen(b, vpt)
    if (!a.cpOut && !b.cpIn) {
      parts.push(`L ${bScreen.x} ${bScreen.y}`)
    } else {
      const cp1 = canvasToScreen(a.cpOut ?? { x: a.x, y: a.y }, vpt)
      const cp2 = canvasToScreen(b.cpIn ?? { x: b.x, y: b.y }, vpt)
      parts.push(`C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${bScreen.x} ${bScreen.y}`)
    }
  }

  if (close && anchors.length > 1) {
    const a = anchors[anchors.length - 1]
    const b = anchors[0]
    const bScreen = canvasToScreen(b, vpt)
    if (!a.cpOut && !b.cpIn) {
      parts.push("Z")
    } else {
      const cp1 = canvasToScreen(a.cpOut ?? { x: a.x, y: a.y }, vpt)
      const cp2 = canvasToScreen(b.cpIn ?? { x: b.x, y: b.y }, vpt)
      parts.push(`C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${bScreen.x} ${bScreen.y} Z`)
    }
  }

  return parts.join(" ")
}

// ─── SVG overlay helpers ──────────────────────────────────────────────────────

const SVG_NS = "http://www.w3.org/2000/svg"

function ensureSvgEl(svg: SVGSVGElement, id: string, tag: string): SVGElement {
  let el = svg.getElementById(id)
  if (!el) {
    el = document.createElementNS(SVG_NS, tag)
    el.id = id
    svg.appendChild(el)
  }
  return el as SVGElement
}

function setAttrs(el: SVGElement, attrs: Record<string, string | number>) {
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v))
  }
}

function removeSvgEl(svg: SVGSVGElement, id: string) {
  const el = svg.getElementById(id)
  if (el) el.remove()
}

function redrawOverlay(
  svg: SVGSVGElement,
  state: PenToolState,
  vpt: number[],
  strokeColor: string
) {
  const { anchors, cursorX, cursorY, isDragging } = state

  // ── Committed path (screen-space coordinates) ──
  const committedEl = ensureSvgEl(svg, "ps-pen-committed", "path") as SVGPathElement
  if (anchors.length > 1) {
    const d = buildSvgPathScreen(anchors, false, vpt)
    setAttrs(committedEl, {
      d,
      fill: "none",
      stroke: strokeColor,
      "stroke-width": 1.5,
    })
  } else {
    committedEl.removeAttribute("d")
  }

  // ── Preview segment (screen-space) ──
  const previewEl = ensureSvgEl(svg, "ps-pen-preview", "path") as SVGPathElement
  if (anchors.length > 0) {
    const last = anchors[anchors.length - 1]
    const lastScreen = canvasToScreen(last, vpt)
    const cursorScreen = canvasToScreen({ x: cursorX, y: cursorY }, vpt)

    let previewD: string
    if (last.cpOut) {
      const cp1Screen = canvasToScreen(last.cpOut, vpt)
      previewD = `M ${lastScreen.x} ${lastScreen.y} C ${cp1Screen.x} ${cp1Screen.y} ${cursorScreen.x} ${cursorScreen.y} ${cursorScreen.x} ${cursorScreen.y}`
    } else {
      previewD = `M ${lastScreen.x} ${lastScreen.y} L ${cursorScreen.x} ${cursorScreen.y}`
    }

    setAttrs(previewEl, {
      d: previewD,
      fill: "none",
      stroke: ACCENT_COLOR,
      "stroke-width": 1,
      "stroke-dasharray": "4 3",
      opacity: "0.7",
    })
  } else {
    previewEl.removeAttribute("d")
  }

  // ── Remove stale anchor/handle elements ──
  svg.querySelectorAll("[data-pen-anchor]").forEach(el => el.remove())
  svg.querySelectorAll("[data-pen-handle]").forEach(el => el.remove())
  svg.querySelectorAll("[data-pen-handle-line]").forEach(el => el.remove())

  // ── Draw anchor nodes and handles (all in screen-space) ──
  anchors.forEach((anchor, i) => {
    const screen = canvasToScreen(anchor, vpt)
    const isFirst = i === 0
    const isSmooth = anchor.cpOut !== null || anchor.cpIn !== null

    if (isSmooth) {
      const circle = document.createElementNS(SVG_NS, "circle") as SVGCircleElement
      circle.setAttribute("data-pen-anchor", String(i))
      setAttrs(circle, {
        cx: screen.x,
        cy: screen.y,
        r: NODE_SIZE / 2,
        fill: "white",
        stroke: isFirst ? "#ff6b6b" : ACCENT_COLOR,
        "stroke-width": 1.5,
      })
      svg.appendChild(circle)
    } else {
      const rect = document.createElementNS(SVG_NS, "rect") as SVGRectElement
      rect.setAttribute("data-pen-anchor", String(i))
      setAttrs(rect, {
        x: screen.x - NODE_SIZE / 2,
        y: screen.y - NODE_SIZE / 2,
        width: NODE_SIZE,
        height: NODE_SIZE,
        fill: "white",
        stroke: isFirst ? "#ff6b6b" : ACCENT_COLOR,
        "stroke-width": 1.5,
      })
      svg.appendChild(rect)
    }

    // Draw bezier handles for the last anchor while dragging
    const showHandles = isDragging && i === anchors.length - 1
    if (showHandles) {
      for (const [cpKey, cpVal] of [["cpOut", anchor.cpOut], ["cpIn", anchor.cpIn]] as [string, Vec2 | null][]) {
        if (!cpVal) continue
        const cpScreen = canvasToScreen(cpVal, vpt)

        const line = document.createElementNS(SVG_NS, "line") as SVGLineElement
        line.setAttribute("data-pen-handle-line", `${i}-${cpKey}`)
        setAttrs(line, {
          x1: screen.x, y1: screen.y,
          x2: cpScreen.x, y2: cpScreen.y,
          stroke: HANDLE_COLOR,
          "stroke-width": 1,
          opacity: "0.6",
        })
        svg.appendChild(line)

        const dot = document.createElementNS(SVG_NS, "circle") as SVGCircleElement
        dot.setAttribute("data-pen-handle", `${i}-${cpKey}`)
        setAttrs(dot, {
          cx: cpScreen.x,
          cy: cpScreen.y,
          r: 3,
          fill: HANDLE_COLOR,
          stroke: "white",
          "stroke-width": 1,
        })
        svg.appendChild(dot)
      }
    }
  })

  // ── Close-path indicator: ring around first anchor when cursor is near ──
  if (anchors.length > 1) {
    const firstScreen = canvasToScreen(anchors[0], vpt)
    const cursorScreen = canvasToScreen({ x: cursorX, y: cursorY }, vpt)
    if (screenDist(firstScreen, cursorScreen) <= CLOSE_THRESHOLD_PX) {
      const closeRing = ensureSvgEl(svg, "ps-pen-close-ring", "circle") as SVGCircleElement
      setAttrs(closeRing, {
        cx: firstScreen.x,
        cy: firstScreen.y,
        r: NODE_SIZE + 3,
        fill: "none",
        stroke: "#ff6b6b",
        "stroke-width": 1.5,
        opacity: "0.8",
      })
    } else {
      removeSvgEl(svg, "ps-pen-close-ring")
    }
  }
}

function clearOverlay(svg: SVGSVGElement) {
  while (svg.firstChild) svg.removeChild(svg.firstChild)
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function usePhotoStudioPenTool({
  canvas,
  fabricModule,
  isActive,
  drawState,
  containerElement,
  onCommit,
  onFinish,
}: UsePhotoStudioPenToolProps) {
  const stateRef = useRef<PenToolState>({
    isDrawing: false,
    anchors: [],
    isDragging: false,
    mouseDownPoint: null,
    cursorX: 0,
    cursorY: 0,
  })

  const svgRef = useRef<SVGSVGElement | null>(null)

  // Keep callbacks and drawState in refs to avoid stale closures
  // and prevent effect re-runs when these change mid-drawing
  const drawStateRef = useRef(drawState)
  const onCommitRef = useRef(onCommit)
  const onFinishRef = useRef(onFinish)

  useEffect(() => { drawStateRef.current = drawState }, [drawState])
  useEffect(() => { onCommitRef.current = onCommit }, [onCommit])
  useEffect(() => { onFinishRef.current = onFinish }, [onFinish])

  useEffect(() => {
    if (!canvas || !fabricModule || !isActive || !containerElement) return

    // Capture non-null locals so TypeScript can narrow inside closures
    const c = canvas
    const fm = fabricModule

    // ── Create SVG overlay ──
    const svg = document.createElementNS(SVG_NS, "svg") as SVGSVGElement
    svg.style.position = "absolute"
    svg.style.inset = "0"
    svg.style.width = "100%"
    svg.style.height = "100%"
    svg.style.zIndex = "10"
    svg.style.pointerEvents = "none"
    containerElement.appendChild(svg)
    svgRef.current = svg

    // Reset state
    const state = stateRef.current
    state.isDrawing = false
    state.anchors = []
    state.isDragging = false
    state.mouseDownPoint = null

    c.selection = false
    c.discardActiveObject()
    c.requestRenderAll()

    const getVpt = () => c.viewportTransform as number[]

    function commitPath(close: boolean) {
      const { anchors } = stateRef.current
      if (anchors.length < 2) {
        stateRef.current.isDrawing = false
        stateRef.current.anchors = []
        stateRef.current.isDragging = false
        if (svgRef.current) clearOverlay(svgRef.current)
        onFinishRef.current()
        return
      }

      const ds = drawStateRef.current
      const pathStr = buildSvgPath(anchors, close)

      const pathObj = new fm.Path(pathStr, {
        fill: "transparent",
        stroke: ds.brushColor,
        strokeWidth: ds.brushWidth,
        strokeLineCap: "round",
        strokeLineJoin: "round",
      }) as PhotoStudioRuntimeObject

      pathObj.photoStudioLayerId = crypto.randomUUID()
      pathObj.photoStudioLayerType = "shape"
      pathObj.photoStudioLayerName = "Vector Path"
      pathObj.photoStudioShapeKind = "freehand"

      // Restore selection before adding so the object can be properly selected
      c.selection = true
      c.add(pathObj)
      c.setActiveObject(pathObj)
      c.requestRenderAll()

      onCommitRef.current()

      stateRef.current.isDrawing = false
      stateRef.current.anchors = []
      stateRef.current.isDragging = false

      if (svgRef.current) clearOverlay(svgRef.current)

      // Switch to selection sub-tool so user can immediately edit the path
      onFinishRef.current()
    }

    // ── mouse:down ──
    const handleMouseDown = (opt: FabricPointerEvent) => {
      const e = opt.e
      if (e.button !== 0) return

      c.selection = false
      c.discardActiveObject()

      const pt = getCanvasPoint(c, e)
      const state = stateRef.current
      const vpt = getVpt()

      // Check if clicking near the first anchor to close path
      if (state.anchors.length > 1) {
        const firstScreen = canvasToScreen(state.anchors[0], vpt)
        const clickScreen = canvasToScreen(pt, vpt)
        if (screenDist(firstScreen, clickScreen) <= CLOSE_THRESHOLD_PX) {
          commitPath(true)
          return
        }
      }

      state.anchors.push({ x: pt.x, y: pt.y, cpIn: null, cpOut: null })
      state.isDrawing = true
      state.isDragging = false
      state.mouseDownPoint = pt

      if (svgRef.current) {
        redrawOverlay(svgRef.current, state, vpt, drawStateRef.current.brushColor)
      }
    }

    // ── Shared move logic ──
    const handleMouseMove = (opt: FabricPointerEvent) => {
      const e = opt.e
      const pt = getCanvasPoint(c, e)
      const state = stateRef.current
      const vpt = getVpt()

      state.cursorX = pt.x
      state.cursorY = pt.y

      // Detect drag start
      if (state.mouseDownPoint && !state.isDragging) {
        const dx = pt.x - state.mouseDownPoint.x
        const dy = pt.y - state.mouseDownPoint.y
        if (Math.sqrt(dx * dx + dy * dy) > 2) {
          state.isDragging = true
        }
      }

      if (state.isDragging && state.mouseDownPoint && state.anchors.length > 0) {
        const anchor = state.anchors[state.anchors.length - 1]
        const dx = pt.x - anchor.x
        const dy = pt.y - anchor.y
        anchor.cpOut = { x: anchor.x + dx, y: anchor.y + dy }
        anchor.cpIn  = { x: anchor.x - dx, y: anchor.y - dy }
      }

      if (svgRef.current) {
        redrawOverlay(svgRef.current, state, vpt, drawStateRef.current.brushColor)
      }
    }

    // ── mouse:up ──
    const handleMouseUp = (opt: FabricPointerEvent) => {
      const state = stateRef.current
      if (state.mouseDownPoint) {
        const e = opt.e
        const pt = getCanvasPoint(c, e)
        const dx = pt.x - state.mouseDownPoint.x
        const dy = pt.y - state.mouseDownPoint.y
        const moved = Math.sqrt(dx * dx + dy * dy)

        // Treat as click (no drag) — clear control points
        if (moved < 3 && state.anchors.length > 0) {
          const anchor = state.anchors[state.anchors.length - 1]
          anchor.cpIn = null
          anchor.cpOut = null
        }
      }

      state.isDragging = false
      state.mouseDownPoint = null
    }

    // ── dblclick → commit as open path ──
    const upperCanvas = (c as unknown as { upperCanvasEl: HTMLCanvasElement }).upperCanvasEl
    const handleDblClick = (e: MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      // Remove the duplicate point added by the second click of the double-click
      if (stateRef.current.anchors.length > 1) {
        stateRef.current.anchors.pop()
      }
      commitPath(false)
    }

    // ── Escape / Enter → commit as open path ──
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!stateRef.current.isDrawing) return
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault()
        e.stopPropagation()
        commitPath(false)
      }
    }

    c.on("mouse:down", handleMouseDown as (e: object) => void)
    c.on("mouse:move", handleMouseMove as (e: object) => void)
    c.on("mouse:up", handleMouseUp as (e: object) => void)
    upperCanvas.addEventListener("dblclick", handleDblClick)
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      c.off("mouse:down", handleMouseDown as (e: object) => void)
      c.off("mouse:move", handleMouseMove as (e: object) => void)
      c.off("mouse:up", handleMouseUp as (e: object) => void)
      upperCanvas.removeEventListener("dblclick", handleDblClick)
      window.removeEventListener("keydown", handleKeyDown)

      c.selection = true

      if (svgRef.current && svgRef.current.parentNode) {
        svgRef.current.parentNode.removeChild(svgRef.current)
        svgRef.current = null
      }

      stateRef.current.isDrawing = false
      stateRef.current.anchors = []
      stateRef.current.isDragging = false
    }
  // Only re-run when the tool activates/deactivates or canvas changes.
  // drawState, onCommit, onFinish are accessed via refs to avoid stale closures
  // without destroying in-progress paths when settings change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas, fabricModule, isActive, containerElement])
}
