"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import debounce from "lodash.debounce"
import { ArrowLeft, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioImageLayer,
  PhotoStudioImageMask,
  PhotoStudioPreset,
} from "@/types/photo-studio"

type PhotoStudioImageAdjustmentsPanelProps = {
  layer: PhotoStudioImageLayer
  projectPresets: PhotoStudioPreset[]
  onBack: () => void
  onChangeAdjustments: (patch: Partial<PhotoStudioAdjustmentStack>) => void
  onChangeFilter: (
    filterName: "none" | "mono" | "warm" | "invert" | "soft"
  ) => void
  onChangeCrop: (patch: {
    x?: number
    y?: number
    width?: number
    height?: number
  }) => void
  onChangeMask: (mask: PhotoStudioImageMask | null) => void
  onResetCrop: () => void
  onApplyPreset: (presetId: string) => void
}

const MASK_PRESETS: Array<{
  shape: NonNullable<PhotoStudioImageLayer["mask"]>["shape"]
  label: string
}> = [
  { shape: "circle", label: "Circle" },
  { shape: "ellipse", label: "Ellipse" },
  { shape: "rounded-rect", label: "Rounded" },
  { shape: "triangle", label: "Triangle" },
  { shape: "diamond", label: "Diamond" },
  { shape: "star", label: "Star" },
]

const sliderTrackClass =
  "[&_[data-slot=slider-range]]:bg-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:size-3 [&_[data-slot=slider-thumb]]:border-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:rounded-full [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:rounded-full [&_[data-slot=slider-track]]:bg-white/10"

function AdjustmentRow({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}) {
  const [localValue, setLocalValue] = useState(value)

  // Keep a ref to the latest onChange callback
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  // Sync external value when it changes (if not dragging)
  useEffect(() => {
    setLocalValue(value)
  }, [value])

  // Debounced callback
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedOnChange = useCallback(
    debounce((v: number) => {
      onChangeRef.current(v)
    }, 150),
    []
  )

  const handleValueChange = (v: number) => {
    setLocalValue(v)
    debouncedOnChange(v)
  }

  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-xs text-[var(--ps-text-muted)]">
        {label}
      </span>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[localValue]}
        onValueChange={([v]) => handleValueChange(v)}
        className={`flex-1 ${sliderTrackClass}`}
      />
      <span className="w-8 text-right text-[11px] text-[var(--ps-text-dim)] tabular-nums">
        {localValue}
      </span>
    </div>
  )
}

export function PhotoStudioImageAdjustmentsPanel({
  layer,
  projectPresets,
  onBack,
  onChangeAdjustments,
  onChangeFilter,
  onChangeCrop,
  onChangeMask,
  onResetCrop,
  onApplyPreset,
}: PhotoStudioImageAdjustmentsPanelProps) {
  const adj = layer.adjustments

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--ps-border)] px-4 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h3 className="text-sm font-medium text-[var(--ps-text)]">
            Image Adjustments
          </h3>
          <p className="text-[10px] text-[var(--ps-text-dim)]">{layer.name}</p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Filter presets */}
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Quick Filters
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["none", "Original"],
                ["mono", "Mono"],
                ["warm", "Warm"],
                ["invert", "Invert"],
                ["soft", "Soft"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeFilter(key)}
                className="rounded-lg border border-white/10 bg-white/4 px-3 py-1.5 text-[11px] text-[var(--ps-text-muted)] transition hover:bg-white/8 hover:text-[var(--ps-text)]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Adjustments sliders */}
        <div>
          <p className="mb-3 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Adjustments
          </p>
          <div className="space-y-3">
            <AdjustmentRow
              label="Brightness"
              value={adj.brightness}
              min={-100}
              max={100}
              onChange={(v) => onChangeAdjustments({ brightness: v })}
            />
            <AdjustmentRow
              label="Contrast"
              value={adj.contrast}
              min={-100}
              max={100}
              onChange={(v) => onChangeAdjustments({ contrast: v })}
            />
            <AdjustmentRow
              label="Saturation"
              value={adj.saturation}
              min={-100}
              max={100}
              onChange={(v) => onChangeAdjustments({ saturation: v })}
            />
            <AdjustmentRow
              label="Blur"
              value={adj.blur}
              min={0}
              max={100}
              onChange={(v) => onChangeAdjustments({ blur: v })}
            />
          </div>
        </div>

        {/* Effect toggles */}
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
            Effects
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["grayscale", "Grayscale"],
                ["sepia", "Sepia"],
                ["invert", "Invert"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onChangeAdjustments({
                    [key]: !adj[key],
                    presetId: null,
                  })
                }
                className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
                  adj[key]
                    ? "border-[var(--ps-accent)]/40 bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                    : "border-white/10 bg-white/4 text-[var(--ps-text-muted)] hover:bg-white/8"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Presets */}
        {projectPresets.length > 0 && (
          <div>
            <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
              Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {projectPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
                    adj.presetId === preset.id
                      ? "border-[var(--ps-accent)]/40 bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                      : "border-white/10 bg-white/4 text-[var(--ps-text-muted)] hover:bg-white/8"
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
              Mask
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 rounded-lg px-2 text-[10px] text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
              onClick={() => onChangeMask(null)}
            >
              Remove
            </Button>
          </div>
          <p className="mb-3 text-[11px] text-[var(--ps-text-dim)]">
            Recorta la imagen dentro de una forma fija.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MASK_PRESETS.map((preset) => {
              const isActive = layer.mask?.shape === preset.shape
              return (
                <button
                  key={preset.shape}
                  type="button"
                  onClick={() => onChangeMask({ shape: preset.shape })}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
                    isActive
                      ? "border-[var(--ps-accent)]/40 bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                      : "border-white/10 bg-white/4 text-[var(--ps-text-muted)] hover:bg-white/8"
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Crop */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
              Crop
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 rounded-lg px-2 text-[10px] text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
              onClick={onResetCrop}
            >
              <RotateCcw className="size-3" />
              Reset
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] text-[var(--ps-text-dim)]">
                X
              </label>
              <Input
                type="number"
                value={layer.crop?.x ?? 0}
                onChange={(e) =>
                  onChangeCrop({ x: Number(e.target.value) || 0 })
                }
                className="h-8 rounded-lg border-white/10 bg-black/20 text-xs text-[var(--ps-text)] shadow-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[var(--ps-text-dim)]">
                Y
              </label>
              <Input
                type="number"
                value={layer.crop?.y ?? 0}
                onChange={(e) =>
                  onChangeCrop({ y: Number(e.target.value) || 0 })
                }
                className="h-8 rounded-lg border-white/10 bg-black/20 text-xs text-[var(--ps-text)] shadow-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[var(--ps-text-dim)]">
                Width
              </label>
              <Input
                type="number"
                value={layer.crop?.width ?? Math.round(layer.transform.width)}
                onChange={(e) =>
                  onChangeCrop({ width: Number(e.target.value) || 1 })
                }
                className="h-8 rounded-lg border-white/10 bg-black/20 text-xs text-[var(--ps-text)] shadow-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[var(--ps-text-dim)]">
                Height
              </label>
              <Input
                type="number"
                value={layer.crop?.height ?? Math.round(layer.transform.height)}
                onChange={(e) =>
                  onChangeCrop({ height: Number(e.target.value) || 1 })
                }
                className="h-8 rounded-lg border-white/10 bg-black/20 text-xs text-[var(--ps-text)] shadow-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
