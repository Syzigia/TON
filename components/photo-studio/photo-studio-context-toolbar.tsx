"use client"

import {
  BringToFront,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Minus,
  SendToBack,
  SlidersHorizontal,
  Trash2,
  Layers,
  Lock,
  Undo2,
  Redo2,
  Crop,
  Eraser,
  Wand2,
  SquareDashedMousePointer,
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

const FadingCheckerboardIcon = ({
  className,
  ...props
}: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    stroke="none"
    className={className}
    {...props}
  >
    {/* Outline */}
    <rect
      x="3"
      y="3"
      width="18"
      height="18"
      rx="2"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />

    {/* Grid / Checkerboard elements with fading opacity */}
    <rect x="3" y="3" width="6" height="6" opacity="1.0" rx="1" />
    <rect x="15" y="3" width="6" height="6" opacity="0.8" rx="1" />
    <rect x="9" y="9" width="6" height="6" opacity="0.6" rx="1" />
    <rect x="3" y="15" width="6" height="6" opacity="0.4" rx="1" />
    <rect x="15" y="15" width="6" height="6" opacity="0.2" rx="1" />
  </svg>
)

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

function getTextFontSizeOptions(currentSize: number) {
  return Array.from(new Set([...TEXT_FONT_SIZES, currentSize])).sort(
    (left, right) => left - right
  )
}

function getTextFontFamilyOptions(currentFamily: string) {
  return Array.from(new Set([...TEXT_FONT_FAMILIES, currentFamily]))
}

type PhotoStudioContextToolbarProps = {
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
    lineHeight?: number
    letterSpacing?: number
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
  isCropping: boolean
  onStartCrop: () => void
  onCancelCrop: () => void
  onApplyCrop: () => void
  onConvertToFrame: () => void
  onClearFrame: () => void
  isEditingFrameImage: boolean
  onStartFrameImageEdit: () => void
  onCancelFrameImageEdit: () => void
  onApplyFrameImageEdit: () => void
}

function OpacityControl({
  opacity,
  onChangeOpacity,
}: {
  opacity: number
  onChangeOpacity: (opacity: number) => void
}) {
  return (
    <div className="flex w-48 flex-col gap-2 p-2">
      <div className="flex items-center justify-between text-xs text-[#555]">
        <span>Opacity</span>
        <span>{Math.round(opacity)}%</span>
      </div>
      <Input
        type="range"
        min={0}
        max={100}
        value={opacity}
        onChange={(event) => onChangeOpacity(Number(event.target.value))}
        className="w-full border-none px-0"
      />
    </div>
  )
}

export function PhotoStudioContextToolbar({
  activeLayer,
  selectedCount,
  onDelete,
  onDuplicate,
  onChangeFill,
  onChangeStroke,
  onChangeStrokeWidth,
  onChangeOpacity,
  onChangeTextStyle,
  onBringForward,
  onSendBackward,
  onOpenAdjustments,
  isCropping,
  onStartCrop,
  onCancelCrop,
  onApplyCrop,
  onConvertToFrame,
  onClearFrame,
  isEditingFrameImage,
  onStartFrameImageEdit,
  onCancelFrameImageEdit,
  onApplyFrameImageEdit,
}: PhotoStudioContextToolbarProps) {
  const isClosedShape =
    activeLayer?.type === "shape" && activeLayer.shape !== "line"
  const canConvertToFrame =
    activeLayer?.type === "shape" &&
    activeLayer.shape !== "line" &&
    (activeLayer.shape !== "freehand" ||
      /(^|[\s,])z\s*$/i.test(activeLayer.path ?? ""))
  const isFrameSelected = activeLayer?.type === "frame"
  const frameHasImage = Boolean(
    isFrameSelected &&
    (activeLayer.workspacePath ||
      (activeLayer.sourceUrl && activeLayer.sourceUrl.trim().length > 0))
  )

  return (
    <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--ps-border)] bg-[var(--ps-chrome)] px-4">
      {isCropping ? (
        <>
          <div className="flex items-center gap-2 text-[var(--ps-text)]">
            <span className="text-sm font-medium">Crop Image</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancelCrop}
              className="text-[var(--ps-text)] hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={onApplyCrop}
              className="bg-[var(--ps-accent)] text-black hover:brightness-110"
            >
              Apply Crop
            </Button>
          </div>
        </>
      ) : isEditingFrameImage ? (
        <>
          <div className="flex items-center gap-2 text-[var(--ps-text)]">
            <span className="text-sm font-medium">Edit Frame Image</span>
            <span className="text-xs text-[var(--ps-text-muted)]">
              Drag to move, wheel to zoom
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancelFrameImageEdit}
              className="text-[var(--ps-text)] hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={onApplyFrameImageEdit}
              className="bg-[var(--ps-accent)] text-black hover:brightness-110"
            >
              Apply
            </Button>
          </div>
        </>
      ) : (
        <>
          {/* Left side tools */}
          <div className="flex items-center gap-2 text-[var(--ps-text)]">
            {!activeLayer && (
              <span className="text-sm text-[var(--ps-text-muted)]">
                No elements selected
              </span>
            )}

            {/* Text Tools */}
            {activeLayer?.type === "text" && (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                <Select
                  value={activeLayer.fontFamily}
                  onValueChange={(value) =>
                    onChangeTextStyle({ fontFamily: value })
                  }
                >
                  <SelectTrigger className="h-8 w-[10rem] border-none bg-transparent text-sm text-[var(--ps-text)] shadow-none hover:bg-white/5 focus:ring-0">
                    <SelectValue placeholder="Font" />
                  </SelectTrigger>
                  <SelectContent className="border-[var(--ps-border)] bg-[var(--ps-panel)] text-[var(--ps-text)]">
                    {getTextFontFamilyOptions(activeLayer.fontFamily).map(
                      (fontFamily) => (
                        <SelectItem
                          key={fontFamily}
                          value={fontFamily}
                          className="hover:bg-white/10"
                        >
                          <span style={{ fontFamily }}>{fontFamily}</span>
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                <div className="h-4 w-px bg-[var(--ps-border)]" />
                <Select
                  value={String(activeLayer.fontSize)}
                  onValueChange={(value) =>
                    onChangeTextStyle({ fontSize: Number(value) || 16 })
                  }
                >
                  <SelectTrigger className="h-8 w-[4rem] border-none bg-transparent text-sm text-[var(--ps-text)] shadow-none hover:bg-white/5 focus:ring-0">
                    <SelectValue placeholder="Size" />
                  </SelectTrigger>
                  <SelectContent className="border-[var(--ps-border)] bg-[var(--ps-panel)] text-[var(--ps-text)]">
                    {getTextFontSizeOptions(activeLayer.fontSize).map(
                      (fontSize) => (
                        <SelectItem
                          key={fontSize}
                          value={String(fontSize)}
                          className="hover:bg-white/10"
                        >
                          {fontSize}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                <div className="h-4 w-px bg-[var(--ps-border)]" />
                <div className="flex items-center gap-0.5 rounded-md bg-black/20 p-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChangeTextStyle({ textAlign: "left" })}
                    className={cn(
                      "size-7 rounded-sm text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]",
                      activeLayer.textAlign === "left" &&
                        "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                    )}
                    title="Align left"
                  >
                    <AlignLeft className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChangeTextStyle({ textAlign: "center" })}
                    className={cn(
                      "size-7 rounded-sm text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]",
                      activeLayer.textAlign === "center" &&
                        "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                    )}
                    title="Align center"
                  >
                    <AlignCenter className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChangeTextStyle({ textAlign: "right" })}
                    className={cn(
                      "size-7 rounded-sm text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]",
                      activeLayer.textAlign === "right" &&
                        "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                    )}
                    title="Align right"
                  >
                    <AlignRight className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChangeTextStyle({ textAlign: "justify" })}
                    className={cn(
                      "size-7 rounded-sm text-[var(--ps-text-muted)] hover:bg-white/10 hover:text-[var(--ps-text)]",
                      activeLayer.textAlign === "justify" &&
                        "bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]"
                    )}
                    title="Justify"
                  >
                    <AlignJustify className="size-3.5" />
                  </Button>
                </div>
                <div className="h-4 w-px bg-[var(--ps-border)]" />
                <div className="flex items-center gap-1">
                  <span className="px-1 text-[10px] tracking-wide text-[var(--ps-text-dim)] uppercase">
                    LH
                  </span>
                  <Input
                    type="number"
                    min={0.6}
                    max={3}
                    step={0.05}
                    value={Number((activeLayer.lineHeight ?? 1.16).toFixed(2))}
                    onChange={(event) =>
                      onChangeTextStyle({
                        lineHeight: Number(event.target.value) || 1.16,
                      })
                    }
                    className="h-8 w-16 border-none bg-transparent px-1 text-xs text-[var(--ps-text)] shadow-none hover:bg-white/5 focus-visible:ring-0"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <span className="px-1 text-[10px] tracking-wide text-[var(--ps-text-dim)] uppercase">
                    LS
                  </span>
                  <Input
                    type="number"
                    min={-400}
                    max={1200}
                    step={5}
                    value={Math.round(activeLayer.letterSpacing ?? 0)}
                    onChange={(event) =>
                      onChangeTextStyle({
                        letterSpacing: Number(event.target.value) || 0,
                      })
                    }
                    className="h-8 w-16 border-none bg-transparent px-1 text-xs text-[var(--ps-text)] shadow-none hover:bg-white/5 focus-visible:ring-0"
                  />
                </div>
                <div className="h-4 w-px bg-[var(--ps-border)]" />
                <PhotoStudioColorField
                  value={activeLayer.fill}
                  onChange={(color) => onChangeTextStyle({ fill: color })}
                  label="Text color"
                  inputClassName="h-8 w-16 border-none bg-transparent px-1 hover:bg-white/5 shadow-none text-[var(--ps-text)]"
                />
              </div>
            )}

            {/* Shape Tools */}
            {activeLayer?.type === "shape" && (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                {isClosedShape ? (
                  <>
                    <PhotoStudioColorField
                      value={activeLayer.fill}
                      onChange={onChangeFill}
                      label="Fill color"
                      allowTransparent
                      inputClassName="h-8 w-20 border-none bg-transparent px-1 hover:bg-white/5 shadow-none text-[var(--ps-text)]"
                    />
                    <div className="h-4 w-px bg-[var(--ps-border)]" />
                  </>
                ) : null}
                <PhotoStudioColorField
                  value={activeLayer.stroke ?? "#000000"}
                  onChange={onChangeStroke}
                  label="Stroke color"
                  inputClassName="h-8 w-16 border-none bg-transparent px-1 hover:bg-white/5 shadow-none text-[var(--ps-text)]"
                />
                <div className="h-4 w-px bg-[var(--ps-border)]" />
                <Input
                  type="number"
                  value={activeLayer.strokeWidth ?? 2}
                  onChange={(event) =>
                    onChangeStrokeWidth(Number(event.target.value) || 1)
                  }
                  className="h-8 w-16 border-none bg-transparent px-2 text-sm text-[var(--ps-text)] shadow-none hover:bg-white/5 focus-visible:ring-0"
                />
              </div>
            )}

            {canConvertToFrame ? (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-md text-sm font-normal text-[var(--ps-text)] hover:bg-white/5"
                  onClick={onConvertToFrame}
                >
                  <SquareDashedMousePointer className="mr-2 size-4" />
                  Convert To Frame
                </Button>
              </div>
            ) : null}

            {activeLayer?.type === "image" &&
            activeLayer.workspacePath.toLowerCase().endsWith(".svg") ? (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                <PhotoStudioColorField
                  value={activeLayer.tintColor ?? "#111111"}
                  onChange={onChangeFill}
                  label="Icon color"
                  inputClassName="h-8 w-16 border-none bg-transparent px-1 hover:bg-white/5 shadow-none text-[var(--ps-text)]"
                />
              </div>
            ) : null}
            {/* Image Tools */}
            {activeLayer?.type === "image" &&
            !activeLayer.workspacePath.toLowerCase().endsWith(".svg") ? (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-md text-sm font-normal text-[var(--ps-text)] hover:bg-white/5"
                  onClick={onOpenAdjustments}
                >
                  Edit
                </Button>
                <div className="mx-1 h-4 w-px bg-[var(--ps-border)]" />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-md text-sm font-normal text-[var(--ps-text-muted)] hover:bg-white/5"
                  disabled
                >
                  <Wand2 className="mr-2 size-4 opacity-70" />
                  Remove BG
                </Button>
                <div className="mx-1 h-4 w-px bg-[var(--ps-border)]" />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-md text-sm font-normal text-[var(--ps-text-muted)] hover:bg-white/5"
                  disabled
                >
                  <Eraser className="mr-2 size-4 opacity-70" />
                  Eraser
                </Button>
                <div className="mx-1 h-4 w-px bg-[var(--ps-border)]" />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-md text-sm font-normal text-[var(--ps-text)] hover:bg-white/5"
                  onClick={onStartCrop}
                >
                  <Crop className="mr-2 size-4" />
                  Crop
                </Button>
              </div>
            ) : null}

            {isFrameSelected ? (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-white/5 px-2 py-1">
                <span className="px-2 text-xs text-[var(--ps-text-muted)]">
                  {frameHasImage
                    ? "Frame selected"
                    : "Select a photo to fill this frame"}
                </span>
                {frameHasImage ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 rounded-md text-sm font-normal text-[var(--ps-text)] hover:bg-white/5"
                      onClick={onStartFrameImageEdit}
                    >
                      Edit Image
                    </Button>
                    <div className="mx-1 h-4 w-px bg-[var(--ps-border)]" />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 rounded-md text-sm font-normal text-[var(--ps-text)] hover:bg-white/5"
                      onClick={onClearFrame}
                    >
                      Clear Frame
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Right side tools */}
          {activeLayer && (
            <div className="flex items-center gap-1">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1.5 rounded-md text-sm font-normal text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                  >
                    <Layers className="size-4" />
                    Position
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="flex w-auto flex-col gap-1 border border-[var(--ps-border)] bg-[var(--ps-panel)] p-2 shadow-lg"
                  side="bottom"
                  align="center"
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-start gap-2 text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                    onClick={onBringForward}
                  >
                    <BringToFront className="size-4" /> Bring Forward
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-start gap-2 text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                    onClick={onSendBackward}
                  >
                    <SendToBack className="size-4" /> Send Backward
                  </Button>
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 rounded-md text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                    title="Transparency"
                  >
                    <FadingCheckerboardIcon className="size-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto border border-[var(--ps-border)] bg-[var(--ps-panel)] p-2 text-[var(--ps-text)] shadow-lg"
                  side="bottom"
                  align="center"
                >
                  <OpacityControl
                    opacity={activeLayer?.opacity ?? 100}
                    onChangeOpacity={onChangeOpacity}
                  />
                </PopoverContent>
              </Popover>

              <div className="mx-2 h-5 w-px bg-[var(--ps-border)]" />

              <Button
                variant="ghost"
                size="icon-sm"
                className="size-8 rounded-md text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                onClick={onDuplicate}
                title="Duplicate"
              >
                <Copy className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-8 rounded-md text-[var(--ps-text-muted)] hover:bg-white/5 hover:text-[var(--ps-text)]"
                title="Lock"
              >
                <Lock className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-8 rounded-md text-[var(--ps-danger)] hover:bg-[var(--ps-danger-soft)]"
                onClick={onDelete}
                title="Delete"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
