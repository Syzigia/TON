"use client"

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BringToFront,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Minus,
  Scissors,
  SendToBack,
  Trash2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioLayer,
  PhotoStudioPreset,
} from "@/types/photo-studio"

function deriveFilterValue(layer: PhotoStudioLayer | null) {
  if (layer?.type !== "image") {
    return "none"
  }

  if (layer.adjustments.invert) {
    return "invert"
  }

  if (
    layer.adjustments.presetId === "preset-editorial-bw" ||
    layer.adjustments.grayscale
  ) {
    return "mono"
  }

  if (
    layer.adjustments.presetId === "preset-warm-proof" ||
    layer.adjustments.sepia
  ) {
    return "warm"
  }

  if (layer.adjustments.presetId === "preset-neutral-soft") {
    return "soft"
  }

  return "none"
}

const fieldClassName =
  "h-9 rounded-xl border-white/10 bg-black/20 px-3 text-xs text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)]"

const selectClassName =
  "h-9 rounded-xl border border-white/10 bg-black/20 px-3 text-xs text-[var(--ps-text)] outline-none"

type PhotoStudioContextToolbarProps = {
  visible: boolean
  activeLayer: PhotoStudioLayer | null
  selectedCount: number
  blendModes: PhotoStudioBlendMode[]
  projectPresets: PhotoStudioPreset[]
  onDelete: () => void
  onDuplicate: () => void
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
    fill?: string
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
}

export function PhotoStudioContextToolbar({
  visible,
  activeLayer,
  selectedCount,
  blendModes,
  projectPresets,
  onDelete,
  onDuplicate,
  onChangeFill,
  onChangeStroke,
  onChangeStrokeWidth,
  onChangeBlendMode,
  onChangeOpacity,
  onChangeTextStyle,
  onChangeImageAdjustments,
  onChangeImageFilter,
  onChangeImageCrop,
  onResetImageCrop,
  onApplyPreset,
  onFlipHorizontal,
  onFlipVertical,
  onBringForward,
  onSendBackward,
}: PhotoStudioContextToolbarProps) {
  if (!visible || !selectedCount) {
    return null
  }

  return (
    <div className="pointer-events-auto absolute top-4 left-1/2 z-20 flex max-w-[min(1080px,calc(100%-32px))] -translate-x-1/2 flex-wrap items-center gap-2 rounded-[24px] border border-white/10 bg-[#0c1417]/92 px-3 py-3 shadow-[0_22px_50px_rgba(0,0,0,0.34)] backdrop-blur-xl">
      <div className="mr-1 flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onBringForward}
        >
          <BringToFront className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onSendBackward}
        >
          <SendToBack className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onFlipHorizontal}
        >
          <FlipHorizontal2 className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onFlipVertical}
        >
          <FlipVertical2 className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onDuplicate}
        >
          <Copy className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-xl text-[var(--ps-danger)] hover:bg-[var(--ps-danger-soft)] hover:text-[var(--ps-danger)]"
          onClick={onDelete}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="mx-1 h-7 w-px bg-white/10" />
      <div className="flex items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
        <span className="px-1 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
          Opacity
        </span>
        <Input
          type="range"
          min={0}
          max={100}
          value={activeLayer?.opacity ?? 100}
          onChange={(event) => onChangeOpacity(Number(event.target.value))}
          className="w-24 border-none bg-transparent px-0"
        />
      </div>
      <select
        value={activeLayer?.blendMode ?? "normal"}
        onChange={(event) =>
          onChangeBlendMode(event.target.value as PhotoStudioBlendMode)
        }
        className={selectClassName}
      >
        {blendModes.map((blendMode) => (
          <option key={blendMode} value={blendMode}>
            {blendMode}
          </option>
        ))}
      </select>

      {activeLayer?.type === "shape" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
          <Input
            value={activeLayer.fill}
            onChange={(event) => onChangeFill(event.target.value)}
            className={cn(fieldClassName, "w-24")}
          />
          <Input
            value={activeLayer.stroke ?? "#28353d"}
            onChange={(event) => onChangeStroke(event.target.value)}
            className={cn(fieldClassName, "w-24")}
          />
          <Input
            type="number"
            value={activeLayer.strokeWidth ?? 2}
            onChange={(event) =>
              onChangeStrokeWidth(Number(event.target.value) || 1)
            }
            className={cn(fieldClassName, "w-[4.5rem]")}
          />
        </div>
      ) : null}

      {activeLayer?.type === "text" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
          <Input
            value={activeLayer.text}
            onChange={(event) =>
              onChangeTextStyle({ text: event.target.value })
            }
            className={cn(fieldClassName, "w-40")}
          />
          <Input
            type="number"
            value={activeLayer.fontSize}
            onChange={(event) =>
              onChangeTextStyle({ fontSize: Number(event.target.value) || 16 })
            }
            className={cn(fieldClassName, "w-[4.5rem]")}
          />
          <Input
            value={activeLayer.fontFamily}
            onChange={(event) =>
              onChangeTextStyle({ fontFamily: event.target.value })
            }
            className={cn(fieldClassName, "w-28")}
          />
          <Input
            value={activeLayer.fill}
            onChange={(event) =>
              onChangeTextStyle({ fill: event.target.value })
            }
            className={cn(fieldClassName, "w-24")}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
            onClick={() => onChangeTextStyle({ textAlign: "left" })}
          >
            <AlignLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
            onClick={() => onChangeTextStyle({ textAlign: "center" })}
          >
            <AlignCenter className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
            onClick={() => onChangeTextStyle({ textAlign: "right" })}
          >
            <AlignRight className="size-4" />
          </Button>
        </div>
      ) : null}

      {activeLayer?.type === "image" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
          <select
            value={deriveFilterValue(activeLayer)}
            onChange={(event) =>
              onChangeImageFilter(
                event.target.value as
                  | "none"
                  | "mono"
                  | "warm"
                  | "invert"
                  | "soft"
              )
            }
            className={selectClassName}
          >
            <option value="none">Filter</option>
            <option value="mono">Mono</option>
            <option value="warm">Warm</option>
            <option value="invert">Invert</option>
            <option value="soft">Soft</option>
          </select>
          <select
            value={activeLayer.adjustments.presetId ?? ""}
            onChange={(event) => {
              if (!event.target.value) {
                onChangeImageFilter("none")
                return
              }

              onApplyPreset(event.target.value)
            }}
            className={selectClassName}
          >
            <option value="">Preset</option>
            {projectPresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          <Input
            type="range"
            min={-100}
            max={100}
            value={activeLayer.adjustments.brightness}
            onChange={(event) =>
              onChangeImageAdjustments({
                brightness: Number(event.target.value),
              })
            }
            className="w-20 border-none bg-transparent px-0"
          />
          <Input
            type="range"
            min={-100}
            max={100}
            value={activeLayer.adjustments.contrast}
            onChange={(event) =>
              onChangeImageAdjustments({ contrast: Number(event.target.value) })
            }
            className="w-20 border-none bg-transparent px-0"
          />
          <Input
            type="range"
            min={-100}
            max={100}
            value={activeLayer.adjustments.saturation}
            onChange={(event) =>
              onChangeImageAdjustments({
                saturation: Number(event.target.value),
              })
            }
            className="w-20 border-none bg-transparent px-0"
          />
          <Input
            type="range"
            min={0}
            max={100}
            value={activeLayer.adjustments.blur}
            onChange={(event) =>
              onChangeImageAdjustments({ blur: Number(event.target.value) })
            }
            className="w-20 border-none bg-transparent px-0"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-xl border border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
            onClick={() =>
              onChangeImageAdjustments({
                grayscale: !activeLayer.adjustments.grayscale,
                presetId: null,
              })
            }
          >
            <Minus className="size-4" />
            Mono
          </Button>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-[var(--ps-text-muted)]">
              <Scissors className="size-4" />
              Crop
            </summary>
            <div className="mt-2 flex items-center gap-1 rounded-xl border border-white/10 bg-black/20 px-2 py-2">
              <Input
                type="number"
                value={activeLayer.crop?.x ?? 0}
                onChange={(event) =>
                  onChangeImageCrop({ x: Number(event.target.value) || 0 })
                }
                className="h-8 w-14 border-none bg-transparent px-1 shadow-none"
              />
              <Input
                type="number"
                value={activeLayer.crop?.y ?? 0}
                onChange={(event) =>
                  onChangeImageCrop({ y: Number(event.target.value) || 0 })
                }
                className="h-8 w-14 border-none bg-transparent px-1 shadow-none"
              />
              <Input
                type="number"
                value={
                  activeLayer.crop?.width ??
                  Math.round(activeLayer.transform.width)
                }
                onChange={(event) =>
                  onChangeImageCrop({ width: Number(event.target.value) || 1 })
                }
                className="h-8 w-14 border-none bg-transparent px-1 shadow-none"
              />
              <Input
                type="number"
                value={
                  activeLayer.crop?.height ??
                  Math.round(activeLayer.transform.height)
                }
                onChange={(event) =>
                  onChangeImageCrop({ height: Number(event.target.value) || 1 })
                }
                className="h-8 w-14 border-none bg-transparent px-1 shadow-none"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-xl text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
                onClick={onResetImageCrop}
              >
                Reset
              </Button>
            </div>
          </details>
        </div>
      ) : null}
    </div>
  )
}
