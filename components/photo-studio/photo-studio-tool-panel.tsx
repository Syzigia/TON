"use client"

import dynamic from "next/dynamic"
import { PanelLeftClose, PanelLeftOpen } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PhotoStudioWorkspacePanel } from "@/components/photo-studio/panels/photo-studio-workspace-panel"
import type { PhotoStudioAddShapeKind } from "@/lib/photo-studio-shape-library"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioCanvas,
  PhotoStudioLayoutGrid,
  PhotoStudioCanvasPreset,
  PhotoStudioCanvasUnit,
  PhotoStudioImageLayer,
  PhotoStudioImageMask,
  PhotoStudioIconSearchResult,
  PhotoStudioLayer,
  PhotoStudioPanel,
  PhotoStudioPhotoSearchResult,
  PhotoStudioPreset,
  PhotoStudioDrawState,
  PhotoStudioDrawTool,
  PhotoStudioSmartGuides,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

const PhotoStudioImageAdjustmentsPanel = dynamic(
  () =>
    import(
      "@/components/photo-studio/photo-studio-image-adjustments-panel"
    ).then((module) => ({
      default: module.PhotoStudioImageAdjustmentsPanel,
    })),
  { ssr: false }
)

const PhotoStudioDrawPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-draw-panel").then(
      (module) => ({
        default: module.PhotoStudioDrawPanel,
      })
    ),
  { ssr: false }
)

const PhotoStudioIconsPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-icons-panel").then(
      (module) => ({
        default: module.PhotoStudioIconsPanel,
      })
    ),
  { ssr: false }
)

const PhotoStudioLayersPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-layers-panel").then(
      (module) => ({
        default: module.PhotoStudioLayersPanel,
      })
    ),
  { ssr: false }
)

const PhotoStudioPhotosPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-photos-panel").then(
      (module) => ({
        default: module.PhotoStudioPhotosPanel,
      })
    ),
  { ssr: false }
)

const PhotoStudioSettingsPanel = dynamic(
  () =>
    import(
      "@/components/photo-studio/panels/photo-studio-settings-panel"
    ).then((module) => ({
      default: module.PhotoStudioSettingsPanel,
    })),
  { ssr: false }
)

const PhotoStudioShapesPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-shapes-panel").then(
      (module) => ({
        default: module.PhotoStudioShapesPanel,
      })
    ),
  { ssr: false }
)

const PhotoStudioTextPanel = dynamic(
  () =>
    import("@/components/photo-studio/panels/photo-studio-text-panel").then(
      (module) => ({
        default: module.PhotoStudioTextPanel,
      })
    ),
  { ssr: false }
)

type PhotoStudioToolPanelProps = {
  projectId: string
  activePanel: PhotoStudioPanel
  isCollapsed: boolean
  onToggleCollapsed: () => void
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  areWorkspaceFilesLoading: boolean
  onAddImage: (file: ProjectFileWithUrls) => void
  photoQuery: string
  onPhotoQueryChange: (value: string) => void
  photoResults: PhotoStudioPhotoSearchResult[]
  isPhotoSearchLoading: boolean
  photoSearchError: string | null
  insertingPhotoId: string | null
  onInsertPhoto: (photo: PhotoStudioPhotoSearchResult) => Promise<void>
  iconQuery: string
  onIconQueryChange: (value: string) => void
  iconResults: PhotoStudioIconSearchResult[]
  isIconSearchLoading: boolean
  iconSearchError: string | null
  importingIconId: string | null
  onImportIcon: (iconId: string) => Promise<void>
  onAddText: (preset?: {
    text?: string
    width?: number
    fill?: string
    fontFamily?: string
    fontSize?: number
    fontWeight?: string
    fontStyle?: string
  }) => void
  onAddShape: (kind: PhotoStudioAddShapeKind) => void
  canvas: PhotoStudioCanvas
  smartGuides: PhotoStudioSmartGuides
  layoutGrid: PhotoStudioLayoutGrid
  canvasPresets: PhotoStudioCanvasPreset[]
  onApplyCanvasPreset: (presetId: string) => void
  onApplyCanvasCustomSize: (params: {
    width: number
    height: number
    unit: PhotoStudioCanvasUnit
    dpi?: number | null
  }) => void
  onCanvasBackgroundChange: (value: string) => void
  onSmartGuidesChange: (patch: Partial<PhotoStudioSmartGuides>) => void
  onLayoutGridChange: (patch: Partial<PhotoStudioLayoutGrid>) => void
  layers: PhotoStudioLayer[]
  selectedLayerIds: string[]
  onSelectLayer: (layerId: string) => void
  onToggleVisibility: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onReorderLayers: (displayLayerIds: string[]) => void
  onDuplicateLayer: () => void
  onDeleteLayer: () => void
  isAdjustmentsPanelOpen: boolean
  adjustmentsLayer: PhotoStudioImageLayer | null
  projectPresets: PhotoStudioPreset[]
  onCloseAdjustments: () => void
  onChangeImageAdjustments: (patch: Partial<PhotoStudioAdjustmentStack>) => void
  onChangeImageFilter: (
    filterName: "none" | "mono" | "warm" | "invert" | "soft"
  ) => void
  onChangeImageMask: (mask: PhotoStudioImageMask | null) => void
  onChangeImageCrop: (patch: {
    x?: number
    y?: number
    width?: number
    height?: number
  }) => void
  onResetImageCrop: () => void
  onApplyPreset: (presetId: string) => void
  drawState: PhotoStudioDrawState
  onDrawToolChange: (tool: PhotoStudioDrawTool) => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
}

export function PhotoStudioToolPanel({
  projectId,
  activePanel,
  isCollapsed,
  onToggleCollapsed,
  assetQuery,
  onAssetQueryChange,
  imageAssets,
  areWorkspaceFilesLoading,
  onAddImage,
  photoQuery,
  onPhotoQueryChange,
  photoResults,
  isPhotoSearchLoading,
  photoSearchError,
  insertingPhotoId,
  onInsertPhoto,
  iconQuery,
  onIconQueryChange,
  iconResults,
  isIconSearchLoading,
  iconSearchError,
  importingIconId,
  onImportIcon,
  onAddText,
  onAddShape,
  canvas,
  smartGuides,
  layoutGrid,
  canvasPresets,
  onApplyCanvasPreset,
  onApplyCanvasCustomSize,
  onCanvasBackgroundChange,
  onSmartGuidesChange,
  onLayoutGridChange,
  layers,
  selectedLayerIds,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  isAdjustmentsPanelOpen,
  adjustmentsLayer,
  projectPresets,
  onCloseAdjustments,
  onChangeImageAdjustments,
  onChangeImageFilter,
  onChangeImageMask,
  onChangeImageCrop,
  onResetImageCrop,
  onApplyPreset,
  drawState,
  onDrawToolChange,
  onBrushWidthChange,
  onBrushColorChange,
}: PhotoStudioToolPanelProps) {
  if (isCollapsed) {
    return (
      <div className="flex w-7 items-start justify-center bg-[var(--ps-rail)] pt-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded border border-[#333] bg-[#2a2a2a] text-[#aaa] hover:bg-[#333] hover:text-white"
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
          onChangeMask={onChangeImageMask}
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
          className="rounded border border-[#333] bg-[#2a2a2a] text-[#aaa] hover:bg-[#333] hover:text-white"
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
          isLoading={areWorkspaceFilesLoading}
          onAddImage={onAddImage}
        />
      ) : null}

      {activePanel === "photos" ? (
        <PhotoStudioPhotosPanel
          photoQuery={photoQuery}
          onPhotoQueryChange={onPhotoQueryChange}
          photoResults={photoResults}
          isLoading={isPhotoSearchLoading}
          error={photoSearchError}
          insertingPhotoId={insertingPhotoId}
          onInsertPhoto={onInsertPhoto}
        />
      ) : null}

      {activePanel === "text" ? (
        <PhotoStudioTextPanel onAddText={onAddText} />
      ) : null}

      {activePanel === "icons" ? (
        <PhotoStudioIconsPanel
          iconQuery={iconQuery}
          onIconQueryChange={onIconQueryChange}
          iconResults={iconResults}
          isLoading={isIconSearchLoading}
          error={iconSearchError}
          importingIconId={importingIconId}
          onImportIcon={onImportIcon}
        />
      ) : null}

      {activePanel === "shapes" ? (
        <PhotoStudioShapesPanel onAddShape={onAddShape} />
      ) : null}

      {activePanel === "draw" ? (
        <PhotoStudioDrawPanel
          drawTool={drawState.drawTool}
          brushWidth={drawState.brushWidth}
          brushColor={drawState.brushColor}
          onDrawToolChange={onDrawToolChange}
          onBrushWidthChange={onBrushWidthChange}
          onBrushColorChange={onBrushColorChange}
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
          canvas={canvas}
          smartGuides={smartGuides}
          layoutGrid={layoutGrid}
          presets={canvasPresets}
          onApplyPreset={onApplyCanvasPreset}
          onApplyCustomSize={onApplyCanvasCustomSize}
          onCanvasBackgroundChange={onCanvasBackgroundChange}
          onSmartGuidesChange={onSmartGuidesChange}
          onLayoutGridChange={onLayoutGridChange}
        />
      ) : null}
    </aside>
  )
}
