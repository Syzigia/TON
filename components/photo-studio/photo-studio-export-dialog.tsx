"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type PhotoStudioExportDialogProps = {
  open: boolean
  format: "png" | "jpeg" | "pdf"
  quality: number
  pixelRatio: number
  fileName: string
  canExportSelection: boolean
  onOpenChange: (open: boolean) => void
  onFormatChange: (format: "png" | "jpeg" | "pdf") => void
  onQualityChange: (quality: number) => void
  onPixelRatioChange: (pixelRatio: number) => void
  onFileNameChange: (value: string) => void
  onExportSelection: () => void
  onExportDocument: () => void
}

export function PhotoStudioExportDialog({
  open,
  format,
  quality,
  pixelRatio,
  fileName,
  canExportSelection,
  onOpenChange,
  onFormatChange,
  onQualityChange,
  onPixelRatioChange,
  onFileNameChange,
  onExportSelection,
  onExportDocument,
}: PhotoStudioExportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-[#0e1418] text-[#edf5f7] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-[-0.02em]">
            Export
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <Input
            value={fileName}
            onChange={(event) => onFileNameChange(event.target.value)}
            className="border-white/10 bg-[#0c1215] text-[#eef7f8]"
          />
          <select
            value={format}
            onChange={(event) =>
              onFormatChange(event.target.value as "png" | "jpeg" | "pdf")
            }
            className="h-9 border border-white/10 bg-[#0c1215] px-3 text-xs text-[#eef7f8]"
          >
            <option value="png">PNG</option>
            <option value="jpeg">JPEG</option>
            <option value="pdf">PDF</option>
          </select>
          {format !== "pdf" ? (
            <Input
              type="range"
              min={30}
              max={100}
              value={quality}
              onChange={(event) => onQualityChange(Number(event.target.value))}
              className="border-none bg-transparent px-0"
            />
          ) : null}
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((ratio) => (
              <button
                key={ratio}
                type="button"
                className={cn(
                  "border px-2 py-2 text-xs transition",
                  pixelRatio === ratio
                    ? "border-[#1aa99d]/45 bg-[#103137] text-[#d5fff8]"
                    : "border-white/10 bg-[#10171b] text-[#d7e5e8] hover:bg-[#182126]"
                )}
                onClick={() => onPixelRatioChange(ratio)}
              >
                {ratio}x
              </button>
            ))}
          </div>

          <p className="text-xs text-[#90a8ad]">
            PNG/JPEG export downloads one file per page. PDF export bundles all
            pages into one high-quality PDF and downloads it automatically.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="border-white/10 bg-[#10171b] text-[#d7e5e8] hover:bg-[#182126]"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-white/10 bg-[#10171b] text-[#d7e5e8] hover:bg-[#182126]"
              disabled={!canExportSelection}
              onClick={onExportSelection}
            >
              Export Selected Layer
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-[#1aa99d]/35 bg-[#0f3035] text-[#cafaf3] hover:bg-[#12373d]"
              onClick={onExportDocument}
            >
              Export
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
