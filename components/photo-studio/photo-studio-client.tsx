"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { PhotoStudioExportDialog } from "@/components/photo-studio/photo-studio-export-dialog"
import { PhotoStudioShell } from "@/components/photo-studio/photo-studio-shell"
import { usePhotoStudioEditor } from "@/hooks/photo-studio/use-photo-studio-editor"
import { createBasePhotoStudioDocument } from "@/lib/photo-studio-shared"
import type {
  PhotoStudioCanvasAssetRef,
  PhotoStudioDocument,
  PhotoStudioDocumentSummary,
  PhotoStudioIconSearchResult,
  PhotoStudioPhotoSearchResult,
  PhotoStudioPreset,
} from "@/types/photo-studio"
import type { ProjectFileRecord, ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioClientProps = {
  projectId: string
  projectName: string
  initialFiles: ProjectFileWithUrls[]
  initialDocuments: PhotoStudioDocumentSummary[]
  initialPresets: PhotoStudioPreset[]
  initialDocument: PhotoStudioDocument | null
  initialSourcePath: string | null
  initialFilesDeferred?: boolean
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
  const [workspaceFiles, setWorkspaceFiles] = useState<ProjectFileWithUrls[]>(
    props.initialFiles
  )
  const [areWorkspaceFilesLoading, setAreWorkspaceFilesLoading] = useState(
    props.initialFilesDeferred === true
  )
  const [assetQuery, setAssetQuery] = useState("")
  const [photoQuery, setPhotoQuery] = useState("")
  const [photoResults, setPhotoResults] = useState<
    PhotoStudioPhotoSearchResult[]
  >([])
  const [photoSearchError, setPhotoSearchError] = useState<string | null>(null)
  const [isPhotoSearchLoading, setIsPhotoSearchLoading] = useState(false)
  const [insertingPhotoId, setInsertingPhotoId] = useState<string | null>(null)
  const [iconQuery, setIconQuery] = useState("")
  const [iconResults, setIconResults] = useState<PhotoStudioIconSearchResult[]>(
    []
  )
  const [iconSearchError, setIconSearchError] = useState<string | null>(null)
  const [isIconSearchLoading, setIsIconSearchLoading] = useState(false)
  const [importingIconId, setImportingIconId] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg" | "pdf">(
    "png"
  )
  const [exportQuality, setExportQuality] = useState(92)
  const [exportRatio, setExportRatio] = useState(1)
  const [exportFileName, setExportFileName] = useState("studio-export")
  const iconSearchAbortRef = useRef<AbortController | null>(null)
  const photoSearchAbortRef = useRef<AbortController | null>(null)
  const [fallbackDocument] = useState(() =>
    createBasePhotoStudioDocument({ name: "Untitled Studio" })
  )

  const editor = usePhotoStudioEditor({
    ...props,
    initialFiles: workspaceFiles,
  })
  const isPhotoPanelActive = editor.activePanel === "photos"
  const isIconPanelActive = editor.activePanel === "icons"

  // Keep the URL in sync with the active document so that page reloads
  // restore the same document instead of creating a new blank one.
  const activeDocumentId = editor.activeDocument?.id
  useEffect(() => {
    if (!activeDocumentId) return
    const url = new URL(window.location.href)
    if (url.searchParams.get("doc") !== activeDocumentId) {
      url.searchParams.set("doc", activeDocumentId)
      window.history.replaceState(null, "", url.toString())
    }
  }, [activeDocumentId])

  useEffect(() => {
    if (!props.initialFilesDeferred) {
      return
    }

    let cancelled = false
    async function loadWorkspaceFiles() {
      setAreWorkspaceFilesLoading(true)
      try {
        const response = await fetch(`/api/projects/${props.projectId}/files`, {
          cache: "no-store",
        })
        if (!response.ok) {
          return
        }

        const payload = (await response.json()) as {
          files?: ProjectFileRecord[]
        }
        const imageFiles = Array.isArray(payload.files)
          ? payload.files.filter((file) => file.kind === "image")
          : []

        if (!cancelled) {
          setWorkspaceFiles(
            imageFiles.map((file) => ({
              ...file,
              inlineUrl: null,
              downloadUrl: null,
              urlExpiresAt: null,
            }))
          )
        }
      } finally {
        if (!cancelled) {
          setAreWorkspaceFilesLoading(false)
        }
      }
    }

    void loadWorkspaceFiles()

    return () => {
      cancelled = true
    }
  }, [props.initialFilesDeferred, props.projectId])

  const imageAssets = useMemo(() => workspaceFiles.filter((file) => {
    const query = assetQuery.trim().toLowerCase()
    return query
      ? file.name.toLowerCase().includes(query) ||
          file.path.toLowerCase().includes(query)
      : true
  }), [assetQuery, workspaceFiles])

  useEffect(() => {
    if (!isPhotoPanelActive) {
      photoSearchAbortRef.current?.abort()
      photoSearchAbortRef.current = null
      setIsPhotoSearchLoading(false)
      return
    }

    const query = photoQuery.trim()
    if (query.length > 0 && query.length < 2) {
      photoSearchAbortRef.current?.abort()
      photoSearchAbortRef.current = null
      setPhotoResults([])
      setIsPhotoSearchLoading(false)
      setPhotoSearchError(null)
      return
    }

    const controller = new AbortController()
    photoSearchAbortRef.current?.abort()
    photoSearchAbortRef.current = controller

    const timeout = window.setTimeout(async () => {
      setIsPhotoSearchLoading(true)
      setPhotoSearchError(null)

      try {
        const params = new URLSearchParams({
          q: query,
          limit: "24",
        })
        const response = await fetch(
          `/api/projects/${props.projectId}/photo-studio/photos/search?${params.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        )

        if (!response.ok) {
          let details = "Could not load photos right now."
          try {
            const payload = (await response.json()) as { details?: string }
            if (payload.details) {
              details = payload.details
            }
          } catch {
            // Ignore invalid error payloads.
          }
          throw new Error(details)
        }

        const payload = (await response.json()) as {
          results?: PhotoStudioPhotoSearchResult[]
        }
        if (!controller.signal.aborted) {
          setPhotoResults(Array.isArray(payload.results) ? payload.results : [])
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setPhotoResults([])
        setPhotoSearchError(
          error instanceof Error
            ? error.message
            : "Could not load photos right now."
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsPhotoSearchLoading(false)
        }
      }
    }, 250)

    return () => {
      controller.abort()
      if (photoSearchAbortRef.current === controller) {
        photoSearchAbortRef.current = null
      }
      window.clearTimeout(timeout)
    }
  }, [isPhotoPanelActive, photoQuery, props.projectId])

  useEffect(() => {
    if (!isIconPanelActive) {
      iconSearchAbortRef.current?.abort()
      iconSearchAbortRef.current = null
      setIsIconSearchLoading(false)
      return
    }

    const query = iconQuery.trim()
    if (query.length > 0 && query.length < 2) {
      iconSearchAbortRef.current?.abort()
      iconSearchAbortRef.current = null
      setIconResults([])
      setIsIconSearchLoading(false)
      setIconSearchError(null)
      return
    }

    const controller = new AbortController()
    iconSearchAbortRef.current?.abort()
    iconSearchAbortRef.current = controller

    const timeout = window.setTimeout(async () => {
      setIsIconSearchLoading(true)
      setIconSearchError(null)

      try {
        const params = new URLSearchParams({
          q: query,
          limit: "64",
        })
        const response = await fetch(
          `/api/projects/${props.projectId}/photo-studio/icons/search?${params.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        )

        if (!response.ok) {
          let details = "Could not search icons right now."
          try {
            const payload = (await response.json()) as { details?: string }
            if (payload.details) {
              details = payload.details
            }
          } catch {
            // Ignore invalid error payloads.
          }
          throw new Error(details)
        }

        const payload = (await response.json()) as {
          results?: PhotoStudioIconSearchResult[]
        }
        if (!controller.signal.aborted) {
          setIconResults(Array.isArray(payload.results) ? payload.results : [])
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setIconResults([])
        setIconSearchError(
          error instanceof Error
            ? error.message
            : "Could not search icons right now."
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsIconSearchLoading(false)
        }
      }
    }, 250)

    return () => {
      controller.abort()
      if (iconSearchAbortRef.current === controller) {
        iconSearchAbortRef.current = null
      }
      window.clearTimeout(timeout)
    }
  }, [iconQuery, isIconPanelActive, props.projectId])

  const insertPhoto = async (photo: PhotoStudioPhotoSearchResult) => {
    setInsertingPhotoId(photo.id)

    try {
      void fetch(`/api/projects/${props.projectId}/photo-studio/photos/track`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          downloadLocation: photo.downloadLocation,
        }),
      }).catch(() => undefined)

      await editor.addImageAsset({
        name: photo.description ?? `${photo.photographer} photo`,
        modifiedAt: null,
        path: null,
        sourceKind: "unsplash",
        sourceUrl: photo.insertUrl,
        attribution: {
          provider: "unsplash",
          photographer: photo.photographer,
          photographerUrl: photo.photographerUrl,
          photoUrl: photo.photoUrl,
          downloadLocation: photo.downloadLocation,
        },
      } satisfies PhotoStudioCanvasAssetRef)
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Could not insert photo."
      )
    } finally {
      setInsertingPhotoId((current) => (current === photo.id ? null : current))
    }
  }

  const importIcon = async (iconId: string) => {
    setImportingIconId(iconId)

    try {
      const response = await fetch(
        `/api/projects/${props.projectId}/photo-studio/icons/import`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ icon: iconId }),
        }
      )

      if (!response.ok) {
        let details = "Could not import icon."
        try {
          const payload = (await response.json()) as { details?: string }
          if (payload.details) {
            details = payload.details
          }
        } catch {
          // Ignore invalid error payloads.
        }
        throw new Error(details)
      }

      const payload = (await response.json()) as {
        asset?: PhotoStudioCanvasAssetRef
      }
      if (!payload.asset) {
        throw new Error("The imported icon response did not include an asset.")
      }

      await editor.addImageAsset(payload.asset)
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Could not import icon."
      )
    } finally {
      setImportingIconId((current) => (current === iconId ? null : current))
    }
  }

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
        areWorkspaceFilesLoading={areWorkspaceFilesLoading}
        onAddImage={(file) => void editor.addImageFromWorkspace(file)}
        photoQuery={photoQuery}
        onPhotoQueryChange={setPhotoQuery}
        photoResults={photoResults}
        isPhotoSearchLoading={isPhotoSearchLoading}
        photoSearchError={photoSearchError}
        insertingPhotoId={insertingPhotoId}
        onInsertPhoto={insertPhoto}
        iconQuery={iconQuery}
        onIconQueryChange={setIconQuery}
        iconResults={iconResults}
        isIconSearchLoading={isIconSearchLoading}
        iconSearchError={iconSearchError}
        importingIconId={importingIconId}
        onImportIcon={importIcon}
        onAddText={editor.addText}
        onAddShape={editor.addShape}
        activePage={editor.activePage}
        pageThumbnails={editor.pageThumbnails}
        canDeletePage={editor.canDeletePage}
        canvasPresets={editor.canvasPresets}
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
        onSmartGuidesChange={editor.updateSmartGuides}
        onLayoutGridChange={editor.updateLayoutGrid}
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
        onHoverImageAsset={(asset, clientX, clientY) =>
          void editor.hoverImageAsset(asset, clientX, clientY)
        }
        onClearImageAssetHover={editor.clearFrameDropPreview}
        onDropImageAsset={(asset, clientX, clientY) =>
          void editor.dropImageAsset(asset, clientX, clientY)
        }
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
        onChangeImageMask={editor.changeImageMask}
        onChangeImageCrop={editor.changeImageCrop}
        onResetImageCrop={editor.resetImageCrop}
        onApplyPreset={editor.applyPresetToSelection}
        onFlipHorizontal={editor.flipSelectionHorizontal}
        onFlipVertical={editor.flipSelectionVertical}
        onBringForward={editor.bringForward}
        onSendBackward={editor.sendBackward}
        onZoomIn={editor.zoomIn}
        onZoomOut={editor.zoomOut}
        isCropping={editor.isCropping}
        onStartCrop={editor.startCrop}
        onCancelCrop={editor.cancelCrop}
        onApplyCrop={editor.applyCrop}
        onConvertToFrame={editor.convertSelectionToFrame}
        onClearFrame={editor.clearSelectedFrame}
        isEditingFrameImage={editor.isEditingFrameImage}
        onStartFrameImageEdit={editor.startFrameImageEdit}
        onCancelFrameImageEdit={editor.cancelFrameImageEdit}
        onApplyFrameImageEdit={editor.applyFrameImageEdit}
        onApplyCanvasPreset={editor.applyCanvasPreset}
        onApplyCanvasCustomSize={editor.updateCanvasCustomSize}
        onChangeCanvasBackground={editor.changeCanvasBackground}
        isAdjustmentsPanelOpen={editor.isAdjustmentsPanelOpen}
        onOpenAdjustments={editor.openAdjustmentsPanel}
        onCloseAdjustments={editor.closeAdjustmentsPanel}
        drawState={editor.drawState}
        onDrawToolChange={editor.onDrawToolChange}
        onBrushWidthChange={editor.onBrushWidthChange}
        onBrushColorChange={editor.onBrushColorChange}
        onSelectPage={(pageId) => void editor.selectPage(pageId)}
        onAddPage={() => void editor.addPage()}
        onDuplicatePage={() => void editor.duplicateCurrentPage()}
        onDeletePage={() => void editor.deleteCurrentPage()}
        onReorderPages={editor.reorderPages}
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
