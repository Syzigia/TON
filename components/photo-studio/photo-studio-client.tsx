"use client"

import { useMemo, useState } from "react"

import { PhotoStudioExportDialog } from "@/components/photo-studio/photo-studio-export-dialog"
import { PhotoStudioShell } from "@/components/photo-studio/photo-studio-shell"
import { usePhotoStudioEditor } from "@/hooks/photo-studio/use-photo-studio-editor"
import { createBasePhotoStudioDocument } from "@/lib/photo-studio-shared"
import type {
  PhotoStudioDocument,
  PhotoStudioDocumentSummary,
  PhotoStudioPreset,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioClientProps = {
  projectId: string
  projectName: string
  initialFiles: ProjectFileWithUrls[]
  initialDocuments: PhotoStudioDocumentSummary[]
  initialPresets: PhotoStudioPreset[]
  initialDocument: PhotoStudioDocument | null
  initialSourcePath: string | null
}

function prettySaveState(state: "saved" | "saving" | "unsaved" | "error") {
  switch (state) {
    case "saving":
      return "Saving..."
    case "unsaved":
      return "Unsaved"
    case "error":
      return "Save failed"
    default:
      return "Saved"
  }
}

export default function PhotoStudioClient(props: PhotoStudioClientProps) {
  const [assetQuery, setAssetQuery] = useState("")
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg">("png")
  const [exportQuality, setExportQuality] = useState(92)
  const [exportRatio, setExportRatio] = useState(1)
  const [exportFileName, setExportFileName] = useState("studio-export")
  const [fallbackDocument] = useState(() =>
    createBasePhotoStudioDocument({ name: "Untitled Studio" })
  )

  const editor = usePhotoStudioEditor(props)

  const imageAssets = useMemo(() => {
    const query = assetQuery.trim().toLowerCase()
    return props.initialFiles.filter((file) =>
      query
        ? file.name.toLowerCase().includes(query) ||
          file.path.toLowerCase().includes(query)
        : true
    )
  }, [assetQuery, props.initialFiles])

  const currentDocument = editor.activeDocument ?? fallbackDocument

  return (
    <>
      <PhotoStudioShell
        projectId={props.projectId}
        projectName={props.projectName}
        document={currentDocument}
        documentName={currentDocument.name}
        saveStateLabel={
          editor.activeDocument
            ? prettySaveState(editor.saveState)
            : "Preparing"
        }
        zoom={editor.zoom}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onDocumentNameChange={editor.updateDocumentName}
        onUndo={() => void editor.undo()}
        onRedo={() => void editor.redo()}
        onFit={editor.fitToScreen}
        onSave={() => void editor.saveDocumentNow()}
        onOpenExport={() => setExportOpen(true)}
        activeTool={editor.activeTool}
        onSelectCursor={() => editor.setActiveTool("select")}
        activePanel={editor.activePanel}
        onSelectPanel={editor.setActivePanel}
        isLeftPanelCollapsed={editor.isLeftPanelCollapsed}
        onToggleLeftPanel={editor.toggleLeftPanel}
        assetQuery={assetQuery}
        onAssetQueryChange={setAssetQuery}
        imageAssets={imageAssets}
        onAddImage={(file) => void editor.addImageFromWorkspace(file)}
        onAddText={editor.addText}
        onAddShape={editor.addShape}
        layers={editor.topLevelLayers}
        selectedLayerIds={editor.selectedLayerIds}
        onSelectLayer={editor.selectLayer}
        onToggleVisibility={(layerId) => void editor.toggleVisibility(layerId)}
        onToggleLock={(layerId) => void editor.toggleLock(layerId)}
        onRenameLayer={(layerId, name) =>
          void editor.renameLayer(layerId, name)
        }
        onReorderLayers={editor.reorderLayers}
        onDuplicateLayer={() => void editor.duplicateSelection()}
        onDeleteLayer={editor.deleteSelection}
        canvasRef={editor.canvasNodeRef}
        containerRef={editor.containerNodeRef}
        surfaceState={editor.surfaceState}
        surfaceError={editor.surfaceError}
        busyLabel={editor.busyLabel}
        loadError={editor.loadError}
        assetLoadError={editor.assetLoadError}
        lastAttemptedAssetPath={editor.lastAttemptedAssetPath}
        onRetrySurface={editor.retrySurface}
        onRetryAsset={() => void editor.retryLastAssetLoad()}
        isContextToolbarVisible={editor.isContextToolbarVisible}
        contextToolbarAnchor={editor.contextToolbarAnchor}
        activeLayer={editor.activeLayer}
        blendModes={editor.blendModes}
        projectPresets={editor.projectPresets}
        onDeleteSelection={editor.deleteSelection}
        onDuplicateSelection={() => void editor.duplicateSelection()}
        onChangeFill={editor.changeFill}
        onChangeStroke={editor.changeStroke}
        onChangeStrokeWidth={editor.changeStrokeWidth}
        onChangeBlendMode={editor.changeBlendMode}
        onChangeOpacity={editor.changeOpacity}
        onChangeTextStyle={editor.changeTextStyle}
        onChangeImageAdjustments={editor.changeImageAdjustments}
        onChangeImageFilter={editor.changeImageFilter}
        onChangeImageCrop={editor.changeImageCrop}
        onResetImageCrop={editor.resetImageCrop}
        onApplyPreset={editor.applyPresetToSelection}
        onFlipHorizontal={editor.flipSelectionHorizontal}
        onFlipVertical={editor.flipSelectionVertical}
        onBringForward={editor.bringForward}
        onSendBackward={editor.sendBackward}
        onZoomIn={editor.zoomIn}
        onZoomOut={editor.zoomOut}
        onChangeCanvasSize={editor.changeCanvasSize}
        onChangeCanvasBackground={editor.changeCanvasBackground}
        isAdjustmentsPanelOpen={editor.isAdjustmentsPanelOpen}
        onOpenAdjustments={editor.openAdjustmentsPanel}
        onCloseAdjustments={editor.closeAdjustmentsPanel}
        drawState={editor.drawState}
        onDrawToolChange={editor.onDrawToolChange}
        onBrushWidthChange={editor.onBrushWidthChange}
        onBrushColorChange={editor.onBrushColorChange}
      />

      <PhotoStudioExportDialog
        open={exportOpen}
        format={exportFormat}
        quality={exportQuality}
        pixelRatio={exportRatio}
        fileName={exportFileName}
        canExportSelection={editor.selectedLayerIds.length > 0}
        onOpenChange={setExportOpen}
        onFormatChange={setExportFormat}
        onQualityChange={setExportQuality}
        onPixelRatioChange={setExportRatio}
        onFileNameChange={setExportFileName}
        onExportSelection={() =>
          void editor.exportDocument({
            format: exportFormat,
            quality: exportQuality,
            pixelRatio: exportRatio,
            fileName: exportFileName,
            selectedLayerOnly: true,
          })
        }
        onExportDocument={() =>
          void editor.exportDocument({
            format: exportFormat,
            quality: exportQuality,
            pixelRatio: exportRatio,
            fileName: exportFileName,
          })
        }
      />
    </>
  )
}
