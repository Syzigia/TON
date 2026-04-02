"use client"

import { useRef, useCallback } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { useGSAP } from "@gsap/react"

// Register GSAP plugins once
if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger)
}

export { gsap, ScrollTrigger, useGSAP }

// ---------------------------------------------------------------------------
// useStaggerEntrance – stagger entrance for a list of elements
// ---------------------------------------------------------------------------
export function useStaggerEntrance(options?: {
  y?: number
  opacity?: number
  scale?: number
  stagger?: number
  duration?: number
  ease?: string
  from?: "start" | "end" | "center" | "random"
}) {
  const elementsRef = useRef<(HTMLElement | null)[]>([])

  const setRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      elementsRef.current[index] = el
    },
    []
  )

  const play = useCallback(() => {
    const elements = elementsRef.current.filter(Boolean) as HTMLElement[]
    if (elements.length === 0) return

    const {
      y = 30,
      opacity = 0,
      scale = 0.96,
      stagger = 0.06,
      duration = 0.45,
      ease = "back.out(1.5)",
    } = options ?? {}

    gsap.set(elements, { y, opacity, scale })

    gsap.to(elements, {
      y: 0,
      opacity: 1,
      scale: 1,
      stagger: {
        amount: stagger * elements.length,
        from: options?.from ?? "start",
      },
      duration,
      ease,
      overwrite: true,
    })
  }, [options])

  const reset = useCallback(() => {
    elementsRef.current = []
  }, [])

  return { setRef, play, reset, elementsRef }
}

// ---------------------------------------------------------------------------
// animateOut – animate element(s) out then call onComplete
// ---------------------------------------------------------------------------
export function animateOut(
  el: HTMLElement | HTMLElement[],
  options?: {
    y?: number
    x?: number
    opacity?: number
    scale?: number
    duration?: number
    ease?: string
    onComplete?: () => void
  }
) {
  const {
    y = -20,
    x = 0,
    opacity = 0,
    scale = 0.9,
    duration = 0.3,
    ease = "power2.in",
    onComplete,
  } = options ?? {}

  return gsap.to(el, { y, x, opacity, scale, duration, ease, onComplete })
}

// ---------------------------------------------------------------------------
// animateIn – animate element(s) in from hidden state
// ---------------------------------------------------------------------------
export function animateIn(
  el: HTMLElement | HTMLElement[],
  options?: {
    y?: number
    x?: number
    opacity?: number
    scale?: number
    duration?: number
    ease?: string
    delay?: number
  }
) {
  const {
    y = 20,
    x = 0,
    opacity = 0,
    scale = 0.96,
    duration = 0.4,
    ease = "back.out(1.5)",
    delay = 0,
  } = options ?? {}

  gsap.set(el, { y, x, opacity, scale })
  return gsap.to(el, {
    y: 0,
    x: 0,
    opacity: 1,
    scale: 1,
    duration,
    ease,
    delay,
  })
}

// ---------------------------------------------------------------------------
// pulseGlow – pulsing teal glow for "just added" items (3 pulses, ~2.5s)
// ---------------------------------------------------------------------------
export function pulseGlow(
  el: HTMLElement,
  options?: { color?: string; onComplete?: () => void }
) {
  const { color = "rgba(1, 170, 153, 0.38)", onComplete } = options ?? {}

  const tl = gsap.timeline({ onComplete })

  tl.fromTo(
    el,
    { boxShadow: `0 0 0px ${color}` },
    { boxShadow: `0 0 30px ${color}`, duration: 0.4, ease: "power2.out" }
  )
    .to(el, {
      boxShadow: `0 0 12px ${color}`,
      duration: 0.3,
      ease: "power2.in",
    })
    .to(el, {
      boxShadow: `0 0 25px ${color}`,
      duration: 0.35,
      ease: "power2.out",
    })
    .to(el, { boxShadow: `0 0 8px ${color}`, duration: 0.3, ease: "power2.in" })
    .to(el, {
      boxShadow: `0 0 18px ${color}`,
      duration: 0.3,
      ease: "power2.out",
    })
    .to(el, {
      boxShadow: `0 0 0px transparent`,
      duration: 0.5,
      ease: "power2.inOut",
    })

  return tl
}

// ---------------------------------------------------------------------------
// overlayOpen / overlayClose – GSAP animations for centered floating panels
// ---------------------------------------------------------------------------
export function overlayOpen(
  backdrop: HTMLElement,
  panel: HTMLElement,
  options?: { duration?: number }
) {
  const { duration = 0.35 } = options ?? {}

  // Make interactive immediately
  backdrop.style.pointerEvents = "auto"
  panel.style.pointerEvents = "auto"

  const tl = gsap.timeline()

  tl.fromTo(
    backdrop,
    { opacity: 0, visibility: "hidden" },
    {
      opacity: 1,
      visibility: "visible",
      duration: duration * 0.6,
      ease: "power2.out",
    },
    0
  )

  tl.fromTo(
    panel,
    { opacity: 0, scale: 0.92, y: 24, visibility: "hidden" },
    {
      opacity: 1,
      scale: 1,
      y: 0,
      visibility: "visible",
      duration,
      ease: "power3.out",
    },
    0
  )

  return tl
}

export function overlayClose(
  backdrop: HTMLElement,
  panel: HTMLElement,
  options?: { duration?: number; onComplete?: () => void }
) {
  const { duration = 0.25, onComplete } = options ?? {}

  const tl = gsap.timeline({
    onComplete: () => {
      backdrop.style.pointerEvents = "none"
      panel.style.pointerEvents = "none"
      // Hide from accessibility tree when closed
      backdrop.style.visibility = "hidden"
      panel.style.visibility = "hidden"
      onComplete?.()
    },
  })

  tl.to(
    panel,
    { opacity: 0, scale: 0.95, y: 12, duration, ease: "power2.in" },
    0
  )
  tl.to(
    backdrop,
    { opacity: 0, duration: duration * 0.8, ease: "power2.in" },
    duration * 0.15
  )

  return tl
}

// ---------------------------------------------------------------------------
// hoverLift helpers – GSAP-powered hover lift (use directly on event handlers)
// ---------------------------------------------------------------------------
export function hoverLiftEnter(
  el: HTMLElement,
  options?: {
    y?: number
    scale?: number
    duration?: number
    shadow?: string
  }
) {
  const {
    y = -4,
    scale = 1.02,
    duration = 0.25,
    shadow = "0 22px 44px rgba(0,0,0,0.45)",
  } = options ?? {}

  gsap.to(el, {
    y,
    scale,
    boxShadow: shadow,
    duration,
    ease: "power2.out",
    overwrite: true,
  })
}

export function hoverLiftLeave(
  el: HTMLElement,
  options?: {
    duration?: number
    shadow?: string
  }
) {
  const { duration = 0.25, shadow = "0 18px 36px rgba(0,0,0,0.34)" } =
    options ?? {}

  gsap.to(el, {
    y: 0,
    scale: 1,
    boxShadow: shadow,
    duration,
    ease: "power2.inOut",
    overwrite: true,
  })
}

// ---------------------------------------------------------------------------
// setupColumnParallax – subtle vertical parallax for multi-column layouts
// ---------------------------------------------------------------------------
export function setupColumnParallax(
  scroller: HTMLElement,
  columns: (HTMLElement | null)[],
  options?: { intensity?: number; maxOffset?: number }
) {
  const { intensity = 0.012, maxOffset = 24 } = options ?? {}
  const valid = columns.filter((c): c is HTMLElement => c != null)
  if (valid.length < 2) return () => {}

  const center = Math.floor(valid.length / 2)
  const setters = valid.map((col) => gsap.quickSetter(col, "y", "px"))

  const onScroll = () => {
    const scrollY = scroller.scrollTop
    for (let i = 0; i < valid.length; i++) {
      if (i === center) {
        setters[i](0)
        continue
      }
      const dir = i < center ? 1 : -1
      const raw = scrollY * intensity * dir
      setters[i](Math.max(-maxOffset, Math.min(maxOffset, raw)))
    }
  }

  scroller.addEventListener("scroll", onScroll, { passive: true })
  return () => scroller.removeEventListener("scroll", onScroll)
}
