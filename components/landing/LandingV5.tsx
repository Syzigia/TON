"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"

import { LandingHeroClient } from "@/components/landing/landing-hero-client"

const BlackHoleThree = dynamic(() => import("./BlackHoleThree"), { ssr: false })
const LandingBelowFoldClient = dynamic(
  () => import("./landing-below-fold-client"),
  { ssr: false }
)

function shouldEnableBlackHoleEnhancement() {
  if (typeof window === "undefined") {
    return false
  }

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches
  const saveData =
    "connection" in navigator &&
    Boolean(
      (
        navigator as Navigator & {
          connection?: { saveData?: boolean }
        }
      ).connection?.saveData
    )
  const hardwareThreads = navigator.hardwareConcurrency ?? 8
  const deviceMemory =
    "deviceMemory" in navigator
      ? ((
          navigator as Navigator & {
            deviceMemory?: number
          }
        ).deviceMemory ?? 8)
      : 8

  return !reducedMotion && !saveData && hardwareThreads > 4 && deviceMemory >= 4
}

export default function LandingV5() {
  const [heroReady, setHeroReady] = useState(false)
  const [showBlackHole, setShowBlackHole] = useState(false)
  const [showBelowFold, setShowBelowFold] = useState(false)

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setHeroReady(true)
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [])

  useEffect(() => {
    let idleId: number | null = null
    let timeoutId: number | null = null
    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: IdleRequestCallback,
        options?: IdleRequestOptions
      ) => number
      cancelIdleCallback?: (handle: number) => void
    }

    const revealEnhancements = () => {
      setShowBelowFold(true)
      if (shouldEnableBlackHoleEnhancement()) {
        setShowBlackHole(true)
      }
    }

    if (typeof idleWindow.requestIdleCallback === "function") {
      idleId = idleWindow.requestIdleCallback(revealEnhancements, {
        timeout: 1200,
      })
    } else {
      timeoutId = window.setTimeout(revealEnhancements, 240)
    }

    return () => {
      if (
        idleId !== null &&
        typeof idleWindow.cancelIdleCallback === "function"
      ) {
        idleWindow.cancelIdleCallback(idleId)
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
      }
    }
  }, [])

  return (
    <div className="v5">
      {showBlackHole ? <BlackHoleThree /> : null}

      <div className="v5-orb v5-orb-1" />
      <div className="v5-orb v5-orb-2" />
      <div className="v5-orb v5-orb-3" />

      <div className="v5-content">
        <LandingHeroClient ready={heroReady} />
        {showBelowFold ? (
          <LandingBelowFoldClient />
        ) : (
          <div className="v5-descent-spacer" />
        )}
      </div>
    </div>
  )
}
