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
  SendToBack,
  SlidersHorizontal,
  Trash2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { PhotoStudioColorField } from "@/components/photo-studio/photo-studio-color-picker"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioLayer,
  PhotoStudioPreset,
} from "@/types/photo-studio"

const TEXT_FONT_FAMILIES = [
  "Arial",
  "Helvetica Neue",
  "Verdana",
  "Trebuchet MS",
  "Tahoma",
  "Georgia",
  "Palatino Linotype",
  "Times New Roman",
  "Garamond",
  "Courier New",
  "Lucida Console",
  "Impact",
] as const

const TEXT_FONT_SIZES = [
  12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 72, 84, 96,
] as const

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

function getTextFontSizeOptions(currentSize: number) {
  return Array.from(new Set([...TEXT_FONT_SIZES, currentSize])).sort(
    (left, right) => left - right
  )
}

function getTextFontFamilyOptions(currentFamily: string) {
  return Array.from(new Set([...TEXT_FONT_FAMILIES, currentFamily]))
}

const fieldClassName =
  "h-9 rounded-xl border-white/10 bg-black/20 px-3 text-xs text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)]"

const toolbarShellClassName =
  "pointer-events-auto flex max-w-[min(1080px,calc(100%-32px))] flex-wrap items-center gap-2 rounded-[24px] border border-white/10 bg-[#0c1417]/92 px-3 py-3 shadow-[0_22px_50px_rgba(0,0,0,0.34)] backdrop-blur-xl"

type PhotoStudioContextToolbarProps = {
  visible: boolean
  anchor: { left: number; top: number } | null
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
  onApplyPreset: (presetId: string) => void
  onFlipHorizontal: () => void
  onFlipVertical: () => void
  onBringForward: () => void
  onSendBackward: () => void
  onOpenAdjustments: () => void
}

function ToolbarActions({
  onBringForward,
  onSendBackward,
  onFlipHorizontal,
  onFlipVertical,
  onDuplicate,
  onDelete,
}: Pick<
  PhotoStudioContextToolbarProps,
  | "onBringForward"
  | "onSendBackward"
  | "onFlipHorizontal"
  | "onFlipVertical"
  | "onDuplicate"
  | "onDelete"
>) {
  return (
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
  )
}

function BlendModeSelect({
  value,
  blendModes,
  onChange,
}: {
  value: PhotoStudioBlendMode
  blendModes: PhotoStudioBlendMode[]
  onChange: (blendMode: PhotoStudioBlendMode) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-[10rem]">
        <SelectValue placeholder="Blend mode" />
      </SelectTrigger>
      <SelectContent>
        {blendModes.map((blendMode) => (
          <SelectItem key={blendMode} value={blendMode}>
            {blendMode}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function OpacityControl({
  opacity,
  onChangeOpacity,
}: {
  opacity: number
  onChangeOpacity: (opacity: number) => void
}) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
      <span className="px-1 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
        Opacity
      </span>
      <Input
        type="range"
        min={0}
        max={100}
        value={opacity}
        onChange={(event) => onChangeOpacity(Number(event.target.value))}
        className="w-24 border-none bg-transparent px-0"
      />
    </div>
  )
}

function AdjustmentSlider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex min-w-[6.25rem] flex-col gap-1">
      <span className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ps-text-dim)] uppercase">
        {label}
      </span>
      <Input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-24 border-none bg-transparent px-0"
      />
    </div>
  )
}

function ImageToolbarCard({
  activeLayer,
  blendModes,
  projectPresets,
  onDelete,
  onDuplicate,
  onChangeBlendMode,
  onChangeOpacity,
  onChangeImageAdjustments,
  onChangeImageFilter,
  onApplyPreset,
  onFlipHorizontal,
  onFlipVertical,
  onBringForward,
  onSendBackward,
  onOpenAdjustments,
}: Omit<PhotoStudioContextToolbarProps, "visible" | "anchor" | "onChangeFill" | "onChangeStroke" | "onChangeStrokeWidth" | "onChangeTextStyle" | "selectedCount">) {
  if (activeLayer?.type !== "image") {
    return null
  }

  return (
    <div className="w-[min(860px,calc(100vw-64px))] space-y-3 rounded-[28px] border border-white/10 bg-[#11191c]/96 p-3 shadow-[0_22px_50px_rgba(0,0,0,0.34)] backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarActions
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onFlipHorizontal={onFlipHorizontal}
          onFlipVertical={onFlipVertical}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
        <div className="mx-1 h-7 w-px bg-white/10" />
        <OpacityControl
          opacity={activeLayer.opacity}
          onChangeOpacity={onChangeOpacity}
        />
        <BlendModeSelect
          value={activeLayer.blendMode}
          blendModes={blendModes}
          onChange={onChangeBlendMode}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-[24px] border border-white/8 bg-white/4 px-3 py-3">
        <Select
          value={deriveFilterValue(activeLayer)}
          onValueChange={(value) =>
            onChangeImageFilter(
              value as "none" | "mono" | "warm" | "invert" | "soft"
            )
          }
        >
          <SelectTrigger className="w-[11rem]">
            <SelectValue placeholder="Filter" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Filter</SelectItem>
            <SelectItem value="mono">Mono</SelectItem>
            <SelectItem value="warm">Warm</SelectItem>
            <SelectItem value="invert">Invert</SelectItem>
            <SelectItem value="soft">Soft</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={activeLayer.adjustments.presetId ?? "__none__"}
          onValueChange={(value) => {
            if (value === "__none__") {
              onChangeImageFilter("none")
              return
            }

            onApplyPreset(value)
          }}
        >
          <SelectTrigger className="w-[13rem]">
            <SelectValue placeholder="Preset" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Preset</SelectItem>
            {projectPresets.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                {preset.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <AdjustmentSlider
          label="Brightness"
          min={-100}
          max={100}
          value={activeLayer.adjustments.brightness}
          onChange={(value) =>
            onChangeImageAdjustments({
              brightness: value,
            })
          }
        />
        <AdjustmentSlider
          label="Contrast"
          min={-100}
          max={100}
          value={activeLayer.adjustments.contrast}
          onChange={(value) => onChangeImageAdjustments({ contrast: value })}
        />
        <AdjustmentSlider
          label="Saturation"
          min={-100}
          max={100}
          value={activeLayer.adjustments.saturation}
          onChange={(value) =>
            onChangeImageAdjustments({
              saturation: value,
            })
          }
        />
        <AdjustmentSlider
          label="Blur"
          min={0}
          max={100}
          value={activeLayer.adjustments.blur}
          onChange={(value) => onChangeImageAdjustments({ blur: value })}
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

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-xl border border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
          onClick={onOpenAdjustments}
        >
          <SlidersHorizontal className="size-4" />
          Adjustments
        </Button>
      </div>
    </div>
  )
}

export function PhotoStudioContextToolbar({
  visible,
  anchor,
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
  onApplyPreset,
  onFlipHorizontal,
  onFlipVertical,
  onBringForward,
  onSendBackward,
  onOpenAdjustments,
}: PhotoStudioContextToolbarProps) {
  const isSingleImageSelection =
    activeLayer?.type === "image" && selectedCount === 1

  if (!visible || !selectedCount) {
    return null
  }

  if (isSingleImageSelection && activeLayer?.type === "image") {
    return (
      <div className="pointer-events-none absolute inset-0 z-20">
        <div
          className="absolute"
          style={{
            left: anchor?.left ?? 160,
            top: anchor?.top ?? 28,
            transform: "translate(-50%, -100%)",
          }}
        >
          <Popover key={activeLayer.id}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="pointer-events-auto rounded-full border border-white/12 bg-[#0d1519] px-3 text-[var(--ps-text)] shadow-[0_14px_30px_rgba(0,0,0,0.3)] backdrop-blur-xl hover:bg-[#121c21] hover:text-[var(--ps-text)]"
              >
                <SlidersHorizontal className="size-4" />
                Edit Image
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="center"
              sideOffset={14}
              className="w-auto border-none bg-transparent p-0 shadow-none"
            >
              <ImageToolbarCard
                activeLayer={activeLayer}
                blendModes={blendModes}
                projectPresets={projectPresets}
                onDelete={onDelete}
                onDuplicate={onDuplicate}
                onChangeBlendMode={onChangeBlendMode}
                onChangeOpacity={onChangeOpacity}
                onChangeImageAdjustments={onChangeImageAdjustments}
                onChangeImageFilter={onChangeImageFilter}
                onApplyPreset={onApplyPreset}
                onFlipHorizontal={onFlipHorizontal}
                onFlipVertical={onFlipVertical}
                onBringForward={onBringForward}
                onSendBackward={onSendBackward}
                onOpenAdjustments={onOpenAdjustments}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>
    )
  }

  return (
    <div className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2">
      <div className={toolbarShellClassName}>
        <ToolbarActions
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onFlipHorizontal={onFlipHorizontal}
          onFlipVertical={onFlipVertical}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
        <div className="mx-1 h-7 w-px bg-white/10" />
        <OpacityControl
          opacity={activeLayer?.opacity ?? 100}
          onChangeOpacity={onChangeOpacity}
        />
        <BlendModeSelect
          value={activeLayer?.blendMode ?? "normal"}
          blendModes={blendModes}
          onChange={onChangeBlendMode}
        />

        {activeLayer?.type === "shape" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-white/4 px-2 py-2">
            <PhotoStudioColorField
              value={activeLayer.fill}
              onChange={onChangeFill}
              label="Fill color"
              inputClassName={cn(fieldClassName, "w-24")}
            />
            <PhotoStudioColorField
              value={activeLayer.stroke ?? "#28353d"}
              onChange={onChangeStroke}
              label="Stroke color"
              inputClassName={cn(fieldClassName, "w-24")}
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
            <Select
              value={String(activeLayer.fontSize)}
              onValueChange={(value) =>
                onChangeTextStyle({ fontSize: Number(value) || 16 })
              }
            >
              <SelectTrigger className="w-[5.5rem]">
                <SelectValue placeholder="Size" />
              </SelectTrigger>
              <SelectContent>
                {getTextFontSizeOptions(activeLayer.fontSize).map((fontSize) => (
                  <SelectItem key={fontSize} value={String(fontSize)}>
                    {fontSize}px
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={activeLayer.fontFamily}
              onValueChange={(value) =>
                onChangeTextStyle({ fontFamily: value })
              }
            >
              <SelectTrigger className="w-[11rem]">
                <SelectValue placeholder="Font" />
              </SelectTrigger>
              <SelectContent>
                {getTextFontFamilyOptions(activeLayer.fontFamily).map(
                  (fontFamily) => (
                    <SelectItem key={fontFamily} value={fontFamily}>
                      <span style={{ fontFamily }}>{fontFamily}</span>
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
            <PhotoStudioColorField
              value={activeLayer.fill}
              onChange={(color) => onChangeTextStyle({ fill: color })}
              label="Text color"
              inputClassName={cn(fieldClassName, "w-24")}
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
      </div>
    </div>
  )
}
