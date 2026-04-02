"use client"

import { useEffect, useId, useRef, memo } from "react"
import gsap from "gsap"

// ── Types ──────────────────────────────────────────────────────────────────

export type AgentStatus = "submitted" | "streaming" | "ready" | "error"

export type AgentStatusIndicatorProps = {
  status: AgentStatus
  size?: number // px, default 28
  className?: string
}

// ── Constants ──────────────────────────────────────────────────────────────

const PARTICLE_COUNT = 5

// ── Component ──────────────────────────────────────────────────────────────

export const AgentStatusIndicator = memo(function AgentStatusIndicator({
  status,
  size = 28,
  className,
}: AgentStatusIndicatorProps) {
  const uid = useId().replace(/:/g, "")
  const svgRef = useRef<SVGSVGElement>(null)
  const prevStatusRef = useRef<AgentStatus>("ready")
  const loopTlRef = useRef<gsap.core.Timeline | null>(null)
  const transitionTlRef = useRef<gsap.core.Timeline | null>(null)

  // Refs for animatable elements
  const coreRef = useRef<SVGCircleElement>(null)
  const glowRef = useRef<SVGCircleElement>(null)
  const ring1Ref = useRef<SVGEllipseElement>(null)
  const ring2Ref = useRef<SVGEllipseElement>(null)
  const ring3Ref = useRef<SVGEllipseElement>(null)
  const particleRefs = useRef<(SVGCircleElement | null)[]>([])

  const setParticleRef = (i: number) => (el: SVGCircleElement | null) => {
    particleRefs.current[i] = el
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    const core = coreRef.current
    const glow = glowRef.current
    const ring1 = ring1Ref.current
    const ring2 = ring2Ref.current
    const ring3 = ring3Ref.current
    const particles = particleRefs.current.filter(Boolean) as SVGCircleElement[]

    if (!core || !glow || !ring1 || !ring2 || !ring3) return

    const prev = prevStatusRef.current
    prevStatusRef.current = status

    // Kill running animations
    loopTlRef.current?.kill()
    transitionTlRef.current?.kill()
    loopTlRef.current = null
    transitionTlRef.current = null

    // ── ready / error → fade out everything ───────────────────────────
    if (status === "ready" || status === "error") {
      const fadeOut = gsap.timeline()
      fadeOut.to(svg, {
        opacity: 0,
        scale: 0.3,
        duration: 0.45,
        ease: "power2.in",
        onComplete: () => {
          gsap.set(svg, { opacity: 0, scale: 0.3 })
        },
      })
      transitionTlRef.current = fadeOut
      return
    }

    // ── submitted → black hole ────────────────────────────────────────
    if (status === "submitted") {
      // Set initial black hole appearance
      const enterTl = gsap.timeline()
      transitionTlRef.current = enterTl

      // Reset any leftover inline transforms/opacities from the white-hole phase
      // so the submitted state always has a clean black-hole baseline.
      gsap.set(svg, { opacity: 1, scale: 1 })
      gsap.set([core, glow, ring1, ring2, ring3, ...particles], {
        clearProps: "x,y,rotation,scale,transformOrigin",
      })

      // If coming from ready/error, fade in
      if (prev === "ready" || prev === "error") {
        gsap.set(svg, { opacity: 0, scale: 0.3 })
        enterTl.to(svg, {
          opacity: 1,
          scale: 1,
          duration: 0.35,
          ease: "back.out(1.6)",
        })
      }

      // Set black hole colors
      enterTl.to(
        core,
        {
          attr: {
            "stop-color-inner": "#0a0e10",
            "stop-color-outer": "#01aa99",
          },
          duration: 0,
        },
        0
      )

      // Set ring styles for black hole (dark teal, inward spin)
      gsap.set([ring1, ring2, ring3], {
        attr: { stroke: "#01aa99" },
        opacity: 0.35,
        scale: 1,
      })
      gsap.set(ring1, { opacity: 0.4 })
      gsap.set(ring2, { opacity: 0.25 })
      gsap.set(ring3, { opacity: 0.15 })

      // Core dark
      gsap.set(core, {
        attr: { fill: `url(#${uid}-bhg)` },
        opacity: 1,
        scale: 1,
      })
      gsap.set(glow, {
        attr: { fill: `url(#${uid}-bhl)` },
        opacity: 0.6,
        scale: 1,
      })

      // Particles positioned around the orbit
      particles.forEach((p, i) => {
        const angle = (i / particles.length) * Math.PI * 2
        const r = 18
        gsap.set(p, {
          attr: {
            cx: 25 + Math.cos(angle) * r,
            cy: 25 + Math.sin(angle) * r,
            fill: "#01aa99",
          },
          opacity: 0.7,
          scale: 1,
        })
      })

      // Start black hole loop
      const loop = gsap.timeline({ repeat: -1 })

      // Rings rotate clockwise at different speeds (inward pull feel)
      loop.to(
        ring1,
        {
          rotation: 360,
          duration: 3,
          ease: "none",
          transformOrigin: "50% 50%",
        },
        0
      )
      loop.to(
        ring2,
        {
          rotation: -360,
          duration: 4.5,
          ease: "none",
          transformOrigin: "50% 50%",
        },
        0
      )
      loop.to(
        ring3,
        {
          rotation: 360,
          duration: 6,
          ease: "none",
          transformOrigin: "50% 50%",
        },
        0
      )

      // Core pulses (dark throb)
      loop.to(
        core,
        {
          scale: 1.08,
          transformOrigin: "50% 50%",
          duration: 0.8,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        },
        0
      )

      // Glow pulses
      loop.to(
        glow,
        {
          opacity: 0.8,
          scale: 1.15,
          transformOrigin: "50% 50%",
          duration: 1.2,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        },
        0
      )

      // Particles spiral inward then reset
      particles.forEach((p, i) => {
        const delay = (i / particles.length) * 2
        const startAngle = (i / particles.length) * Math.PI * 2

        loop.to(
          p,
          {
            duration: 2,
            ease: "power1.in",
            repeat: -1,
            delay,
            onUpdate: function () {
              const progress = this.progress()
              const angle = startAngle + progress * Math.PI * 3
              const radius = 18 * (1 - progress * 0.85)
              const x = 25 + Math.cos(angle) * radius
              const y = 25 + Math.sin(angle) * radius
              gsap.set(p, {
                attr: { cx: x, cy: y },
                opacity: 0.7 * (1 - progress * 0.5),
                scale: 1 - progress * 0.6,
                transformOrigin: "50% 50%",
              })
            },
          },
          0
        )
      })

      loopTlRef.current = loop
      return
    }

    // ── streaming → transition to white hole ──────────────────────────
    if (status === "streaming") {
      const transition = gsap.timeline()

      // Ensure visible
      gsap.set(svg, { opacity: 1, scale: 1 })

      // Phase 1: Black hole contracts to singularity
      if (prev === "submitted") {
        transition.to([ring1, ring2, ring3], {
          scale: 0.2,
          opacity: 0,
          transformOrigin: "50% 50%",
          duration: 0.25,
          ease: "power2.in",
          stagger: 0.03,
        })
        transition.to(
          core,
          {
            scale: 0.1,
            opacity: 0,
            transformOrigin: "50% 50%",
            duration: 0.2,
            ease: "power2.in",
          },
          "-=0.15"
        )
        transition.to(
          particles,
          {
            opacity: 0,
            scale: 0,
            transformOrigin: "50% 50%",
            duration: 0.15,
            stagger: 0.02,
          },
          "-=0.2"
        )

        // Brief singularity pause
        transition.to({}, { duration: 0.08 })
      }

      // Phase 2: White hole blooms
      // Set white hole colors
      transition.call(() => {
        gsap.set(core, { attr: { fill: `url(#${uid}-whg)` } })
        gsap.set(glow, { attr: { fill: `url(#${uid}-whl)` } })
        gsap.set([ring1, ring2, ring3], { scale: 0.2, opacity: 0 })
        gsap.set(ring1, { attr: { stroke: "#b8f5ef" } })
        gsap.set(ring2, { attr: { stroke: "#7eeadd" } })
        gsap.set(ring3, { attr: { stroke: "#4dddd0" } })
      })

      // Core blooms
      transition.to(core, {
        scale: 1,
        opacity: 1,
        transformOrigin: "50% 50%",
        duration: 0.25,
        ease: "back.out(1.8)",
      })
      transition.to(
        glow,
        {
          opacity: 0.7,
          scale: 1,
          transformOrigin: "50% 50%",
          duration: 0.2,
          ease: "power2.out",
        },
        "-=0.15"
      )

      // Rings expand outward
      transition.to(
        [ring1, ring2, ring3],
        {
          scale: 1,
          opacity: 0.4,
          transformOrigin: "50% 50%",
          duration: 0.3,
          ease: "power2.out",
          stagger: 0.05,
        },
        "-=0.2"
      )

      // Particles reposition and fade in
      transition.call(() => {
        particles.forEach((p, i) => {
          const angle = (i / particles.length) * Math.PI * 2
          gsap.set(p, {
            attr: {
              cx: 25 + Math.cos(angle) * 4,
              cy: 25 + Math.sin(angle) * 4,
              fill: "#b8f5ef",
            },
            opacity: 0,
            scale: 0.4,
          })
        })
      })
      transition.to(particles, {
        opacity: 0.8,
        scale: 1,
        transformOrigin: "50% 50%",
        duration: 0.2,
        stagger: 0.03,
      })

      // Phase 3: White hole loop (outward radiation)
      transition.call(() => {
        const loop = gsap.timeline({ repeat: -1 })

        // Rings rotate counter-clockwise (expulsion feel)
        loop.to(
          ring1,
          {
            rotation: -360,
            duration: 3.5,
            ease: "none",
            transformOrigin: "50% 50%",
          },
          0
        )
        loop.to(
          ring2,
          {
            rotation: 360,
            duration: 5,
            ease: "none",
            transformOrigin: "50% 50%",
          },
          0
        )
        loop.to(
          ring3,
          {
            rotation: -360,
            duration: 7,
            ease: "none",
            transformOrigin: "50% 50%",
          },
          0
        )

        // Core pulses (bright throb)
        loop.to(
          core,
          {
            scale: 1.1,
            transformOrigin: "50% 50%",
            duration: 0.7,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
          },
          0
        )

        // Glow pulses brighter
        loop.to(
          glow,
          {
            opacity: 0.9,
            scale: 1.2,
            transformOrigin: "50% 50%",
            duration: 1,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
          },
          0
        )

        // Particles radiate outward then reset
        particles.forEach((p, i) => {
          const delay = (i / particles.length) * 1.8
          const startAngle = (i / particles.length) * Math.PI * 2

          loop.to(
            p,
            {
              duration: 1.8,
              ease: "power1.out",
              repeat: -1,
              delay,
              onUpdate: function () {
                const progress = this.progress()
                const angle = startAngle - progress * Math.PI * 2.5
                const radius = 4 + progress * 16
                const x = 25 + Math.cos(angle) * radius
                const y = 25 + Math.sin(angle) * radius
                gsap.set(p, {
                  attr: { cx: x, cy: y },
                  opacity: 0.8 * (1 - progress * 0.7),
                  scale: 1 - progress * 0.4,
                  transformOrigin: "50% 50%",
                })
              },
            },
            0
          )
        })

        loopTlRef.current = loop
      })

      transitionTlRef.current = transition
      return
    }
  }, [status, uid])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      loopTlRef.current?.kill()
      transitionTlRef.current?.kill()
    }
  }, [])

  const isActive = status === "submitted" || status === "streaming"

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 50 50"
      className={className}
      style={{
        opacity: isActive ? 1 : 0,
        willChange: "transform, opacity",
      }}
    >
      <defs>
        {/* Black hole gradients */}
        <radialGradient id={`${uid}-bhg`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#050808" />
          <stop offset="60%" stopColor="#0a1612" />
          <stop offset="100%" stopColor="#0d2422" />
        </radialGradient>
        <radialGradient id={`${uid}-bhl`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="transparent" />
          <stop offset="50%" stopColor="transparent" />
          <stop offset="80%" stopColor="#01aa99" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#01aa99" stopOpacity="0" />
        </radialGradient>

        {/* White hole gradients */}
        <radialGradient id={`${uid}-whg`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f0fffe" />
          <stop offset="50%" stopColor="#b8f5ef" />
          <stop offset="100%" stopColor="#4dddd0" />
        </radialGradient>
        <radialGradient id={`${uid}-whl`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="transparent" />
          <stop offset="40%" stopColor="transparent" />
          <stop offset="75%" stopColor="#7eeadd" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#b8f5ef" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer glow */}
      <circle
        ref={glowRef}
        cx="25"
        cy="25"
        r="23"
        fill={`url(#${uid}-bhl)`}
        opacity="0"
      />

      {/* Accretion / Ejection rings */}
      <ellipse
        ref={ring1Ref}
        cx="25"
        cy="25"
        rx="18"
        ry="8"
        fill="none"
        stroke="#01aa99"
        strokeWidth="0.8"
        strokeDasharray="4 3"
        opacity="0"
      />
      <ellipse
        ref={ring2Ref}
        cx="25"
        cy="25"
        rx="14"
        ry="12"
        fill="none"
        stroke="#01aa99"
        strokeWidth="0.6"
        strokeDasharray="3 4"
        opacity="0"
        transform="rotate(60 25 25)"
      />
      <ellipse
        ref={ring3Ref}
        cx="25"
        cy="25"
        rx="20"
        ry="6"
        fill="none"
        stroke="#01aa99"
        strokeWidth="0.5"
        strokeDasharray="2 5"
        opacity="0"
        transform="rotate(-30 25 25)"
      />

      {/* Core */}
      <circle
        ref={coreRef}
        cx="25"
        cy="25"
        r="7"
        fill={`url(#${uid}-bhg)`}
        opacity="0"
      />

      {/* Orbiting particles */}
      {Array.from({ length: PARTICLE_COUNT }).map((_, i) => (
        <circle
          key={i}
          ref={setParticleRef(i)}
          cx="25"
          cy="25"
          r="1.4"
          fill="#01aa99"
          opacity="0"
        />
      ))}
    </svg>
  )
})
