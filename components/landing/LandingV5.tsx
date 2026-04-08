"use client"

import { useCallback, useEffect, useState } from "react"
import dynamic from "next/dynamic"

import { gsap } from "@/hooks/use-gsap-dashboard"
import { LandingHeroClient } from "@/components/landing/landing-hero-client"

const BlackHoleThree = dynamic(() => import("./BlackHoleThree"), { ssr: false })
const LandingBelowFoldClient = dynamic(
  () => import("./landing-below-fold-client"),
  { ssr: false }
)

function LoadingScreen({
  ready,
  onComplete,
}: {
  ready: boolean
  onComplete: () => void
}) {
  const [mounted, setMounted] = useState(true)

  useEffect(() => {
    if (!ready || !mounted) return

    const timeout = window.setTimeout(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          setMounted(false)
          onComplete()
        },
      })

      tl.to(".v5-loader-progress-fill", {
        width: "100%",
        duration: 0.4,
        ease: "power2.out",
      })
        .to(
          ".v5-loader-ring",
          {
            scale: 1.3,
            opacity: 0,
            duration: 0.5,
            ease: "power2.in",
          },
          "-=0.1"
        )
        .to(
          ".v5-loader-text",
          {
            opacity: 0,
            y: -20,
            duration: 0.3,
            ease: "power2.in",
          },
          "-=0.4"
        )
        .to(".v5-loader", {
          opacity: 0,
          duration: 0.6,
          ease: "power2.inOut",
        })
    }, 300)

    return () => window.clearTimeout(timeout)
  }, [mounted, onComplete, ready])

  useEffect(() => {
    if (ready || !mounted) return

    gsap.to(".v5-loader-progress-fill", {
      width: "90%",
      duration: 4,
      ease: "power1.out",
    })
  }, [mounted, ready])

  if (!mounted) return null

  return (
    <div className="v5-loader">
      <div className="v5-loader-inner">
        <div className="v5-loader-ring">
          <svg viewBox="0 0 100 100" fill="none">
            <circle
              cx="50"
              cy="50"
              r="42"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
            <circle
              cx="50"
              cy="50"
              r="42"
              stroke="url(#loaderGradient)"
              strokeWidth="1.5"
              strokeDasharray="264"
              strokeDashoffset="200"
              strokeLinecap="round"
              className="v5-loader-arc"
            />
            <defs>
              <linearGradient
                id="loaderGradient"
                x1="0"
                y1="0"
                x2="100"
                y2="100"
              >
                <stop offset="0%" stopColor="#00e5a0" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="v5-loader-text">
          <span className="v5-loader-title">TON</span>
          <span className="v5-loader-subtitle">Initializing singularity</span>
        </div>

        <div className="v5-loader-progress">
          <div className="v5-loader-progress-fill" />
        </div>
      </div>
    </div>
  )
}

export default function LandingV5() {
  const [sceneReady, setSceneReady] = useState(false)
  const [loaderDone, setLoaderDone] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)
  const [showBelowFold, setShowBelowFold] = useState(false)

  useEffect(() => {
    if (typeof document === "undefined") return
    document.fonts.ready.then(() => setFontsReady(true))
  }, [])

  useEffect(() => {
    if (!loaderDone) return

    let idleId: number | null = null
    let timeoutId: number | null = null

    const show = () => setShowBelowFold(true)

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(show, { timeout: 800 })
    } else {
      timeoutId = window.setTimeout(show, 180)
    }

    return () => {
      if (idleId !== null) {
        window.cancelIdleCallback(idleId)
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
      }
    }
  }, [loaderDone])

  const handleSceneReady = useCallback(() => {
    setSceneReady(true)
  }, [])

  const handleLoaderExit = useCallback(() => {
    setLoaderDone(true)
  }, [])

  const allReady = sceneReady && fontsReady

  return (
    <div className="v5">
      {!loaderDone && (
        <LoadingScreen ready={allReady} onComplete={handleLoaderExit} />
      )}

      <BlackHoleThree onReady={handleSceneReady} />

      <div className="v5-orb v5-orb-1" />
      <div className="v5-orb v5-orb-2" />
      <div className="v5-orb v5-orb-3" />

      <div className="v5-content">
        <LandingHeroClient ready={loaderDone} />
        {showBelowFold ? <LandingBelowFoldClient /> : <div className="v5-descent-spacer" />}
      </div>
    </div>
  )
}
