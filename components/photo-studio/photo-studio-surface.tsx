"use client"

import { PhotoStudioCanvasViewport } from "@/components/photo-studio/photo-studio-canvas-viewport"
import { PhotoStudioContextToolbar } from "@/components/photo-studio/photo-studio-context-toolbar"
import { PhotoStudioFooter } from "@/components/photo-studio/photo-studio-footer"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioCanvasAssetRef,
  PhotoStudioLayer,
  PhotoStudioPage,
  PhotoStudioPreset,
  PhotoStudioSurfaceState,
} from "@/types/photo-studio"

type PhotoStudioSurfaceProps = {
  projectId: string
  documentId: string
  canvasRef: (node: HTMLCanvasElement | null) => void
  containerRef: (node: HTMLDivElement | null) => void
  surfaceState: PhotoStudioSurfaceState
  surfaceError: string | null
  busyLabel: string | null
  loadError: string | null
  assetLoadError: string | null
  lastAttemptedAssetPath: string | null
  onRetrySurface: () => void
  onRetryAsset: () => void
  onHoverImageAsset: (
    asset: PhotoStudioCanvasAssetRef,
    clientX: number,
    clientY: number
  ) => void
  onClearImageAssetHover: () => void
  onDropImageAsset: (
    asset: PhotoStudioCanvasAssetRef,
    clientX: number,
    clientY: number
  ) => void
  isContextToolbarVisible: boolean
  contextToolbarAnchor: { left: number; top: number } | null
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
  pages: PhotoStudioPage[]
  activePageId: string
  pageThumbnails: Record<string, string>
  canDeletePage: boolean
  zoom: number
  onFit: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onSelectPage: (pageId: string) => void
  onAddPage: () => void
  onDuplicatePage: () => void
  onDeletePage: () => void
  onReorderPages: (pageIds: string[]) => void
}

export function PhotoStudioSurface({
  projectId,
  documentId,
  canvasRef,
  containerRef,
  surfaceState,
  surfaceError,
  busyLabel,
  loadError,
  assetLoadError,
  lastAttemptedAssetPath,
  onRetrySurface,
  onRetryAsset,
  onHoverImageAsset,
  onClearImageAssetHover,
  onDropImageAsset,
  isContextToolbarVisible,
  contextToolbarAnchor,
  activeLayer,
  selectedCount,
  blendModes,
  projectPresets,
  onDeleteSelection,
  onDuplicateSelection,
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
  pages,
  activePageId,
  pageThumbnails,
  canDeletePage,
  zoom,
  onFit,
  onZoomIn,
  onZoomOut,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onReorderPages,
}: PhotoStudioSurfaceProps) {
  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ps-bg)]">
      <PhotoStudioContextToolbar
        activeLayer={activeLayer}
        selectedCount={selectedCount}
        blendModes={blendModes}
        projectPresets={projectPresets}
        onDelete={onDeleteSelection}
        onDuplicate={onDuplicateSelection}
        onChangeFill={onChangeFill}
        onChangeStroke={onChangeStroke}
        onChangeStrokeWidth={onChangeStrokeWidth}
        onChangeBlendMode={onChangeBlendMode}
        onChangeOpacity={onChangeOpacity}
        onChangeTextStyle={onChangeTextStyle}
        onChangeImageAdjustments={onChangeImageAdjustments}
        onChangeImageFilter={onChangeImageFilter}
        onApplyPreset={onApplyPreset}
        onFlipHorizontal={onFlipHorizontal}
        onFlipVertical={onFlipVertical}
        onBringForward={onBringForward}
        onSendBackward={onSendBackward}
        onOpenAdjustments={onOpenAdjustments}
        isCropping={isCropping}
        onStartCrop={onStartCrop}
        onCancelCrop={onCancelCrop}
        onApplyCrop={onApplyCrop}
        onConvertToFrame={onConvertToFrame}
        onClearFrame={onClearFrame}
        isEditingFrameImage={isEditingFrameImage}
        onStartFrameImageEdit={onStartFrameImageEdit}
        onCancelFrameImageEdit={onCancelFrameImageEdit}
        onApplyFrameImageEdit={onApplyFrameImageEdit}
      />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <PhotoStudioCanvasViewport
          projectId={projectId}
          canvasRef={canvasRef}
          containerRef={containerRef}
          surfaceState={surfaceState}
          surfaceError={surfaceError}
          busyLabel={busyLabel}
          loadError={loadError}
          assetLoadError={assetLoadError}
          lastAttemptedAssetPath={lastAttemptedAssetPath}
          onRetry={onRetrySurface}
          onRetryAsset={onRetryAsset}
          onHoverImageAsset={onHoverImageAsset}
          onClearImageAssetHover={onClearImageAssetHover}
          onDropImageAsset={onDropImageAsset}
        />
      </div>
      <PhotoStudioFooter
        projectId={projectId}
        documentId={documentId}
        pages={pages}
        activePageId={activePageId}
        pageThumbnails={pageThumbnails}
        canDeletePage={canDeletePage}
        zoom={zoom}
        onFit={onFit}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onSelectPage={onSelectPage}
        onAddPage={onAddPage}
        onDuplicatePage={onDuplicatePage}
        onDeletePage={onDeletePage}
        onReorderPages={onReorderPages}
      />
    </main>
  )
}
