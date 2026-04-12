"use client"

import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { useGSAP } from "@gsap/react"

// Register GSAP plugins once
if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger)
}

export { gsap, ScrollTrigger, useGSAP }

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

// ---------------------------------------------------------------------------
// pulseGlow – pulsing teal glow for "just added" items (3 pulses, ~2.5s)
// ---------------------------------------------------------------------------
export function pulseGlow(
  el: HTMLElement,
  options?: { color?: string; onComplete?: () => void }
) {
  const { color = "rgba(1, 170, 153, 0.38)", onComplete } = options ?? {}

  if (prefersReducedMotion()) {
    onComplete?.()
    return null
  }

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

  if (prefersReducedMotion()) {
    return
  }

  gsap.to(el, {
    y,
    scale,
    boxShadow: shadow,
    duration,
    ease: "power2.out",
    // Avoid cancelling entrance tweens that may still be animating opacity/x.
    overwrite: "auto",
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

  if (prefersReducedMotion()) {
    return
  }

  gsap.to(el, {
    y: 0,
    scale: 1,
    boxShadow: shadow,
    duration,
    ease: "power2.inOut",
    // Avoid cancelling entrance tweens that may still be animating opacity/x.
    overwrite: "auto",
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
  if (prefersReducedMotion()) {
    return () => {}
  }

  const { intensity = 0.012, maxOffset = 24 } = options ?? {}
  const valid = columns.filter((c): c is HTMLElement => c != null)
  if (valid.length < 2) return () => {}

  const center = Math.floor(valid.length / 2)
  const setters = valid.map((col) => gsap.quickSetter(col, "y", "px"))
  let frameId: number | null = null
  let latestScrollTop = scroller.scrollTop

  const update = () => {
    frameId = null
    const scrollY = latestScrollTop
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

  const onScroll = () => {
    latestScrollTop = scroller.scrollTop
    if (frameId !== null) return
    frameId = window.requestAnimationFrame(update)
  }

  onScroll()
  scroller.addEventListener("scroll", onScroll, { passive: true })
  return () => {
    scroller.removeEventListener("scroll", onScroll)
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId)
    }
  }
}
