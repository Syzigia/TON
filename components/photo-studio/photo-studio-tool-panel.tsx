"use client"

import { PanelLeftClose, PanelLeftOpen } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PhotoStudioImageAdjustmentsPanel } from "@/components/photo-studio/photo-studio-image-adjustments-panel"
import { PhotoStudioAiPanel } from "@/components/photo-studio/panels/photo-studio-ai-panel"
import { PhotoStudioDrawPanel } from "@/components/photo-studio/panels/photo-studio-draw-panel"
import { PhotoStudioLayersPanel } from "@/components/photo-studio/panels/photo-studio-layers-panel"
import { PhotoStudioSettingsPanel } from "@/components/photo-studio/panels/photo-studio-settings-panel"
import { PhotoStudioShapesPanel } from "@/components/photo-studio/panels/photo-studio-shapes-panel"
import { PhotoStudioTextPanel } from "@/components/photo-studio/panels/photo-studio-text-panel"
import { PhotoStudioWorkspacePanel } from "@/components/photo-studio/panels/photo-studio-workspace-panel"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioImageLayer,
  PhotoStudioLayer,
  PhotoStudioPanel,
  PhotoStudioPreset,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioToolPanelProps = {
  projectId: string
  activePanel: PhotoStudioPanel
  isCollapsed: boolean
  onToggleCollapsed: () => void
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  onAddImage: (file: ProjectFileWithUrls) => void
  onAddText: (preset?: {
    text?: string
    width?: number
    fill?: string
    fontFamily?: string
    fontSize?: number
    fontWeight?: string
    fontStyle?: string
  }) => void
  onAddShape: (
    kind:
      | "rect"
      | "circle"
      | "ellipse"
      | "triangle"
      | "line"
      | "diamond"
      | "rounded-rect"
      | "inverse-triangle"
  ) => void
  canvasWidth: number
  canvasHeight: number
  canvasBackground: string
  onCanvasWidthChange: (value: number) => void
  onCanvasHeightChange: (value: number) => void
  onCanvasBackgroundChange: (value: string) => void
  layers: PhotoStudioLayer[]
  selectedLayerIds: string[]
  onSelectLayer: (layerId: string) => void
  onToggleVisibility: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onReorderLayers: (displayLayerIds: string[]) => void
  onDuplicateLayer: () => void
  onDeleteLayer: () => void
  // Draw
  isDrawing: boolean
  brushWidth: number
  brushColor: string
  onToggleDrawing: () => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
  // AI
  aiPrompt: string
  isAiGenerating: boolean
  aiGenerationError: string | null
  aiGeneratedImageUrl: string | null
  onAiPromptChange: (prompt: string) => void
  onAiGenerate: () => void
  onAddAiGeneratedImage: () => void
  // Image adjustments sub-panel
  isAdjustmentsPanelOpen: boolean
  adjustmentsLayer: PhotoStudioImageLayer | null
  projectPresets: PhotoStudioPreset[]
  onCloseAdjustments: () => void
  onChangeImageAdjustments: (
    patch: Partial<PhotoStudioAdjustmentStack>
  ) => void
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
}

export function PhotoStudioToolPanel({
  projectId,
  activePanel,
  isCollapsed,
  onToggleCollapsed,
  assetQuery,
  onAssetQueryChange,
  imageAssets,
  onAddImage,
  onAddText,
  onAddShape,
  canvasWidth,
  canvasHeight,
  canvasBackground,
  onCanvasWidthChange,
  onCanvasHeightChange,
  onCanvasBackgroundChange,
  layers,
  selectedLayerIds,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  isDrawing,
  brushWidth,
  brushColor,
  onToggleDrawing,
  onBrushWidthChange,
  onBrushColorChange,
  aiPrompt,
  isAiGenerating,
  aiGenerationError,
  aiGeneratedImageUrl,
  onAiPromptChange,
  onAiGenerate,
  onAddAiGeneratedImage,
  isAdjustmentsPanelOpen,
  adjustmentsLayer,
  projectPresets,
  onCloseAdjustments,
  onChangeImageAdjustments,
  onChangeImageFilter,
  onChangeImageCrop,
  onResetImageCrop,
  onApplyPreset,
}: PhotoStudioToolPanelProps) {
  if (isCollapsed) {
    return (
      <div className="flex w-7 items-start justify-center bg-[var(--ps-rail)] pt-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-full border border-white/10 bg-white/5 text-[var(--ps-text-muted)] hover:bg-white/8"
          onClick={onToggleCollapsed}
        >
          <PanelLeftOpen className="size-4" />
        </Button>
      </div>
    )
  }

  // Show image adjustments sub-panel when open
  if (isAdjustmentsPanelOpen && adjustmentsLayer) {
    return (
      <aside className="relative flex h-full w-[340px] flex-col border-r border-[var(--ps-border)] bg-[var(--ps-panel)] xl:w-[380px]">
        <PhotoStudioImageAdjustmentsPanel
          layer={adjustmentsLayer}
          projectPresets={projectPresets}
          onBack={onCloseAdjustments}
          onChangeAdjustments={onChangeImageAdjustments}
          onChangeFilter={onChangeImageFilter}
          onChangeCrop={onChangeImageCrop}
          onResetCrop={onResetImageCrop}
          onApplyPreset={onApplyPreset}
        />
      </aside>
    )
  }

  return (
    <aside className="relative flex h-full w-[340px] flex-col border-r border-[var(--ps-border)] bg-[var(--ps-panel)] xl:w-[380px]">
      <div className="absolute top-4 right-4 z-10">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-full border border-white/10 bg-white/5 text-[var(--ps-text-muted)] hover:bg-white/8 hover:text-[var(--ps-text)]"
          onClick={onToggleCollapsed}
        >
          <PanelLeftClose className="size-4" />
        </Button>
      </div>

      {activePanel === "workspace" ? (
        <PhotoStudioWorkspacePanel
          projectId={projectId}
          assetQuery={assetQuery}
          onAssetQueryChange={onAssetQueryChange}
          imageAssets={imageAssets}
          onAddImage={onAddImage}
        />
      ) : null}

      {activePanel === "text" ? (
        <PhotoStudioTextPanel onAddText={onAddText} />
      ) : null}

      {activePanel === "shapes" ? (
        <PhotoStudioShapesPanel onAddShape={onAddShape} />
      ) : null}

      {activePanel === "draw" ? (
        <PhotoStudioDrawPanel
          isDrawing={isDrawing}
          brushWidth={brushWidth}
          brushColor={brushColor}
          onToggleDrawing={onToggleDrawing}
          onBrushWidthChange={onBrushWidthChange}
          onBrushColorChange={onBrushColorChange}
        />
      ) : null}

      {activePanel === "ai" ? (
        <PhotoStudioAiPanel
          prompt={aiPrompt}
          isGenerating={isAiGenerating}
          generationError={aiGenerationError}
          generatedImageUrl={aiGeneratedImageUrl}
          onPromptChange={onAiPromptChange}
          onGenerate={onAiGenerate}
          onAddGeneratedImage={onAddAiGeneratedImage}
        />
      ) : null}

      {activePanel === "layers" ? (
        <PhotoStudioLayersPanel
          layers={layers}
          selectedLayerIds={selectedLayerIds}
          onSelectLayer={onSelectLayer}
          onToggleVisibility={onToggleVisibility}
          onToggleLock={onToggleLock}
          onRenameLayer={onRenameLayer}
          onReorderLayers={onReorderLayers}
          onDuplicate={onDuplicateLayer}
          onDelete={onDeleteLayer}
        />
      ) : null}

      {activePanel === "canvas" ? (
        <PhotoStudioSettingsPanel
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          canvasBackground={canvasBackground}
          onCanvasWidthChange={onCanvasWidthChange}
          onCanvasHeightChange={onCanvasHeightChange}
          onCanvasBackgroundChange={onCanvasBackgroundChange}
        />
      ) : null}
    </aside>
  )
}
