"use client"

import { useRef } from "react"
import Image from "next/image"
import Link from "next/link"
import { UserButton } from "@clerk/nextjs"

import { OnboardingManual } from "@/components/onboarding/onboarding-manual"
import { OnboardingOverlay } from "@/components/onboarding/onboarding-overlay"
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider"
import {
  gsap,
  prefersReducedMotion,
  ScrollTrigger,
  useGSAP,
} from "@/hooks/use-gsap-dashboard"

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const headerRef = useRef<HTMLElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const logoRef = useRef<HTMLAnchorElement>(null)

  useGSAP(() => {
    const header = headerRef.current
    const main = mainRef.current
    if (!header || !main) return

    const reducedMotion = prefersReducedMotion()

    if (!reducedMotion) {
      ScrollTrigger.create({
        trigger: main,
        scroller: main,
        start: "top top",
        end: "56px top",
        scrub: 0.22,
        onUpdate: (self) => {
          const progress = self.progress

          gsap.set(header, {
            y: progress * -2,
            height: `${56 - progress * 6}px`,
            backgroundColor: `rgba(36, 39, 42, ${0.78 + progress * 0.14})`,
            borderBottomColor: `rgba(255, 255, 255, ${0.03 + progress * 0.09})`,
          })
        },
      })
    }

    const logo = logoRef.current
    if (logo && !reducedMotion) {
      gsap.from(logo, {
        x: -12,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        delay: 0.1,
      })
    }
  }, [])

  return (
    <OnboardingProvider>
      <div className="relative flex h-svh flex-col overflow-hidden bg-[#121516] text-[#d8dee0]">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(1400px_480px_at_52%_-120px,rgba(0,169,152,0.15),transparent_70%),radial-gradient(700px_380px_at_85%_100%,rgba(0,169,152,0.1),transparent_75%),linear-gradient(180deg,#1e2124_0%,#14181b_42%,#101214_100%)]" />
        <header
          ref={headerRef}
          className="sticky top-0 z-30 shrink-0 border-b border-white/[0.03] bg-[#24272a]/80 backdrop-blur-[12px] will-change-transform"
        >
          <div className="mx-auto flex h-full w-full max-w-[1800px] items-center justify-between px-4 sm:px-6">
            <Link
              ref={logoRef}
              href="/dashboard"
              className="group flex items-center gap-3 rounded-lg border border-transparent px-1 py-0.5 transition-colors hover:border-white/10"
            >
              <Image
                src="/TON_Logoinvertido.svg"
                alt="TON"
                width={150}
                height={40}
                className="h-[40px] w-auto opacity-95"
                priority
              />
              <span className="text-[10px] font-semibold tracking-[0.32em] text-[#93a0a6]">
                BY SYZYGY
              </span>
            </Link>

            <div className="rounded-xl border border-white/12 bg-black/25 p-1">
              <UserButton />
            </div>
          </div>
        </header>
        <main
          ref={mainRef}
          className="mx-auto flex min-h-0 w-full max-w-[1800px] flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-6 sm:py-6"
        >
          {children}
        </main>
        <OnboardingOverlay />
        <OnboardingManual />
      </div>
    </OnboardingProvider>
  )
}
