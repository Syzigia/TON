"use client"

import { useRef } from "react"
import { SignInButton, SignUpButton } from "@clerk/nextjs"

import { Button } from "@/components/ui/button"
import { gsap, useGSAP } from "@/hooks/use-gsap-dashboard"

function HeaderV5() {
  return (
    <header className="v5-header">
      <div className="v5-header-logo">
        TON <span>by Syzygy</span>
      </div>
      <div className="v5-header-actions">
        <SignInButton mode="modal">
          <Button
            variant="ghost"
            size="sm"
            className="v5-header-btn v5-header-btn-secondary !rounded-full"
          >
            Sign in
          </Button>
        </SignInButton>
        <SignUpButton mode="modal">
          <Button size="sm" className="v5-header-btn !rounded-full">
            Early access
          </Button>
        </SignUpButton>
      </div>
    </header>
  )
}

function HeroSection({ ready }: { ready: boolean }) {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (!ready) return

      const tl = gsap.timeline({ delay: 0.3 })
      const chars = ref.current?.querySelectorAll(".v5-hero-char") ?? []

      tl.fromTo(
        chars,
        {
          y: 120,
          opacity: 0,
          rotateX: -90,
          scale: 0.8,
        },
        {
          y: 0,
          opacity: 1,
          rotateX: 0,
          scale: 1,
          duration: 1.4,
          stagger: 0.1,
          ease: "power4.out",
        }
      )
        .fromTo(
          ".v5-hero-byline",
          { opacity: 0, letterSpacing: "0.6em", y: 10 },
          {
            opacity: 1,
            letterSpacing: "0.25em",
            y: 0,
            duration: 1.2,
            ease: "power2.out",
          },
          "-=0.8"
        )
        .fromTo(
          ".v5-hero-sub",
          { y: 25, opacity: 0 },
          { y: 0, opacity: 1, duration: 1, ease: "power3.out" },
          "-=0.6"
        )
        .fromTo(
          ".v5-scroll-hint",
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.8 },
          "-=0.3"
        )
    },
    { scope: ref, dependencies: [ready] }
  )

  const title = "TON"

  return (
    <section className="v5-hero" ref={ref}>
      <div className="v5-hero-inner">
        <h1 className="v5-hero-title">
          {title.split("").map((char, index) => (
            <span
              key={`${char}-${index}`}
              className="v5-hero-char"
              style={{ display: "inline-block" }}
            >
              {char}
            </span>
          ))}
        </h1>
        <p className="v5-hero-byline">by Syzygy</p>
        <p className="v5-hero-sub">
          The operating system for{" "}
          <span className="v5-highlight">creative minds</span>.
          <br />
          Where productivity reaches{" "}
          <span className="v5-highlight">singularity</span>.
        </p>
      </div>
      <div className="v5-scroll-hint">
        <span>Descend into the singularity</span>
        <div className="v5-scroll-line" />
      </div>
    </section>
  )
}

export function LandingHeroClient({ ready }: { ready: boolean }) {
  return (
    <>
      <HeaderV5 />
      <HeroSection ready={ready} />
    </>
  )
}
