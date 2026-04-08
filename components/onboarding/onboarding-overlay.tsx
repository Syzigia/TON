"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"
import { X } from "lucide-react"
import {
  ONBOARDING_STEPS,
  useOnboarding,
  type OnboardingStep,
} from "./onboarding-provider"

// ── Step configuration ────────────────────────────────────────────────────────

type StepConfig = {
  title: string
  description: string
  /** CSS selector for the element to spotlight. If null, centers the tooltip. */
  targetSelector: string | null
  /** Position of the tooltip relative to the target */
  position: "top" | "bottom" | "left" | "right"
  /** Extra offset from the target in px */
  offset?: number
}

const STEP_CONFIGS: Record<OnboardingStep, StepConfig> = {
  "create-project": {
    title: "Create your first project",
    description:
      "Type a name and hit CREATE to set up your workspace. Projects organize your files and conversations.",
    targetSelector: "[data-onboarding='create-project']",
    position: "bottom",
    offset: 12,
  },
  "upload-files": {
    title: "Upload your files",
    description:
      "Add PDFs, images, videos, audio, or text files. These are the files your AI copilot will work with.",
    targetSelector: "[data-onboarding='upload-files']",
    position: "bottom",
    offset: 12,
  },
  "select-files": {
    title: "Select files to work with",
    description:
      "Click a file to select it. Use Ctrl+Click (or Cmd+Click) to select multiple files. To work with all files, just skip selection and tell the chat directly.",
    targetSelector: "[data-onboarding='select-files']",
    position: "top",
    offset: 12,
  },
  "chat-with-files": {
    title: "Chat with your files",
    description:
      "Type a message and press Ctrl+Enter to send. The AI copilot will analyze your selected files and respond. Try asking it to describe, summarize, or transform your content.",
    targetSelector: "[data-onboarding='chat-dock']",
    position: "top",
    offset: 12,
  },
  complete: {
    title: "You're all set!",
    description:
      "You now know the basics. Use the help button (?) anytime to review shortcuts and tips.",
    targetSelector: null,
    position: "bottom",
  },
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function getTargetRect(selector: string | null): DOMRect | null {
  if (!selector) return null
  const el = document.querySelector(selector)
  if (!el) return null
  return el.getBoundingClientRect()
}

// ── Component ─────────────────────────────────────────────────────────────────

export function OnboardingOverlay() {
  const { active, currentStep, stepName, nextStep, dismiss, complete } =
    useOnboarding()

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null)
  const [visibleStep, setVisibleStep] = useState<number | null>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)

  const config = STEP_CONFIGS[stepName]

  // Track the target element position
  const updateRect = useCallback(() => {
    if (!active) return
    const rect = getTargetRect(config.targetSelector)
    setTargetRect(rect)
  }, [active, config.targetSelector])

  useEffect(() => {
    const showTimer = setTimeout(
      () => setVisibleStep(active ? currentStep : null),
      active ? 150 : 0
    )
    let initialFrame: number | null = null

    if (!active) {
      return () => clearTimeout(showTimer)
    }

    initialFrame = window.requestAnimationFrame(() => {
      updateRect()
    })
    const interval = setInterval(updateRect, 400)

    const handleResize = () => updateRect()
    window.addEventListener("resize", handleResize)
    window.addEventListener("scroll", handleResize, true)

    return () => {
      clearTimeout(showTimer)
      if (initialFrame !== null) {
        window.cancelAnimationFrame(initialFrame)
      }
      clearInterval(interval)
      window.removeEventListener("resize", handleResize)
      window.removeEventListener("scroll", handleResize, true)
    }
  }, [active, currentStep, updateRect])

  if (!active) return null
  const visible = visibleStep === currentStep

  const isLastStep = stepName === "complete"
  const spotlightPadding = 8
  const offset = config.offset ?? 16

  // Calculate tooltip position
  let tooltipStyle: React.CSSProperties = {}

  if (targetRect) {
    const pad = spotlightPadding
    switch (config.position) {
      case "bottom":
        tooltipStyle = {
          top: targetRect.bottom + offset,
          left: targetRect.left + targetRect.width / 2,
          transform: "translateX(-50%)",
        }
        break
      case "top":
        tooltipStyle = {
          bottom: window.innerHeight - targetRect.top + offset,
          left: targetRect.left + targetRect.width / 2,
          transform: "translateX(-50%)",
        }
        break
      case "left":
        tooltipStyle = {
          top: targetRect.top + targetRect.height / 2,
          right: window.innerWidth - targetRect.left + offset + pad,
          transform: "translateY(-50%)",
        }
        break
      case "right":
        tooltipStyle = {
          top: targetRect.top + targetRect.height / 2,
          left: targetRect.right + offset + pad,
          transform: "translateY(-50%)",
        }
        break
    }
  } else {
    // Center on screen
    tooltipStyle = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
    }
  }

  // SVG spotlight mask
  const spotlightMask = targetRect
    ? {
        x: targetRect.left - spotlightPadding,
        y: targetRect.top - spotlightPadding,
        width: targetRect.width + spotlightPadding * 2,
        height: targetRect.height + spotlightPadding * 2,
        rx: 12,
      }
    : null

  const handleNext = () => {
    if (isLastStep) {
      complete()
    } else {
      nextStep()
    }
  }

  const handleSkip = () => {
    dismiss()
  }

  const totalSteps = ONBOARDING_STEPS.length - 1 // exclude "complete"
  const displayStep = Math.min(currentStep + 1, totalSteps)

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[9999] transition-opacity duration-300",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      {/* Backdrop with spotlight cutout */}
      <svg className="absolute inset-0 size-full">
        <defs>
          <mask id="onboarding-spotlight-mask">
            <rect width="100%" height="100%" fill="white" />
            {spotlightMask && (
              <rect
                x={spotlightMask.x}
                y={spotlightMask.y}
                width={spotlightMask.width}
                height={spotlightMask.height}
                rx={spotlightMask.rx}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(0, 0, 0, 0.72)"
          mask="url(#onboarding-spotlight-mask)"
        />
      </svg>

      {/* Spotlight glow ring */}
      {spotlightMask && (
        <div
          className="pointer-events-none absolute rounded-xl border border-[#01aa99]/50 shadow-[0_0_24px_rgba(1,170,153,0.3),inset_0_0_12px_rgba(1,170,153,0.1)]"
          style={{
            left: spotlightMask.x,
            top: spotlightMask.y,
            width: spotlightMask.width,
            height: spotlightMask.height,
            transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        />
      )}

      {/* Tooltip card */}
      <div
        ref={tooltipRef}
        className={cn(
          "absolute z-10 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-[#1a1f23]/95 p-5 shadow-[0_16px_48px_rgba(0,0,0,0.5),0_0_32px_rgba(1,170,153,0.12)] backdrop-blur-xl transition-all duration-300",
          visible
            ? "scale-100 opacity-100"
            : "scale-95 opacity-0"
        )}
        style={tooltipStyle}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={handleSkip}
          className="absolute right-3 top-3 rounded-lg p-1 text-[#6a7a80] transition-colors hover:bg-white/8 hover:text-[#9aacb2]"
          aria-label="Skip onboarding"
        >
          <X className="size-4" />
        </button>

        {/* Step indicator */}
        {!isLastStep && (
          <div className="mb-3 flex items-center gap-1.5">
            {ONBOARDING_STEPS.slice(0, -1).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-1 rounded-full transition-all duration-300",
                  i === currentStep
                    ? "w-6 bg-[#01aa99]"
                    : i < currentStep
                      ? "w-3 bg-[#01aa99]/40"
                      : "w-3 bg-white/12"
                )}
              />
            ))}
            <span className="ml-auto text-[10px] font-medium tracking-wider text-[#5a666d]">
              {displayStep}/{totalSteps}
            </span>
          </div>
        )}

        {/* Content */}
        <h3 className="mb-1.5 text-sm font-semibold text-[#e8f0f2]">
          {config.title}
        </h3>
        <p className="mb-4 text-[13px] leading-relaxed text-[#8e9ca2]">
          {config.description}
        </p>

        {/* Actions */}
        <div className="flex items-center justify-between">
          {!isLastStep ? (
            <button
              type="button"
              onClick={handleSkip}
              className="text-xs text-[#5a666d] transition-colors hover:text-[#8e9ca2]"
            >
              Skip tour
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={handleNext}
            className="rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#031918] shadow-[0_0_16px_rgba(0,169,152,0.25)] transition-all hover:from-[#2ad3c2] hover:to-[#0da99b] hover:shadow-[0_0_24px_rgba(0,169,152,0.35)]"
          >
            {isLastStep ? "Got it!" : "Next"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
