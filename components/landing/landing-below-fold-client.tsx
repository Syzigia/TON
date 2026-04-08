"use client"

import { useRef } from "react"
import dynamic from "next/dynamic"
import { SignUpButton } from "@clerk/nextjs"
import { ScrollTrigger } from "gsap/ScrollTrigger"

import { Button } from "@/components/ui/button"
import { gsap, useGSAP } from "@/hooks/use-gsap-dashboard"

const DomainAgentsSection = dynamic(() => import("./DomainAgentsSection"), {
  ssr: false,
})

gsap.registerPlugin(ScrollTrigger)

function CosmicDivider() {
  return (
    <div className="v5-divider">
      <div className="v5-divider-dot" />
    </div>
  )
}

function ProblemSection() {
  const ref = useRef<HTMLDivElement>(null)
  const counterRefs = useRef<(HTMLSpanElement | null)[]>([])

  const stats = [
    { value: 20, unit: "h/week", desc: "Repetitive tasks" },
    { value: 12, unit: "h/week", desc: "Administrative work" },
    { value: 8, unit: "h/week", desc: "Organization" },
  ]

  useGSAP(
    () => {
      gsap.fromTo(
        ".v5-problem-word",
        { y: 40, opacity: 0, rotateX: -30 },
        {
          y: 0,
          opacity: 1,
          rotateX: 0,
          duration: 0.8,
          stagger: 0.08,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ref.current,
            start: "top 70%",
            toggleActions: "play none none none",
          },
        }
      )

      const counters = counterRefs.current.filter(Boolean)
      counters.forEach((el, index) => {
        const obj = { val: 0 }

        gsap.to(obj, {
          val: stats[index].value,
          duration: 2.2,
          ease: "power2.out",
          scrollTrigger: {
            trigger: el,
            start: "top 85%",
            toggleActions: "play none none none",
          },
          onUpdate: () => {
            if (el) {
              el.textContent = Math.round(obj.val).toString()
            }
          },
        })

        gsap.to(`.v5-stat-glow-${index}`, {
          opacity: 1,
          duration: 0.8,
          delay: 1.8,
          scrollTrigger: {
            trigger: el,
            start: "top 85%",
            toggleActions: "play none none none",
          },
        })
      })

      gsap.fromTo(
        ".v5-stat",
        { y: 60, opacity: 0, scale: 0.92 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.9,
          stagger: 0.12,
          ease: "back.out(1.4)",
          scrollTrigger: {
            trigger: ".v5-stats",
            start: "top 85%",
            toggleActions: "play none none none",
          },
        }
      )

      gsap.fromTo(
        ".v5-problem-closing",
        { y: 25, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: "power2.out",
          scrollTrigger: {
            trigger: ".v5-problem-closing",
            start: "top 88%",
            toggleActions: "play none none none",
          },
        }
      )
    },
    { scope: ref }
  )

  const problemWords =
    "Every week, you lose time on what doesn't matter.".split(" ")

  return (
    <section className="v5-problem" ref={ref}>
      <h2>
        {problemWords.map((word, index) => (
          <span
            key={`${word}-${index}`}
            className="v5-problem-word"
            style={{ display: "inline-block", marginRight: "0.3em" }}
          >
            {word}
          </span>
        ))}
      </h2>

      <div className="v5-stats">
        {stats.map((stat, index) => (
          <div key={stat.desc} className="v5-stat v5-glass-panel">
            <div className="v5-stat-number">
              <span
                ref={(element) => {
                  counterRefs.current[index] = element
                }}
              >
                0
              </span>
              <span className="v5-stat-unit">{stat.unit}</span>
            </div>
            <div className="v5-stat-desc">{stat.desc}</div>
            <span className={`v5-stat-glow v5-stat-glow-${index}`} />
          </div>
        ))}
      </div>

      <p className="v5-problem-closing">
        40 hours you could spend creating. <strong>TON gives them back.</strong>
      </p>
    </section>
  )
}

function PhotoVisual() {
  const containerRef = useRef<HTMLDivElement>(null)
  const thumbRefs = useRef<(HTMLDivElement | null)[]>([])

  const cols = 4
  const rows = 3
  const size = 48
  const gap = 6

  const colors = [
    "#0a2a1e",
    "#0f3325",
    "#143d2d",
    "#0d2920",
    "#112e24",
    "#163f2f",
    "#0b2b1f",
    "#103426",
    "#153e2e",
    "#0e2a21",
    "#122f25",
    "#173f30",
  ]

  useGSAP(
    () => {
      const thumbs = thumbRefs.current.filter(Boolean) as HTMLDivElement[]
      if (!thumbs.length) return

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

      gsap.fromTo(
        thumbs,
        {
          x: () => (Math.random() - 0.5) * 300,
          y: () => (Math.random() - 0.5) * 200,
          rotation: () => (Math.random() - 0.5) * 60,
          opacity: 0,
          scale: 0,
        },
        {
          x: (index: number) =>
            (index % cols) * (size + gap) - ((cols - 1) * (size + gap)) / 2,
          y: (index: number) =>
            Math.floor(index / cols) * (size + gap) -
            ((rows - 1) * (size + gap)) / 2,
          rotation: 0,
          opacity: 1,
          scale: 1,
          duration: 1.5,
          stagger: { each: 0.04, from: "center" },
          ease: "back.out(1.5)",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 75%",
            toggleActions: "play none none none",
          },
        }
      )

      const floatTweens = thumbs.map((thumb, index) =>
        gsap.to(thumb, {
          y: `+=${Math.sin(index) * 6}`,
          duration: 2.5 + Math.random(),
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: index * 0.08,
          paused: true,
        })
      )

      if (reducedMotion) return

      ScrollTrigger.create({
        trigger: containerRef.current,
        start: "top bottom",
        end: "bottom top",
        onEnter: () => floatTweens.forEach((tween) => tween.play()),
        onEnterBack: () => floatTweens.forEach((tween) => tween.play()),
        onLeave: () => floatTweens.forEach((tween) => tween.pause()),
        onLeaveBack: () => floatTweens.forEach((tween) => tween.pause()),
      })
    },
    { scope: containerRef }
  )

  return (
    <div className="v5-agent-visual">
      <div ref={containerRef} className="v5-photo-visual">
        {colors.map((color, index) => (
          <div
            key={`${color}-${index}`}
            ref={(element) => {
              thumbRefs.current[index] = element
            }}
            className="v5-photo-thumb"
            style={{ background: color }}
          />
        ))}
      </div>
    </div>
  )
}

function FinanceVisual() {
  const containerRef = useRef<HTMLDivElement>(null)
  const barRefs = useRef<(HTMLDivElement | null)[]>([])

  const bars = [
    { label: "Ene", width: 65, color: "#00e5a0" },
    { label: "Feb", width: 42, color: "#00e5a0" },
    { label: "Mar", width: 80, color: "#00e5a0" },
    { label: "Abr", width: 53, color: "#00e5a0" },
    { label: "May", width: 92, color: "#ff6b35" },
    { label: "Jun", width: 71, color: "#00e5a0" },
  ]

  useGSAP(
    () => {
      const barElements = barRefs.current.filter(Boolean) as HTMLDivElement[]
      if (!barElements.length) return

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

      gsap.fromTo(
        barElements,
        { width: 0, opacity: 0 },
        {
          width: (index: number) => `${bars[index].width}%`,
          opacity: 1,
          duration: 1.8,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 75%",
            toggleActions: "play none none none",
          },
        }
      )

      const maxBar = barElements[4]
      if (!maxBar) return

      const pulseTween = gsap.to(maxBar, {
        boxShadow: "0 0 20px rgba(255, 107, 53, 0.4)",
        duration: 1.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        delay: 2,
        paused: true,
      })

      if (reducedMotion) return

      ScrollTrigger.create({
        trigger: containerRef.current,
        start: "top bottom",
        end: "bottom top",
        onEnter: () => pulseTween.play(),
        onEnterBack: () => pulseTween.play(),
        onLeave: () => pulseTween.pause(),
        onLeaveBack: () => pulseTween.pause(),
      })
    },
    { scope: containerRef }
  )

  return (
    <div className="v5-agent-visual">
      <div ref={containerRef} className="v5-finance-visual">
        {bars.map((bar, index) => (
          <div key={bar.label} className="v5-finance-row">
            <span className="v5-finance-label">{bar.label}</span>
            <div className="v5-finance-track">
              <div
                ref={(element) => {
                  barRefs.current[index] = element
                }}
                className="v5-finance-bar"
                style={{
                  background: `linear-gradient(90deg, ${bar.color}30, ${bar.color})`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function GrowthVisual() {
  const svgRef = useRef<SVGSVGElement>(null)
  const nodeRefs = useRef<(SVGCircleElement | null)[]>([])
  const lineRefs = useRef<(SVGLineElement | null)[]>([])

  const nodes = [
    { x: 50, y: 55 },
    { x: 120, y: 25 },
    { x: 195, y: 65 },
    { x: 265, y: 20 },
    { x: 155, y: 105 },
    { x: 85, y: 95 },
    { x: 235, y: 100 },
  ]

  const connections: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 5],
    [2, 4],
    [5, 4],
    [4, 6],
    [3, 6],
  ]

  useGSAP(
    () => {
      const nodeElements = nodeRefs.current.filter(Boolean)
      const lineElements = lineRefs.current.filter(Boolean)
      if (!nodeElements.length) return

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: svgRef.current,
          start: "top 75%",
          toggleActions: "play none none none",
        },
      })

      tl.to(nodeElements, {
        opacity: 1,
        attr: { r: 5 },
        duration: 0.6,
        stagger: 0.06,
        ease: "back.out(2)",
      }).to(
        lineElements,
        {
          opacity: 1,
          strokeDashoffset: 0,
          duration: 0.8,
          stagger: 0.04,
          ease: "power2.out",
        },
        "-=0.3"
      )

      const nodeTweens = nodeElements.map((node, index) =>
        gsap.to(node, {
          attr: { r: 7 },
          duration: 1.5,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: index * 0.2,
          paused: true,
        })
      )

      if (reducedMotion) return

      ScrollTrigger.create({
        trigger: svgRef.current,
        start: "top bottom",
        end: "bottom top",
        onEnter: () => nodeTweens.forEach((tween) => tween.play()),
        onEnterBack: () => nodeTweens.forEach((tween) => tween.play()),
        onLeave: () => nodeTweens.forEach((tween) => tween.pause()),
        onLeaveBack: () => nodeTweens.forEach((tween) => tween.pause()),
      })
    },
    { scope: svgRef }
  )

  return (
    <div className="v5-agent-visual">
      <div className="v5-growth-visual">
        <svg ref={svgRef} viewBox="0 0 320 130" fill="none">
          {connections.map(([from, to], index) => (
            <line
              key={`line-${index}`}
              ref={(element) => {
                lineRefs.current[index] = element
              }}
              x1={nodes[from].x}
              y1={nodes[from].y}
              x2={nodes[to].x}
              y2={nodes[to].y}
              stroke="rgba(0,229,160,0.4)"
              strokeWidth="1.5"
              strokeDasharray="100"
              strokeDashoffset="100"
              style={{ opacity: 0 }}
            />
          ))}
          {nodes.map((node, index) => (
            <circle
              key={`node-${index}`}
              ref={(element) => {
                nodeRefs.current[index] = element
              }}
              cx={node.x}
              cy={node.y}
              r={0}
              fill="#00e5a0"
              style={{ opacity: 0 }}
            />
          ))}
        </svg>
      </div>
    </div>
  )
}

const marqueeItems = [
  "AI Agents",
  "Batch Editing",
  "Finance Automation",
  "Photo Curation",
  "Growth Engine",
  "Vectorization",
  "Smart Workflows",
  "Invoice Tracking",
  "Brand Analytics",
  "Creative Tools",
]

function MarqueeTicker() {
  const items = [...marqueeItems, ...marqueeItems]

  return (
    <div className="v5-marquee v5-glass-panel">
      <div className="v5-marquee-track">
        {items.map((item, index) => (
          <span key={`${item}-${index}`} className="v5-marquee-item">
            {item}
            <span className="v5-marquee-separator" />
          </span>
        ))}
      </div>
    </div>
  )
}

function AgentsSection() {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      gsap.utils.toArray<HTMLElement>(".v5-agent").forEach((element) => {
        const isReversed = element.classList.contains("reverse")

        gsap.fromTo(
          element,
          {
            x: isReversed ? 60 : -60,
            opacity: 0,
          },
          {
            x: 0,
            opacity: 1,
            duration: 1.2,
            ease: "power3.out",
            scrollTrigger: {
              trigger: element,
              start: "top 80%",
              toggleActions: "play none none none",
            },
          }
        )
      })
    },
    { scope: ref }
  )

  return (
    <section className="v5-agents" ref={ref}>
      <div className="v5-agent v5-glass-panel">
        <div className="v5-agent-info">
          <div className="v5-agent-index">01 — Production Agent</div>
          <h3 className="v5-agent-title">Precision batch editing.</h3>
          <p className="v5-agent-desc">
            Correct exposure and color on hundreds of photos in seconds with
            exact parameters, directly in your workspace files.
          </p>
        </div>
        <PhotoVisual />
      </div>

      <div className="v5-agent reverse v5-glass-panel">
        <div className="v5-agent-info">
          <div className="v5-agent-index">02 — Finance Agent</div>
          <h3 className="v5-agent-title">Your cash flow, protected.</h3>
          <p className="v5-agent-desc">
            Automate overdue invoice follow-ups, estimate quarterly taxes, and
            keep expenses under control in one place.
          </p>
        </div>
        <FinanceVisual />
      </div>

      <div className="v5-agent v5-glass-panel">
        <div className="v5-agent-info">
          <div className="v5-agent-index">03 — Growth Agent</div>
          <h3 className="v5-agent-title">From portfolio to revenue.</h3>
          <p className="v5-agent-desc">
            Generate case studies automatically, estimate your brand-deal rates,
            and reactivate dormant clients.
          </p>
        </div>
        <GrowthVisual />
      </div>
    </section>
  )
}

function CtaSection() {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (!ref.current) return

      gsap.fromTo(
        ref.current.children,
        { y: 40, opacity: 0, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 1,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ref.current,
            start: "top 78%",
            toggleActions: "play none none none",
          },
        }
      )
    },
    { scope: ref }
  )

  return (
    <section className="v5-cta" ref={ref}>
      <h2>Your creativity deserves a system.</h2>
      <p className="v5-cta-sub">
        Join creators who are scaling without sacrificing every weekend.
      </p>
      <div className="v5-cta-actions">
        <SignUpButton mode="modal">
          <Button size="lg" className="v5-cta-btn !rounded-full">
            Request access
          </Button>
        </SignUpButton>
      </div>
    </section>
  )
}

export default function LandingBelowFoldClient() {
  return (
    <>
      <div className="v5-descent-spacer" />
      <ProblemSection />
      <MarqueeTicker />
      <AgentsSection />
      <CosmicDivider />
      <DomainAgentsSection />
      <CosmicDivider />
      <CtaSection />
      <footer className="v5-footer">TON by Syzygy — 2026</footer>
    </>
  )
}
