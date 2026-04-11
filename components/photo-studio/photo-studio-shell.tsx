"use client"

import type { ChangeEvent } from "react"

import { PhotoStudioNavbar } from "@/components/photo-studio/photo-studio-navbar"
import { PhotoStudioSidebarRail } from "@/components/photo-studio/photo-studio-sidebar-rail"
import { PhotoStudioSurface } from "@/components/photo-studio/photo-studio-surface"
import { PhotoStudioToolPanel } from "@/components/photo-studio/photo-studio-tool-panel"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioCanvasPreset,
  PhotoStudioCanvasAssetRef,
  PhotoStudioDocument,
  PhotoStudioImageLayer,
  PhotoStudioImageMask,
  PhotoStudioIconSearchResult,
  PhotoStudioLayer,
  PhotoStudioPage,
  PhotoStudioPanel,
  PhotoStudioPhotoSearchResult,
  PhotoStudioPreset,
  PhotoStudioDrawState,
  PhotoStudioDrawTool,
  PhotoStudioTool,
} from "@/types/photo-studio"
import type { PhotoStudioAddShapeKind } from "@/lib/photo-studio-shape-library"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioShellProps = {
  projectId: string
  projectName: string
  document: PhotoStudioDocument
  documentName: string
  saveStateLabel: string
  zoom: number
  canUndo: boolean
  canRedo: boolean
  onDocumentNameChange: (event: ChangeEvent<HTMLInputElement>) => void
  onUndo: () => void
  onRedo: () => void
  onFit: () => void
  onSave: () => void
  onOpenExport: () => void
  activeTool: PhotoStudioTool
  onSelectCursor: () => void
  activePanel: PhotoStudioPanel
  onSelectPanel: (panel: PhotoStudioPanel) => void
  isLeftPanelCollapsed: boolean
  onToggleLeftPanel: () => void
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
  activePage: PhotoStudioPage | null
  pageThumbnails: Record<string, string>
  canDeletePage: boolean
  canvasPresets: PhotoStudioCanvasPreset[]
  layers: PhotoStudioLayer[]
  selectedLayerIds: string[]
  onSelectLayer: (layerId: string) => void
  onToggleVisibility: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onReorderLayers: (displayLayerIds: string[]) => void
  onDuplicateLayer: () => void
  onDeleteLayer: () => void
  onApplyCanvasPreset: (presetId: string) => void
  onApplyCanvasCustomSize: (params: {
    width: number
    height: number
    unit: "px" | "cm" | "in"
    dpi?: number | null
  }) => void
  onChangeCanvasBackground: (background: string) => void
  onSmartGuidesChange: (patch: Partial<PhotoStudioPage["smartGuides"]>) => void
  onLayoutGridChange: (patch: Partial<PhotoStudioPage["layoutGrid"]>) => void
  canvasRef: (node: HTMLCanvasElement | null) => void
  containerRef: (node: HTMLDivElement | null) => void
  surfaceState: "idle" | "booting" | "ready" | "failed"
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
  onChangeImageMask: (mask: PhotoStudioImageMask | null) => void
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
  onZoomIn: () => void
  onZoomOut: () => void
  isAdjustmentsPanelOpen: boolean
  onOpenAdjustments: () => void
  onCloseAdjustments: () => void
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
  drawState: PhotoStudioDrawState
  onDrawToolChange: (tool: PhotoStudioDrawTool) => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
  onSelectPage: (pageId: string) => void
  onAddPage: () => void
  onDuplicatePage: () => void
  onDeletePage: () => void
  onReorderPages: (pageIds: string[]) => void
}

export function PhotoStudioShell({
  projectId,
  projectName,
  document,
  documentName,
  saveStateLabel,
  zoom,
  canUndo,
  canRedo,
  onDocumentNameChange,
  onUndo,
  onRedo,
  onFit,
  onSave,
  onOpenExport,
  activeTool,
  onSelectCursor,
  activePanel,
  onSelectPanel,
  isLeftPanelCollapsed,
  onToggleLeftPanel,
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
  activePage,
  pageThumbnails,
  canDeletePage,
  canvasPresets,
  layers,
  selectedLayerIds,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  onApplyCanvasPreset,
  onApplyCanvasCustomSize,
  onChangeCanvasBackground,
  onSmartGuidesChange,
  onLayoutGridChange,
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
  onChangeImageMask,
  onChangeImageCrop,
  onResetImageCrop,
  onApplyPreset,
  onFlipHorizontal,
  onFlipVertical,
  onBringForward,
  onSendBackward,
  onZoomIn,
  onZoomOut,
  isAdjustmentsPanelOpen,
  onOpenAdjustments,
  onCloseAdjustments,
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
  drawState,
  onDrawToolChange,
  onBrushWidthChange,
  onBrushColorChange,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onReorderPages,
}: PhotoStudioShellProps) {
  const pageCanvas = activePage?.canvas ?? document.pages[0]?.canvas
  const pageSmartGuides =
    activePage?.smartGuides ?? document.pages[0]?.smartGuides
  const pageLayoutGrid = activePage?.layoutGrid ?? document.pages[0]?.layoutGrid

  return (
    <div className="photo-studio-theme relative flex h-screen w-full flex-col overflow-hidden bg-[var(--ps-bg)]">
      <div className="flex h-full w-full flex-1 flex-col">
        <PhotoStudioNavbar
          projectId={projectId}
          projectName={projectName}
          documentName={documentName}
          saveStateLabel={saveStateLabel}
          canUndo={canUndo}
          canRedo={canRedo}
          onDocumentNameChange={onDocumentNameChange}
          onUndo={onUndo}
          onRedo={onRedo}
          onSave={onSave}
          onOpenExport={onOpenExport}
        />

        <div className="flex min-h-0 w-full flex-1">
          <div className="flex h-full w-full border-t border-[var(--ps-border)] bg-[var(--ps-surface)] shadow-[var(--ps-shadow)]">
            <PhotoStudioSidebarRail
              activePanel={activePanel}
              isSelectActive={activeTool === "select"}
              onSelectTool={onSelectCursor}
              onSelectPanel={onSelectPanel}
            />

            <PhotoStudioToolPanel
              projectId={projectId}
              activePanel={activePanel}
              isCollapsed={isLeftPanelCollapsed}
              onToggleCollapsed={onToggleLeftPanel}
              assetQuery={assetQuery}
              onAssetQueryChange={onAssetQueryChange}
              imageAssets={imageAssets}
              areWorkspaceFilesLoading={areWorkspaceFilesLoading}
              onAddImage={onAddImage}
              photoQuery={photoQuery}
              onPhotoQueryChange={onPhotoQueryChange}
              photoResults={photoResults}
              isPhotoSearchLoading={isPhotoSearchLoading}
              photoSearchError={photoSearchError}
              insertingPhotoId={insertingPhotoId}
              onInsertPhoto={onInsertPhoto}
              iconQuery={iconQuery}
              onIconQueryChange={onIconQueryChange}
              iconResults={iconResults}
              isIconSearchLoading={isIconSearchLoading}
              iconSearchError={iconSearchError}
              importingIconId={importingIconId}
              onImportIcon={onImportIcon}
              onAddText={onAddText}
              onAddShape={onAddShape}
              canvas={pageCanvas ?? document.pages[0].canvas}
              smartGuides={pageSmartGuides}
              layoutGrid={pageLayoutGrid}
              canvasPresets={canvasPresets}
              onApplyCanvasPreset={onApplyCanvasPreset}
              onApplyCanvasCustomSize={onApplyCanvasCustomSize}
              onCanvasBackgroundChange={onChangeCanvasBackground}
              onSmartGuidesChange={onSmartGuidesChange}
              onLayoutGridChange={onLayoutGridChange}
              layers={layers}
              selectedLayerIds={selectedLayerIds}
              onSelectLayer={onSelectLayer}
              onToggleVisibility={onToggleVisibility}
              onToggleLock={onToggleLock}
              onRenameLayer={onRenameLayer}
              onReorderLayers={onReorderLayers}
              onDuplicateLayer={onDuplicateLayer}
              onDeleteLayer={onDeleteLayer}
              isAdjustmentsPanelOpen={isAdjustmentsPanelOpen}
              adjustmentsLayer={
                activeLayer?.type === "image"
                  ? (activeLayer as PhotoStudioImageLayer)
                  : null
              }
              projectPresets={projectPresets}
              onCloseAdjustments={onCloseAdjustments}
              onChangeImageAdjustments={onChangeImageAdjustments}
              onChangeImageFilter={onChangeImageFilter}
              onChangeImageMask={onChangeImageMask}
              onChangeImageCrop={onChangeImageCrop}
              onResetImageCrop={onResetImageCrop}
              onApplyPreset={onApplyPreset}
              drawState={drawState}
              onDrawToolChange={onDrawToolChange}
              onBrushWidthChange={onBrushWidthChange}
              onBrushColorChange={onBrushColorChange}
            />

            <div className="flex min-w-0 flex-1">
              <PhotoStudioSurface
                projectId={projectId}
                documentId={document.id}
                canvasRef={canvasRef}
                containerRef={containerRef}
                surfaceState={surfaceState}
                surfaceError={surfaceError}
                busyLabel={busyLabel}
                loadError={loadError}
                assetLoadError={assetLoadError}
                lastAttemptedAssetPath={lastAttemptedAssetPath}
                onRetrySurface={onRetrySurface}
                onRetryAsset={onRetryAsset}
                onHoverImageAsset={onHoverImageAsset}
                onClearImageAssetHover={onClearImageAssetHover}
                onDropImageAsset={onDropImageAsset}
                isContextToolbarVisible={isContextToolbarVisible}
                contextToolbarAnchor={contextToolbarAnchor}
                activeLayer={activeLayer}
                selectedCount={selectedLayerIds.length}
                blendModes={blendModes}
                projectPresets={projectPresets}
                onDeleteSelection={onDeleteSelection}
                onDuplicateSelection={onDuplicateSelection}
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
                pages={document.pages}
                activePageId={document.activePageId}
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
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
