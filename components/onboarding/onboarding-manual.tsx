"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import { createPortal } from "react-dom"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { useOnboarding } from "./onboarding-provider"
import {
  Camera,
  ChevronRight,
  FileText,
  Film,
  HelpCircle,
  Keyboard,
  Mouse,
  Music,
  Palette,
  RotateCcw,
  Scissors,
  Search,
  Settings,
  Sparkles,
  X,
  Zap,
} from "lucide-react"
import gsap from "gsap"

// ── Types ─────────────────────────────────────────────────────────────────────

type PromptItem = {
  label: string
  prompt: string
}

type CapabilityGroup = {
  title: string
  items: PromptItem[]
}

type CapabilityCategory = {
  id: string
  icon: React.ElementType
  label: string
  color: string
  groups: CapabilityGroup[]
}

// ── Shortcuts (always visible) ────────────────────────────────────────────────

const SHORTCUTS = [
  {
    icon: Mouse,
    title: "File selection",
    items: [
      { keys: "Click", desc: "Select a single file" },
      { keys: "Ctrl + Click", desc: "Add/remove from selection" },
      { keys: "Click background", desc: "Clear all selection" },
      { keys: "No selection", desc: "Tell the chat to work on all files" },
    ],
  },
  {
    icon: Keyboard,
    title: "Keyboard shortcuts",
    items: [
      { keys: "Ctrl + Enter", desc: "Send chat message" },
      { keys: "Escape", desc: "Collapse chat panel" },
      { keys: "Double-click", desc: "Open file preview" },
    ],
  },
] as const

// ── Supported files ───────────────────────────────────────────────────────────

const SUPPORTED_FILES = [
  { keys: "Images", desc: "PNG, JPG, JPEG, WebP, GIF, TIFF, SVG" },
  { keys: "Video", desc: "MP4, MOV, MKV, AVI, WebM" },
  { keys: "Audio", desc: "MP3, WAV, M4A, AAC, OGG, FLAC" },
  { keys: "Documents", desc: "PDF, TXT, MD, CSV, JSON" },
  { keys: "Color LUTs", desc: ".cube files (1D & 3D)" },
] as const

// ── Capabilities by category ──────────────────────────────────────────────────

const CAPABILITIES: CapabilityCategory[] = [
  {
    id: "photo",
    icon: Camera,
    label: "Photo editing",
    color: "#01aa99",
    groups: [
      {
        title: "Color & tone",
        items: [
          { label: "Brightness", prompt: "Increase the brightness of the selected images by 30%" },
          { label: "Contrast", prompt: "Increase the contrast of these images" },
          { label: "Saturation", prompt: "Boost the saturation of these photos" },
          { label: "Temperature", prompt: "Make these images warmer" },
          { label: "Tint", prompt: "Adjust the tint of these photos" },
          { label: "Gamma", prompt: "Apply gamma correction to these images" },
        ],
      },
      {
        title: "Filters & effects",
        items: [
          { label: "Grayscale", prompt: "Convert these images to black and white" },
          { label: "Sepia", prompt: "Apply a sepia tone to these photos" },
          { label: "Negative", prompt: "Invert the colors of these images" },
          { label: "Blur", prompt: "Apply a Gaussian blur to these images" },
          { label: "Sharpen", prompt: "Sharpen these images" },
          { label: "Threshold", prompt: "Apply a threshold filter to these images" },
        ],
      },
      {
        title: "Adjustments",
        items: [
          { label: "Vignette", prompt: "Add a vignette effect to these photos" },
          { label: "Grain", prompt: "Add subtle film grain to these images" },
          { label: "Recover highlights", prompt: "Recover the blown-out highlights in these photos" },
          { label: "Recover shadows", prompt: "Recover shadow detail in these images" },
          { label: "Edge detection", prompt: "Detect edges in these images" },
        ],
      },
      {
        title: "Advanced",
        items: [
          { label: "Apply LUT", prompt: "Apply the selected .cube LUT to these images" },
          { label: "Blur detection", prompt: "Check which of these photos are blurry" },
        ],
      },
    ],
  },
  {
    id: "production",
    icon: Settings,
    label: "Production",
    color: "#7c8cf8",
    groups: [
      {
        title: "Format & conversion",
        items: [
          { label: "Convert to WebP", prompt: "Convert these images to WebP format" },
          { label: "Convert format", prompt: "Convert these images to PNG" },
          { label: "Convert audio", prompt: "Convert this audio to MP3 at 320k bitrate" },
        ],
      },
      {
        title: "Resize & transform",
        items: [
          { label: "Resize", prompt: "Resize these images to 1920px wide" },
          { label: "Batch resize", prompt: "Generate social media sizes for these images" },
          { label: "Remove background", prompt: "Remove the background from these images" },
          { label: "Vectorize", prompt: "Convert these images to SVG vectors" },
          { label: "AI upscale", prompt: "Upscale these images to 4x resolution" },
        ],
      },
      {
        title: "Quality assurance",
        items: [
          { label: "Preflight check", prompt: "Run a preflight check on these images for print (300 DPI minimum)" },
          { label: "Watermark", prompt: "Add a watermark to these images with the text 'DRAFT'" },
        ],
      },
    ],
  },
  {
    id: "pdf",
    icon: FileText,
    label: "PDF tools",
    color: "#f59e42",
    groups: [
      {
        title: "Manipulate",
        items: [
          { label: "Merge PDFs", prompt: "Merge these PDFs into a single document" },
          { label: "Split PDF", prompt: "Split this PDF into individual pages" },
          { label: "Compress", prompt: "Compress this PDF to reduce file size" },
          { label: "Edit metadata", prompt: "Set the title and author of this PDF" },
        ],
      },
      {
        title: "Convert",
        items: [
          { label: "PDF to images", prompt: "Convert this PDF to PNG images" },
          { label: "Images to PDF", prompt: "Combine these images into a single PDF" },
          { label: "Extract text", prompt: "Extract all text from this PDF" },
        ],
      },
    ],
  },
  {
    id: "audio-video",
    icon: Film,
    label: "Audio & video",
    color: "#e06c9a",
    groups: [
      {
        title: "Processing",
        items: [
          { label: "Transcribe", prompt: "Transcribe this audio file" },
          { label: "Extract highlights", prompt: "Extract the 3 best highlight clips from this video" },
          { label: "Normalize loudness", prompt: "Normalize the audio levels of these files" },
          { label: "Remove silence", prompt: "Remove silent sections from this audio" },
        ],
      },
    ],
  },
  {
    id: "creative",
    icon: Sparkles,
    label: "Creative research",
    color: "#c084fc",
    groups: [
      {
        title: "Reports",
        items: [
          { label: "Trend report", prompt: "Generate a trending report on modern branding design for tech startups" },
          { label: "Visual research", prompt: "Research current visual trends in editorial photography" },
        ],
      },
    ],
  },
]

// ── Tab type ──────────────────────────────────────────────────────────────────

type Tab = "capabilities" | "shortcuts"

// ── Component ─────────────────────────────────────────────────────────────────

export function OnboardingManual({
  variant = "floating",
}: {
  variant?: "floating" | "inline"
}) {
  const { manualOpen, setManualOpen, active, reset, setSuggestedPrompt } =
    useOnboarding()
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState<Tab>("capabilities")
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const [panelStyle, setPanelStyle] = useState<CSSProperties | null>(null)
  const pathname = usePathname()

  const isProjectPage =
    typeof pathname === "string" &&
    pathname.startsWith("/dashboard/") &&
    pathname !== "/dashboard"

  const updatePanelPosition = useCallback(() => {
    if (variant !== "inline" || !buttonRef.current) return

    const rect = buttonRef.current.getBoundingClientRect()
    const panelWidth = Math.min(400, window.innerWidth - 32)
    const left = Math.min(
      Math.max(16, rect.right - panelWidth),
      window.innerWidth - panelWidth - 16
    )

    setPanelStyle({
      left,
      bottom: Math.max(16, window.innerHeight - rect.top + 10),
      width: panelWidth,
    })
  }, [variant])

  // Animate panel open/close
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    if (manualOpen) {
      gsap.fromTo(
        panel,
        { opacity: 0, y: 12, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: "power2.out" }
      )
    }
  }, [manualOpen])

  // Close on Escape
  useEffect(() => {
    if (!manualOpen) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setManualOpen(false)
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [manualOpen, setManualOpen])

  // Close on click outside
  useEffect(() => {
    if (!manualOpen) return
    const handler = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setManualOpen(false)
      }
    }
    window.addEventListener("mousedown", handler)
    return () => window.removeEventListener("mousedown", handler)
  }, [manualOpen, setManualOpen])

  useEffect(() => {
    if (!manualOpen || variant !== "inline") return

    updatePanelPosition()

    const handleViewportChange = () => updatePanelPosition()
    window.addEventListener("resize", handleViewportChange)
    window.addEventListener("scroll", handleViewportChange, true)

    return () => {
      window.removeEventListener("resize", handleViewportChange)
      window.removeEventListener("scroll", handleViewportChange, true)
    }
  }, [manualOpen, updatePanelPosition, variant])

  const handlePromptClick = useCallback(
    (prompt: string) => {
      setSuggestedPrompt(prompt)
      setManualOpen(false)
    },
    [setSuggestedPrompt, setManualOpen]
  )

  // Don't show when onboarding tour is active
  if (active) return null
  if (variant === "floating" && isProjectPage) return null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setManualOpen(!manualOpen)}
        className={cn(
          variant === "floating"
            ? "fixed top-[7.25rem] right-4 z-[9990] grid size-10 place-items-center rounded-full border transition-all duration-200 sm:right-6"
            : "grid size-9 shrink-0 place-items-center rounded-xl border transition-all duration-200",
          manualOpen
            ? "border-[#01aa99]/50 bg-[#0c2b28] text-[#01aa99] shadow-[0_0_20px_rgba(1,170,153,0.3)]"
            : "border-white/12 bg-[#1a1f23]/90 text-[#6a7a80] shadow-lg backdrop-blur-md hover:border-white/20 hover:text-[#9aacb2]"
        )}
        aria-label="Help & capabilities"
        title="Ayuda y capacidades"
      >
        {manualOpen ? (
          <X className="size-4" />
        ) : (
          <HelpCircle className="size-4" />
        )}
      </button>

      {/* Panel */}
      {manualOpen &&
        createPortal(
          <div
            ref={panelRef}
            style={variant === "inline" ? panelStyle ?? undefined : undefined}
            className={cn(
              "fixed z-[9991] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#1a1f23]/95 shadow-[0_16px_64px_rgba(0,0,0,0.5),0_0_32px_rgba(1,170,153,0.08)] backdrop-blur-xl",
              variant === "floating" && "top-[10rem] right-4 w-[400px] sm:right-6",
              variant === "inline" && "w-[400px]"
            )}
          >
            <div className="border-b border-white/8 px-5 pt-4 pb-0">
              <h3 className="text-sm font-semibold text-[#e8f0f2]">
                Help & capabilities
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5a666d]">
                Discover what TON can do — click any action to try it
              </p>

              {/* Tabs */}
              <div className="mt-3 flex gap-1">
                <button
                  type="button"
                  onClick={() => setTab("capabilities")}
                  className={cn(
                    "rounded-t-lg px-3 py-1.5 text-[11px] font-semibold tracking-wide transition-colors",
                    tab === "capabilities"
                      ? "border-b-2 border-[#01aa99] text-[#01aa99]"
                      : "text-[#5a666d] hover:text-[#8e9ca2]"
                  )}
                >
                  <Zap className="mr-1.5 inline size-3" />
                  CAPABILITIES
                </button>
                <button
                  type="button"
                  onClick={() => setTab("shortcuts")}
                  className={cn(
                    "rounded-t-lg px-3 py-1.5 text-[11px] font-semibold tracking-wide transition-colors",
                    tab === "shortcuts"
                      ? "border-b-2 border-[#01aa99] text-[#01aa99]"
                      : "text-[#5a666d] hover:text-[#8e9ca2]"
                  )}
                >
                  <Keyboard className="mr-1.5 inline size-3" />
                  SHORTCUTS
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="max-h-[55vh] overflow-y-auto">
              {tab === "capabilities" ? (
                <CapabilitiesTab
                  expandedCategory={expandedCategory}
                  onToggleCategory={(id) =>
                    setExpandedCategory((prev) =>
                      prev === id ? null : id
                    )
                  }
                  onPromptClick={handlePromptClick}
                />
              ) : (
                <ShortcutsTab />
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-white/8 px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  setManualOpen(false)
                  reset()
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/4 px-3 py-2 text-xs text-[#8e9ca2] transition-colors hover:border-white/15 hover:bg-white/6 hover:text-[#b0c0c6]"
              >
                <RotateCcw className="size-3.5" />
                Restart guided tour
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

// ── Capabilities tab ──────────────────────────────────────────────────────────

function CapabilitiesTab({
  expandedCategory,
  onToggleCategory,
  onPromptClick,
}: {
  expandedCategory: string | null
  onToggleCategory: (id: string) => void
  onPromptClick: (prompt: string) => void
}) {
  return (
    <div className="px-3 py-2">
      {CAPABILITIES.map((cat) => {
        const isExpanded = expandedCategory === cat.id
        return (
          <div key={cat.id} className="mb-1">
            {/* Category header */}
            <button
              type="button"
              onClick={() => onToggleCategory(cat.id)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-white/5"
            >
              <div
                className="grid size-7 shrink-0 place-items-center rounded-lg"
                style={{
                  backgroundColor: `${cat.color}15`,
                  borderColor: `${cat.color}30`,
                  borderWidth: 1,
                }}
              >
                <cat.icon
                  className="size-3.5"
                  style={{ color: cat.color }}
                />
              </div>
              <span className="flex-1 text-left text-[13px] font-medium text-[#d8e5ea]">
                {cat.label}
              </span>
              <span className="text-[10px] text-[#4a5f66]">
                {cat.groups.reduce((n, g) => n + g.items.length, 0)} tools
              </span>
              <ChevronRight
                className={cn(
                  "size-3.5 text-[#4a5f66] transition-transform duration-200",
                  isExpanded && "rotate-90"
                )}
              />
            </button>

            {/* Expanded content */}
            {isExpanded && (
              <div className="mb-1 ml-2 border-l border-white/8 pl-3 pt-1">
                {cat.groups.map((group) => (
                  <div key={group.title} className="mb-3 last:mb-1">
                    <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-[#4a5f66]">
                      {group.title}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {group.items.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onPromptClick(item.prompt)}
                          title={item.prompt}
                          className="rounded-lg border border-white/8 bg-white/4 px-2 py-1 text-[11px] text-[#8e9ca2] transition-all hover:border-white/15 hover:bg-white/8 hover:text-[#d8e5ea]"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}

      {/* Supported files */}
      <div className="mt-2 border-t border-white/8 px-2 pt-3 pb-1">
        <div className="mb-2 flex items-center gap-2">
          <FileText className="size-3.5 text-[#01aa99]/60" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5a666d]">
            Supported files
          </span>
        </div>
        <div className="space-y-1">
          {SUPPORTED_FILES.map((item) => (
            <div
              key={item.keys}
              className="flex items-start justify-between gap-3 rounded-lg px-2 py-1 text-[12px]"
            >
              <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-[#9aacb2]">
                {item.keys}
              </span>
              <span className="text-right text-[#728088]">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Shortcuts tab ─────────────────────────────────────────────────────────────

function ShortcutsTab() {
  return (
    <div className="px-5 py-3">
      {SHORTCUTS.map((section) => (
        <div key={section.title} className="mb-4 last:mb-2">
          <div className="mb-2 flex items-center gap-2">
            <section.icon className="size-3.5 text-[#01aa99]/60" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5a666d]">
              {section.title}
            </span>
          </div>
          <div className="space-y-1">
            {section.items.map((item) => (
              <div
                key={item.keys}
                className="flex items-start justify-between gap-3 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-white/4"
              >
                <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-[#9aacb2]">
                  {item.keys}
                </span>
                <span className="text-right text-[#728088]">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
