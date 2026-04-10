"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeftRight, Check, Ruler, SwatchBook } from "lucide-react"

import { PhotoStudioColorField } from "@/components/photo-studio/photo-studio-color-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type {
  PhotoStudioCanvas,
  PhotoStudioLayoutGrid,
  PhotoStudioCanvasPreset,
  PhotoStudioCanvasUnit,
  PhotoStudioSmartGuides,
} from "@/types/photo-studio"

type PhotoStudioSettingsPanelProps = {
  canvas: PhotoStudioCanvas
  smartGuides: PhotoStudioSmartGuides
  layoutGrid: PhotoStudioLayoutGrid
  presets: PhotoStudioCanvasPreset[]
  onApplyPreset: (presetId: string) => void
  onApplyCustomSize: (params: {
    width: number
    height: number
    unit: PhotoStudioCanvasUnit
    dpi?: number | null
  }) => void
  onCanvasBackgroundChange: (value: string) => void
  onSmartGuidesChange: (patch: Partial<PhotoStudioSmartGuides>) => void
  onLayoutGridChange: (patch: Partial<PhotoStudioLayoutGrid>) => void
}

const CATEGORY_TITLES: Record<PhotoStudioCanvasPreset["category"], string> = {
  quick: "Quick Presets",
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  twitter: "Twitter",
  print: "Print",
}

const SWATCHES = [
  "#f4efe6",
  "#ffffff",
  "#101418",
  "#19b8aa",
  "#ef7c6d",
  "#2f5bd3",
  "#f59e0b",
  "#1d7d53",
]

function formatPresetSize(preset: PhotoStudioCanvasPreset) {
  if (preset.displayUnit === "px") {
    return `${preset.width} x ${preset.height} px`
  }

  return `${preset.displayWidth} x ${preset.displayHeight} ${preset.displayUnit}`
}

export function PhotoStudioSettingsPanel({
  canvas,
  smartGuides,
  layoutGrid,
  presets,
  onApplyPreset,
  onApplyCustomSize,
  onCanvasBackgroundChange,
  onSmartGuidesChange,
  onLayoutGridChange,
}: PhotoStudioSettingsPanelProps) {
  const [widthInput, setWidthInput] = useState(String(canvas.displayWidth))
  const [heightInput, setHeightInput] = useState(String(canvas.displayHeight))
  const [unit, setUnit] = useState<PhotoStudioCanvasUnit>(canvas.displayUnit)
  const [dpiInput, setDpiInput] = useState(String(canvas.dpi ?? 300))

  useEffect(() => {
    setWidthInput(String(canvas.displayWidth))
    setHeightInput(String(canvas.displayHeight))
    setUnit(canvas.displayUnit)
    setDpiInput(String(canvas.dpi ?? 300))
  }, [
    canvas.displayWidth,
    canvas.displayHeight,
    canvas.displayUnit,
    canvas.dpi,
    canvas.presetId,
    canvas.width,
    canvas.height,
  ])

  const groupedPresets = useMemo(() => {
    return presets.reduce<
      Record<PhotoStudioCanvasPreset["category"], PhotoStudioCanvasPreset[]>
    >(
      (accumulator, preset) => {
        accumulator[preset.category].push(preset)
        return accumulator
      },
      {
        quick: [],
        instagram: [],
        facebook: [],
        youtube: [],
        linkedin: [],
        twitter: [],
        print: [],
      }
    )
  }, [presets])

  const previewLabel = useMemo(() => {
    const width = Number(widthInput) || 0
    const height = Number(heightInput) || 0
    const dpi = unit === "px" ? 1 : Math.max(1, Number(dpiInput) || 300)

    if (unit === "px") {
      return `${Math.max(1, Math.round(width))} x ${Math.max(1, Math.round(height))} px`
    }

    const scale = unit === "cm" ? dpi / 2.54 : dpi
    return `${Math.max(1, Math.round(width * scale))} x ${Math.max(
      1,
      Math.round(height * scale)
    )} px`
  }, [dpiInput, heightInput, unit, widthInput])

  const applyCustomSize = () => {
    const width = Number(widthInput)
    const height = Number(heightInput)
    const dpi = unit === "px" ? null : Math.max(1, Number(dpiInput) || 300)
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      return
    }

    onApplyCustomSize({
      width,
      height,
      unit,
      dpi,
    })
  }

  return (
    <div className="flex h-full flex-col bg-[var(--ps-panel)]">
      <div className="border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Canvas
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Control the active page background, choose standard formats, or set a
          custom size.
        </p>
      </div>

      <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-4">
        <section className="rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[var(--ps-text-dim)] uppercase">
            <SwatchBook className="size-3.5" />
            Background
          </div>
          <div className="mt-3 rounded-[20px] border border-white/10 bg-black/15 p-3">
            <PhotoStudioColorField
              value={canvas.background}
              onChange={onCanvasBackgroundChange}
              label="Canvas background"
              inputClassName="h-10 border-none bg-transparent px-1 text-[var(--ps-text)] shadow-none"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Use ${swatch}`}
                onClick={() => onCanvasBackgroundChange(swatch)}
                className={cn(
                  "size-8 rounded-xl border transition hover:scale-[1.04]",
                  canvas.background.toLowerCase() === swatch.toLowerCase()
                    ? "border-white/90 ring-1 ring-white/60"
                    : "border-white/10"
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </section>

        <section className="rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] p-4">
          <div className="text-xs font-semibold tracking-[0.18em] text-[var(--ps-text-dim)] uppercase">
            Smart Guides
          </div>
          <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
            Align against the canvas, nearby objects, and proportional layout
            grids while dragging.
          </p>

          <label className="mt-4 flex items-center justify-between rounded-[18px] border border-white/8 bg-black/15 px-3 py-3 text-sm text-[var(--ps-text)]">
            <span>Enable smart guides</span>
            <input
              type="checkbox"
              checked={smartGuides.enabled}
              onChange={(event) =>
                onSmartGuidesChange({ enabled: event.target.checked })
              }
              className="size-4 accent-[var(--ps-accent)]"
            />
          </label>
        </section>

        <section className="rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[var(--ps-text-dim)] uppercase">
            <Ruler className="size-3.5" />
            Layout Grid
          </div>
          <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
            Use proportional divisions of the canvas to keep compositions
            balanced.
          </p>

          <label className="mt-4 grid gap-2">
            <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
              Preset
            </span>
            <select
              value={layoutGrid.preset}
              onChange={(event) =>
                onLayoutGridChange({
                  preset: event.target.value as PhotoStudioLayoutGrid["preset"],
                })
              }
              className="h-11 rounded-2xl border border-white/10 bg-black/20 px-3 text-sm text-[var(--ps-text)]"
            >
              <option value="none">Off</option>
              <option value="thirds">Thirds</option>
              <option value="quarters">Quarters</option>
            </select>
          </label>

          <div className="mt-3 grid gap-3">
            <label className="flex items-center justify-between rounded-[18px] border border-white/8 bg-black/15 px-3 py-3 text-sm text-[var(--ps-text)]">
              <span>Show layout grid</span>
              <input
                type="checkbox"
                checked={layoutGrid.visible}
                onChange={(event) =>
                  onLayoutGridChange({ visible: event.target.checked })
                }
                className="size-4 accent-[var(--ps-accent)]"
              />
            </label>

            <label className="flex items-center justify-between rounded-[18px] border border-white/8 bg-black/15 px-3 py-3 text-sm text-[var(--ps-text)]">
              <span>Snap to layout grid</span>
              <input
                type="checkbox"
                checked={layoutGrid.snap}
                onChange={(event) =>
                  onLayoutGridChange({ snap: event.target.checked })
                }
                className="size-4 accent-[var(--ps-accent)]"
              />
            </label>
          </div>
        </section>

        {(
          [
            "quick",
            "instagram",
            "facebook",
            "youtube",
            "linkedin",
            "twitter",
            "print",
          ] as const
        ).map((category) => (
          <section
            key={category}
            className="rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] p-4"
          >
            <div className="text-xs font-semibold tracking-[0.18em] text-[var(--ps-text-dim)] uppercase">
              {CATEGORY_TITLES[category]}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {groupedPresets[category].map((preset) => {
                const active = canvas.presetId === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className={cn(
                      "rounded-[20px] border px-3 py-3 text-left transition",
                      active
                        ? "border-[#1ab6a8]/45 bg-[#123138] text-[#ebfffb]"
                        : "border-white/8 bg-[#11181d] text-[var(--ps-text)] hover:border-[var(--ps-border-strong)] hover:bg-[#152126]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {preset.name}
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--ps-text-muted)]">
                          {formatPresetSize(preset)}
                        </div>
                      </div>
                      {active ? (
                        <Check className="mt-0.5 size-4 text-[#7af0df]" />
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        <section className="rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[var(--ps-text-dim)] uppercase">
            <Ruler className="size-3.5" />
            Custom Size
          </div>
          <div className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-3">
            <label className="grid gap-2">
              <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
                Width
              </span>
              <Input
                type="number"
                min={1}
                step={unit === "px" ? 1 : 0.1}
                value={widthInput}
                onChange={(event) => setWidthInput(event.target.value)}
                className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)]"
              />
            </label>

            <label className="grid gap-2">
              <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
                Height
              </span>
              <Input
                type="number"
                min={1}
                step={unit === "px" ? 1 : 0.1}
                value={heightInput}
                onChange={(event) => setHeightInput(event.target.value)}
                className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)]"
              />
            </label>

            <div className="grid gap-2">
              <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
                Swap
              </span>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)] hover:bg-white/8"
                onClick={() => {
                  setWidthInput(heightInput)
                  setHeightInput(widthInput)
                }}
              >
                <ArrowLeftRight className="size-4" />
              </Button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-[1fr_1fr] gap-3">
            <label className="grid gap-2">
              <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
                Unit
              </span>
              <select
                value={unit}
                onChange={(event) =>
                  setUnit(event.target.value as PhotoStudioCanvasUnit)
                }
                className="h-11 rounded-2xl border border-white/10 bg-black/20 px-3 text-sm text-[var(--ps-text)]"
              >
                <option value="px">px</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
              </select>
            </label>

            {unit === "px" ? (
              <div className="rounded-[22px] border border-dashed border-white/10 bg-black/10 px-3 py-3 text-sm text-[var(--ps-text-muted)]">
                Pixel sizes do not need DPI.
              </div>
            ) : (
              <label className="grid gap-2">
                <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
                  DPI
                </span>
                <Input
                  type="number"
                  min={1}
                  value={dpiInput}
                  onChange={(event) => setDpiInput(event.target.value)}
                  className="h-11 rounded-2xl border-white/10 bg-black/20 text-[var(--ps-text)]"
                />
              </label>
            )}
          </div>

          <div className="mt-4 rounded-[20px] border border-[#1ab6a8]/18 bg-[#102327] px-4 py-3">
            <div className="text-[11px] font-semibold tracking-[0.16em] text-[#88d9cd] uppercase">
              Pixel Preview
            </div>
            <div className="mt-1 text-sm text-[#e8fffb]">{previewLabel}</div>
          </div>

          <Button
            type="button"
            className="mt-4 h-11 w-full rounded-2xl bg-[var(--ps-accent)] text-black hover:brightness-110"
            onClick={applyCustomSize}
          >
            Apply Custom Size
          </Button>
        </section>
      </div>
    </div>
  )
}
