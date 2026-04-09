"use client"

import type { ChangeEvent } from "react"

import { PhotoStudioNavbar } from "@/components/photo-studio/photo-studio-navbar"
import { PhotoStudioSidebarRail } from "@/components/photo-studio/photo-studio-sidebar-rail"
import { PhotoStudioSurface } from "@/components/photo-studio/photo-studio-surface"
import { PhotoStudioToolPanel } from "@/components/photo-studio/photo-studio-tool-panel"
import type {
  PhotoStudioAdjustmentStack,
  PhotoStudioBlendMode,
  PhotoStudioDocument,
  PhotoStudioImageLayer,
  PhotoStudioLayer,
  PhotoStudioPanel,
  PhotoStudioPreset,
  PhotoStudioDrawState,
  PhotoStudioDrawTool,
  PhotoStudioTool,
} from "@/types/photo-studio"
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
  onAddShape: (kind: import("../../types/photo-studio").PhotoStudioShapeKind) => void
  layers: PhotoStudioLayer[]
  selectedLayerIds: string[]
  onSelectLayer: (layerId: string) => void
  onToggleVisibility: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onReorderLayers: (displayLayerIds: string[]) => void
  onDuplicateLayer: () => void
  onDeleteLayer: () => void
  onChangeCanvasSize: (width: number, height: number) => void
  onChangeCanvasBackground: (background: string) => void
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
  onZoomIn: () => void
  onZoomOut: () => void
  isAdjustmentsPanelOpen: boolean
  onOpenAdjustments: () => void
  onCloseAdjustments: () => void
  drawState: PhotoStudioDrawState
  onDrawToolChange: (tool: PhotoStudioDrawTool) => void
  onBrushWidthChange: (width: number) => void
  onBrushColorChange: (color: string) => void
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
  onAddImage,
  onAddText,
  onAddShape,
  layers,
  selectedLayerIds,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  onChangeCanvasSize,
  onChangeCanvasBackground,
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
  drawState,
  onDrawToolChange,
  onBrushWidthChange,
  onBrushColorChange,
}: PhotoStudioShellProps) {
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
              onAddImage={onAddImage}
              onAddText={onAddText}
              onAddShape={onAddShape}
              canvasWidth={document.canvas.width}
              canvasHeight={document.canvas.height}
              canvasBackground={document.canvas.background}
              onCanvasWidthChange={(value) =>
                onChangeCanvasSize(value, document.canvas.height)
              }
              onCanvasHeightChange={(value) =>
                onChangeCanvasSize(document.canvas.width, value)
              }
              onCanvasBackgroundChange={onChangeCanvasBackground}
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
                canvasWidth={document.canvas.width}
                canvasHeight={document.canvas.height}
                zoom={zoom}
                onFit={onFit}
                onZoomIn={onZoomIn}
                onZoomOut={onZoomOut}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
