"use client"

import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function ProjectError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex h-full min-h-[60svh] items-center justify-center py-8">
      <div className="w-full max-w-3xl rounded-[28px] border border-white/10 bg-[#171c20]/90 p-8 shadow-[0_24px_64px_rgba(0,0,0,0.38)]">
        <p className="text-[10px] font-semibold tracking-[0.28em] text-[#01aa99]">
          PROJECT WORKSPACE
        </p>
        <h1 className="mt-3 text-2xl font-light tracking-tight text-[#edf4f6]">
          This workspace could not be rendered.
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#728088]">
          Retry the current route segment first. If the issue persists, return
          to the dashboard and reopen the project.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            onClick={reset}
            className="rounded-xl border border-[#01aa99]/50 bg-gradient-to-b from-[#14c9b7] to-[#018f80] px-5 text-[11px] font-semibold tracking-[0.18em] text-[#042321]"
          >
            RETRY
          </Button>
          <Button
            variant="outline"
            asChild
            className="rounded-xl border-white/10 bg-[#14181b] text-[#c8d4d9] hover:bg-[#1c2327]"
          >
            <Link href="/dashboard">BACK TO DASHBOARD</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
