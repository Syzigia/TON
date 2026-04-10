"use client"

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BringToFront,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Italic,
  Minus,
  Plus,
  SendToBack,
  SlidersHorizontal,
  Strikethrough,
  Trash2,
  Underline,
} from "lucide-react"

import { PhotoStudioColorPicker } from "@/components/photo-studio/photo-studio-color-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Toggle } from "@/components/ui/toggle"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioLayer,
  PhotoStudioPreset,
} from "@/types/photo-studio"

type PhotoStudioToolbarProps = {
  activeLayer: PhotoStudioLayer | null
  selectedCount: number
  blendModes: PhotoStudioBlendMode[]
  projectPresets: PhotoStudioPreset[]
  onDeleteSelection: () => void
  onDuplicateSelection: () => void
  onChangeFill: (fill: string) => void
  onChangeStroke: (stroke: string) => void
  onChangeStrokeWidth: (strokeWidth: number) => void
  onChangeBlendMode: (blendMode: PhotoStudioBlendMode) => void
  onChangeOpacity: (opacity: number) => void
  onChangeTextStyle: (patch: {
    text?: string
    fontFamily?: string
    fontSize?: number
    fontWeight?: string
    fontStyle?: string
    textAlign?: "left" | "center" | "right" | "justify"
    lineHeight?: number
    letterSpacing?: number
    fill?: string
    underline?: boolean
    linethrough?: boolean
  }) => void
  onChangeImageAdjustments: (patch: Partial<PhotoStudioAdjustmentStack>) => void
  onChangeImageFilter: (
    filterName: "none" | "mono" | "warm" | "invert" | "soft"
  ) => void
  onChangeImageCrop: (patch: {
    x?: number
    y?: number
    width?: number
    height?: number
  }) => void
  onResetImageCrop: () => void
  onApplyPreset: (presetId: string) => void
  onFlipHorizontal: () => void
  onFlipVertical: () => void
  onBringForward: () => void
  onSendBackward: () => void
  onOpenAdjustments: () => void
}

function ToolbarSep() {
  return <div className="mx-1 h-6 w-px shrink-0 bg-white/8" />
}

function ToolbarBtn({
  label,
  onClick,
  danger,
  children,
}: {
  label: string
  onClick: () => void
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={
            danger
              ? "rounded-lg text-[var(--ps-danger)] hover:bg-[var(--ps-danger-soft)] hover:text-[var(--ps-danger)]"
              : "rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          }
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        className="rounded-lg bg-[var(--ps-panel-strong)] text-[var(--ps-text)]"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

const selectClassName =
  "h-7 rounded-lg border border-white/10 bg-black/20 px-2 text-[11px] text-[var(--ps-text)] outline-none"

export function PhotoStudioToolbar({
  activeLayer,
  selectedCount,
  blendModes,
  onDeleteSelection,
  onDuplicateSelection,
  onChangeFill,
  onChangeStroke,
  onChangeStrokeWidth,
  onChangeBlendMode,
  onChangeOpacity,
  onChangeTextStyle,
  onChangeImageFilter,
  onFlipHorizontal,
  onFlipVertical,
  onBringForward,
  onSendBackward,
  onOpenAdjustments,
}: PhotoStudioToolbarProps) {
  const hasSelection = selectedCount > 0

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-[var(--ps-toolbar-border)] bg-[var(--ps-toolbar)] px-3">
        {!hasSelection && (
          <span className="text-xs text-[var(--ps-text-dim)]">
            Select an element to edit
          </span>
        )}

        {/* ─── TEXT CONTROLS ─── */}
        {activeLayer?.type === "text" && (
          <>
            <select
              value={activeLayer.fontFamily}
              onChange={(e) =>
                onChangeTextStyle({ fontFamily: e.target.value })
              }
              className={selectClassName}
            >
              {[
                "Georgia",
                "Arial",
                "Helvetica",
                "Times New Roman",
                "Courier New",
                "Verdana",
                "Impact",
                "Comic Sans MS",
                "Inter",
                "Roboto",
              ].map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/20 px-1">
              <button
                type="button"
                className="flex size-6 items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]"
                onClick={() =>
                  onChangeTextStyle({
                    fontSize: Math.max(8, (activeLayer.fontSize ?? 16) - 2),
                  })
                }
              >
                <Minus className="size-3" />
              </button>
              <Input
                type="number"
                value={activeLayer.fontSize}
                onChange={(e) =>
                  onChangeTextStyle({
                    fontSize: Math.max(8, Number(e.target.value) || 16),
                  })
                }
                className="h-6 w-10 border-none bg-transparent px-1 text-center text-[11px] text-[var(--ps-text)] shadow-none"
              />
              <button
                type="button"
                className="flex size-6 items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]"
                onClick={() =>
                  onChangeTextStyle({
                    fontSize: (activeLayer.fontSize ?? 16) + 2,
                  })
                }
              >
                <Plus className="size-3" />
              </button>
            </div>

            <div className="flex items-center gap-0.5">
              <Toggle
                size="sm"
                pressed={
                  activeLayer.fontWeight === "700" ||
                  activeLayer.fontWeight === "bold"
                }
                onPressedChange={(pressed) =>
                  onChangeTextStyle({
                    fontWeight: pressed ? "700" : "400",
                  })
                }
                className="size-7 rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)] data-[state=on]:bg-[var(--ps-accent-soft)] data-[state=on]:text-[var(--ps-accent)]"
              >
                <Bold className="size-3.5" />
              </Toggle>
              <Toggle
                size="sm"
                pressed={activeLayer.fontStyle === "italic"}
                onPressedChange={(pressed) =>
                  onChangeTextStyle({
                    fontStyle: pressed ? "italic" : "normal",
                  })
                }
                className="size-7 rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)] data-[state=on]:bg-[var(--ps-accent-soft)] data-[state=on]:text-[var(--ps-accent)]"
              >
                <Italic className="size-3.5" />
              </Toggle>
              <Toggle
                size="sm"
                pressed={activeLayer.underline === true}
                onPressedChange={(pressed) =>
                  onChangeTextStyle({ underline: pressed })
                }
                className="size-7 rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)] data-[state=on]:bg-[var(--ps-accent-soft)] data-[state=on]:text-[var(--ps-accent)]"
              >
                <Underline className="size-3.5" />
              </Toggle>
              <Toggle
                size="sm"
                pressed={activeLayer.linethrough === true}
                onPressedChange={(pressed) =>
                  onChangeTextStyle({ linethrough: pressed })
                }
                className="size-7 rounded-lg text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)] data-[state=on]:bg-[var(--ps-accent-soft)] data-[state=on]:text-[var(--ps-accent)]"
              >
                <Strikethrough className="size-3.5" />
              </Toggle>
            </div>

            <ToolbarSep />

            <div className="flex items-center gap-0.5">
              <ToolbarBtn
                label="Align left"
                onClick={() => onChangeTextStyle({ textAlign: "left" })}
              >
                <AlignLeft className="size-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                label="Align center"
                onClick={() => onChangeTextStyle({ textAlign: "center" })}
              >
                <AlignCenter className="size-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                label="Align right"
                onClick={() => onChangeTextStyle({ textAlign: "right" })}
              >
                <AlignRight className="size-3.5" />
              </ToolbarBtn>
            </div>

            <ToolbarSep />

            <PhotoStudioColorPicker
              value={activeLayer.fill}
              onChange={(color) => onChangeTextStyle({ fill: color })}
              label="Text color"
            />
          </>
        )}

        {/* ─── IMAGE CONTROLS ─── */}
        {activeLayer?.type === "image" && (
          <>
            <select
              value={deriveFilterValue(activeLayer)}
              onChange={(e) =>
                onChangeImageFilter(
                  e.target.value as "none" | "mono" | "warm" | "invert" | "soft"
                )
              }
              className={selectClassName}
            >
              <option value="none">No filter</option>
              <option value="mono">Mono</option>
              <option value="warm">Warm</option>
              <option value="invert">Invert</option>
              <option value="soft">Soft</option>
            </select>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 rounded-lg border border-white/10 bg-white/4 px-2.5 text-[11px] text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
              onClick={onOpenAdjustments}
            >
              <SlidersHorizontal className="size-3.5" />
              Adjustments
            </Button>
          </>
        )}

        {/* ─── SHAPE CONTROLS ─── */}
        {activeLayer?.type === "shape" && (
          <>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-medium text-[var(--ps-text-dim)]">
                Fill
              </span>
              <PhotoStudioColorPicker
                value={activeLayer.fill}
                onChange={onChangeFill}
                label="Fill color"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-medium text-[var(--ps-text-dim)]">
                Stroke
              </span>
              <PhotoStudioColorPicker
                value={activeLayer.stroke ?? "#28353d"}
                onChange={onChangeStroke}
                label="Stroke color"
              />
              <Input
                type="number"
                min={0}
                max={50}
                value={activeLayer.strokeWidth ?? 2}
                onChange={(e) =>
                  onChangeStrokeWidth(Number(e.target.value) || 1)
                }
                className="h-7 w-12 rounded-lg border-white/10 bg-black/20 px-2 text-center text-[11px] text-[var(--ps-text)] shadow-none"
              />
            </div>
          </>
        )}

        {/* ─── UNIVERSAL CONTROLS ─── */}
        {hasSelection && (
          <>
            <ToolbarSep />

            <ToolbarBtn label="Flip horizontal" onClick={onFlipHorizontal}>
              <FlipHorizontal2 className="size-3.5" />
            </ToolbarBtn>
            <ToolbarBtn label="Flip vertical" onClick={onFlipVertical}>
              <FlipVertical2 className="size-3.5" />
            </ToolbarBtn>

            <select
              value={activeLayer?.blendMode ?? "normal"}
              onChange={(e) =>
                onChangeBlendMode(e.target.value as PhotoStudioBlendMode)
              }
              className={selectClassName}
            >
              {blendModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>

            <div className="flex-1" />

            <ToolbarBtn label="Bring forward" onClick={onBringForward}>
              <BringToFront className="size-3.5" />
            </ToolbarBtn>
            <ToolbarBtn label="Send backward" onClick={onSendBackward}>
              <SendToBack className="size-3.5" />
            </ToolbarBtn>

            <div className="flex items-center gap-1.5 px-2">
              <span className="text-[10px] font-medium text-[var(--ps-text-dim)]">
                Opacity
              </span>
              <Slider
                min={0}
                max={100}
                step={1}
                value={[activeLayer?.opacity ?? 100]}
                onValueChange={([v]) => onChangeOpacity(v)}
                className="w-20 [&_[data-slot=slider-range]]:bg-[var(--ps-accent)] [&_[data-slot=slider-thumb]]:size-2.5 [&_[data-slot=slider-thumb]]:rounded-full [&_[data-slot=slider-thumb]]:border-[var(--ps-accent)] [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:rounded-full [&_[data-slot=slider-track]]:bg-white/10"
              />
            </div>

            <ToolbarSep />

            <ToolbarBtn label="Duplicate" onClick={onDuplicateSelection}>
              <Copy className="size-3.5" />
            </ToolbarBtn>
            <ToolbarBtn label="Delete" onClick={onDeleteSelection} danger>
              <Trash2 className="size-3.5" />
            </ToolbarBtn>
          </>
        )}
      </div>
    </TooltipProvider>
  )
}

function deriveFilterValue(
  layer: PhotoStudioLayer | null
): "none" | "mono" | "warm" | "invert" | "soft" {
  if (layer?.type !== "image") return "none"
  if (layer.adjustments.invert) return "invert"
  if (
    layer.adjustments.presetId === "preset-editorial-bw" ||
    layer.adjustments.grayscale
  )
    return "mono"
  if (
    layer.adjustments.presetId === "preset-warm-proof" ||
    layer.adjustments.sepia
  )
    return "warm"
  if (layer.adjustments.presetId === "preset-neutral-soft") return "soft"
  return "none"
}
