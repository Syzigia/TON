"use client"

import { memo, type MouseEvent, type RefObject } from "react"
import { File, FileAudio, FileImage, FileText, FileVideo } from "lucide-react"

import { cn } from "@/lib/utils"
import { getFileTypeLabel } from "@/lib/format-utils"
import {
  hoverLiftEnter,
  hoverLiftLeave,
} from "@/hooks/use-gsap-dashboard"
import { FolderCard } from "@/components/workspace/folder-card"
import { VideoCard } from "@/components/workspace/video-card"
import { ImageCard } from "@/components/workspace/image-card"
import { AudioCard } from "@/components/workspace/audio-card"
import { PdfCard } from "@/components/workspace/pdf-card"
import { TextCard } from "@/components/workspace/text-card"
import { OtherFileCard } from "@/components/workspace/other-file-card"
import type {
  ProjectFileKind,
  ProjectFileWithUrls,
  WorkspaceCardItem,
} from "@/types/workspace"

function getColumnWidthClass(colIdx: number, columnCount: number): string {
  if (columnCount === 3) {
    return colIdx === 1 ? "w-[42%]" : "w-[29%]"
  }
  if (columnCount === 2) {
    return colIdx === 0 ? "w-[46%]" : "w-[54%]"
  }
  return "w-full"
}

type WorkspaceGridProps = {
  projectId: string
  filesLoading: boolean
  columnCount: number
  activeWorkspacePath: string | null
  visibleWorkspaceItems: WorkspaceCardItem[]
  columns: WorkspaceCardItem[][]
  selectedFilePathSet: ReadonlySet<string>
  selectedFolderKeySet: ReadonlySet<string>
  mediaDurations: Record<string, number>
  imageMetadata: Record<string, { width: number; height: number }>
  playingCardVideoPath: string | null
  playingAudioPath: string | null
  scrollContainerRef: RefObject<HTMLDivElement | null>
  gridRef: RefObject<HTMLDivElement | null>
  onColumnRefChange: (index: number, element: HTMLElement | null) => void
  onWorkspaceBackgroundClick: (event: MouseEvent<HTMLElement>) => void
  onToggleFolderSelection: (
    folderKey: string,
    event: MouseEvent<HTMLElement>
  ) => void
  onNavigateToFolder: (folderKey: string) => void
  onToggleFileSelection: (
    filePath: string,
    event: MouseEvent<HTMLElement>
  ) => void
  onOpenFilePreview: (file: ProjectFileWithUrls) => Promise<void>
  onToggleCardVideoPlayback: (file: ProjectFileWithUrls) => Promise<void>
  onOpenVideoFullscreen: (file: ProjectFileWithUrls) => Promise<void>
  onRegisterDuration: (path: string, duration: number) => void
  onVideoPlayStateChange: (path: string, playing: boolean) => void
  onSetCardVideoRef: (path: string, element: HTMLVideoElement | null) => void
  onRegisterImageMetadata: (
    path: string,
    width: number,
    height: number
  ) => void
  onToggleAudioPlayback: (file: ProjectFileWithUrls) => Promise<void>
  onAudioPlayStateChange: (path: string, playing: boolean) => void
  onSetAudioRef: (path: string, element: HTMLAudioElement | null) => void
}

type WorkspaceFileCardProps = {
  projectId: string
  file: ProjectFileWithUrls
  isSelected: boolean
  mediaDuration: number | undefined
  imageMetadata: { width: number; height: number } | undefined
  isVideoPlaying: boolean
  isAudioPlaying: boolean
  onToggleFileSelection: (
    filePath: string,
    event: MouseEvent<HTMLElement>
  ) => void
  onOpenFilePreview: (file: ProjectFileWithUrls) => Promise<void>
  onToggleCardVideoPlayback: (file: ProjectFileWithUrls) => Promise<void>
  onOpenVideoFullscreen: (file: ProjectFileWithUrls) => Promise<void>
  onRegisterDuration: (path: string, duration: number) => void
  onVideoPlayStateChange: (path: string, playing: boolean) => void
  onSetCardVideoRef: (path: string, element: HTMLVideoElement | null) => void
  onRegisterImageMetadata: (
    path: string,
    width: number,
    height: number
  ) => void
  onToggleAudioPlayback: (file: ProjectFileWithUrls) => Promise<void>
  onAudioPlayStateChange: (path: string, playing: boolean) => void
  onSetAudioRef: (path: string, element: HTMLAudioElement | null) => void
}

function renderFileTypeIcon(kind: ProjectFileKind) {
  switch (kind) {
    case "pdf":
      return <FileText className="size-3" />
    case "image":
      return <FileImage className="size-3" />
    case "video":
      return <FileVideo className="size-3" />
    case "audio":
      return <FileAudio className="size-3" />
    case "text":
      return <FileText className="size-3" />
    default:
      return <File className="size-3" />
  }
}

const WorkspaceFileCard = memo(function WorkspaceFileCard({
  projectId,
  file,
  isSelected,
  mediaDuration,
  imageMetadata,
  isVideoPlaying,
  isAudioPlaying,
  onToggleFileSelection,
  onOpenFilePreview,
  onToggleCardVideoPlayback,
  onOpenVideoFullscreen,
  onRegisterDuration,
  onVideoPlayStateChange,
  onSetCardVideoRef,
  onRegisterImageMetadata,
  onToggleAudioPlayback,
  onAudioPlayStateChange,
  onSetAudioRef,
}: WorkspaceFileCardProps) {
  return (
    <article
      onClick={(event) => onToggleFileSelection(file.path, event)}
      onDoubleClick={(event) => {
        event.stopPropagation()
        void onOpenFilePreview(file)
      }}
      onMouseEnter={(event) =>
        isSelected
          ? hoverLiftEnter(event.currentTarget, {
              y: -4,
              scale: 1.06,
              shadow:
                "0 0 40px rgba(1,170,153,0.7), 0 0 80px rgba(1,170,153,0.35), 0 22px 44px rgba(0,0,0,0.4)",
            })
          : hoverLiftEnter(event.currentTarget, {
              y: -4,
              scale: 1.02,
              shadow: "0 22px 44px rgba(0,0,0,0.45)",
            })
      }
      onMouseLeave={(event) =>
        isSelected
          ? hoverLiftLeave(event.currentTarget, {
              shadow:
                "0 0 20px rgba(1,170,153,0.6), 0 0 40px rgba(1,170,153,0.3), 0 8px 24px rgba(0,0,0,0.5)",
            })
          : hoverLiftLeave(event.currentTarget)
      }
      data-workspace-card="true"
      data-card-key={file.path}
      className={cn(
        "group relative cursor-pointer overflow-hidden rounded-xl border bg-[#1b2025]",
        "transition-all duration-300 ease-out will-change-transform",
        isSelected
          ? "scale-[1.06] border-[#01aa99]"
          : "scale-100 border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.4)]"
      )}
      style={
        isSelected
          ? {
              boxShadow: `
                inset 0 1px 0 0 rgba(255,255,255,0.5),
                inset 0 -1px 0 0 rgba(1,170,153,0.3),
                0 0 0 1px rgba(1,170,153,0.8),
                0 0 20px rgba(1,170,153,0.6),
                0 0 40px rgba(1,170,153,0.3),
                0 8px 24px rgba(0,0,0,0.5)
              `,
            }
          : undefined
      }
    >
      {isSelected && (
        <>
          <div
            className="pointer-events-none absolute top-0 right-0 left-0 z-30"
            style={{
              height: "4px",
              background: `linear-gradient(
                180deg,
                rgba(255,255,255,0.9) 0%,
                rgba(255,255,255,0.6) 30%,
                rgba(20,201,183,0.5) 60%,
                transparent 100%
              )`,
            }}
          />

          <div
            className="pointer-events-none absolute inset-0 z-30 rounded-xl"
            style={{
              background: `linear-gradient(
                180deg,
                rgba(255,255,255,0.15) 0%,
                rgba(20,201,183,0.1) 20%,
                transparent 50%
              )`,
            }}
          />

          <div
            className="pointer-events-none absolute top-0 right-2 left-2 z-30"
            style={{
              height: "1px",
              background: `linear-gradient(
                90deg,
                transparent 0%,
                rgba(255,255,255,0.8) 15%,
                rgba(255,255,255,1) 50%,
                rgba(255,255,255,0.8) 85%,
                transparent 100%
              )`,
            }}
          />

          <div
            className="pointer-events-none absolute inset-[2px] z-30 rounded-lg"
            style={{
              boxShadow: "inset 0 0 20px rgba(1,170,153,0.2)",
            }}
          />
        </>
      )}

      <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-[#d3dee3]">
        {renderFileTypeIcon(file.kind)}
        {getFileTypeLabel(file.kind)}
      </div>

      {file.kind === "video" ? (
        <VideoCard
          file={file}
          fileDuration={mediaDuration}
          isPlaying={isVideoPlaying}
          onTogglePlayback={onToggleCardVideoPlayback}
          onExpandFullscreen={onOpenVideoFullscreen}
          onRegisterDuration={onRegisterDuration}
          onPlayStateChange={onVideoPlayStateChange}
          cardVideoRef={onSetCardVideoRef}
        />
      ) : file.kind === "image" ? (
        <ImageCard
          projectId={projectId}
          file={file}
          imageMetadata={imageMetadata}
          onOpenPreview={onOpenFilePreview}
          onRegisterImageMetadata={onRegisterImageMetadata}
        />
      ) : file.kind === "pdf" ? (
        <PdfCard file={file} onOpenPreview={onOpenFilePreview} />
      ) : file.kind === "audio" ? (
        <AudioCard
          file={file}
          fileDuration={mediaDuration}
          isPlaying={isAudioPlaying}
          onTogglePlayback={onToggleAudioPlayback}
          onRegisterDuration={onRegisterDuration}
          onPlayStateChange={onAudioPlayStateChange}
          audioRef={onSetAudioRef}
        />
      ) : file.kind === "text" ? (
        <TextCard file={file} onOpenPreview={onOpenFilePreview} />
      ) : (
        <OtherFileCard file={file} />
      )}
    </article>
  )
})

export function WorkspaceGrid({
  projectId,
  filesLoading,
  columnCount,
  activeWorkspacePath,
  visibleWorkspaceItems,
  columns,
  selectedFilePathSet,
  selectedFolderKeySet,
  mediaDurations,
  imageMetadata,
  playingCardVideoPath,
  playingAudioPath,
  scrollContainerRef,
  gridRef,
  onColumnRefChange,
  onWorkspaceBackgroundClick,
  onToggleFolderSelection,
  onNavigateToFolder,
  onToggleFileSelection,
  onOpenFilePreview,
  onToggleCardVideoPlayback,
  onOpenVideoFullscreen,
  onRegisterDuration,
  onVideoPlayStateChange,
  onSetCardVideoRef,
  onRegisterImageMetadata,
  onToggleAudioPlayback,
  onAudioPlayStateChange,
  onSetAudioRef,
}: WorkspaceGridProps) {
  return (
    <section
      ref={scrollContainerRef}
      data-onboarding="select-files"
      className="relative min-h-0 w-full flex-1 overflow-y-auto pb-[110px]"
    >
      {filesLoading ? (
        <div className="flex w-full gap-2 px-2">
          {Array.from({ length: columnCount }).map((_, colIdx) => (
            <div
              key={`skel-col-${colIdx}`}
              className={cn(
                "flex flex-col gap-2",
                getColumnWidthClass(colIdx, columnCount)
              )}
            >
              {[180, 260, 120, 200]
                .slice(0, colIdx === 1 ? 4 : 3)
                .map((height, index) => (
                  <div
                    key={`skel-${colIdx}-${index}`}
                    className="fluid-skeleton rounded-2xl border border-white/10 bg-black/22"
                    style={{ height }}
                  />
                ))}
            </div>
          ))}
        </div>
      ) : visibleWorkspaceItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-black/20 p-8 text-sm text-[#8a999f]">
          {activeWorkspacePath
            ? "This folder has no files yet."
            : "No files in this project. Upload PDFs, images, videos, or audio to get started."}
        </div>
      ) : (
        <div
          ref={gridRef}
          key={activeWorkspacePath ?? "root-workspace"}
          className="flex w-full gap-2 px-2"
          onClick={onWorkspaceBackgroundClick}
        >
          {columns.map((colItems, colIdx) => (
            <div
              key={`col-${colIdx}`}
              ref={(element) => {
                onColumnRefChange(colIdx, element)
              }}
              className={cn(
                "flex flex-col gap-2",
                getColumnWidthClass(colIdx, columnCount)
              )}
            >
              {colItems.map((item) => {
                if (item.type === "folder") {
                  return (
                    <FolderCard
                      key={`folder-${item.key}`}
                      folderKey={item.key}
                      label={item.label}
                      count={item.count}
                      isSelected={selectedFolderKeySet.has(item.key)}
                      onToggleSelection={onToggleFolderSelection}
                      onNavigate={onNavigateToFolder}
                    />
                  )
                }

                const file = item.file

                return (
                  <WorkspaceFileCard
                    key={file.path}
                    projectId={projectId}
                    file={file}
                    isSelected={selectedFilePathSet.has(file.path)}
                    mediaDuration={mediaDurations[file.path]}
                    imageMetadata={imageMetadata[file.path]}
                    isVideoPlaying={playingCardVideoPath === file.path}
                    isAudioPlaying={playingAudioPath === file.path}
                    onToggleFileSelection={onToggleFileSelection}
                    onOpenFilePreview={onOpenFilePreview}
                    onToggleCardVideoPlayback={onToggleCardVideoPlayback}
                    onOpenVideoFullscreen={onOpenVideoFullscreen}
                    onRegisterDuration={onRegisterDuration}
                    onVideoPlayStateChange={onVideoPlayStateChange}
                    onSetCardVideoRef={onSetCardVideoRef}
                    onRegisterImageMetadata={onRegisterImageMetadata}
                    onToggleAudioPlayback={onToggleAudioPlayback}
                    onAudioPlayStateChange={onAudioPlayStateChange}
                    onSetAudioRef={onSetAudioRef}
                  />
                )
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
