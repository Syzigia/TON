"use client"

import dynamic from "next/dynamic"
import { useParams, useRouter } from "next/navigation"
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { ArrowLeft, RefreshCw, ShieldAlert, Trash2, Upload } from "lucide-react"

import { OnboardingManual } from "@/components/onboarding/onboarding-manual"
import { useOnboarding } from "@/components/onboarding/onboarding-provider"
import { Button } from "@/components/ui/button"
import { WorkspaceGrid } from "@/components/workspace/workspace-grid"
import { WorkspaceToolbar } from "@/components/workspace/workspace-toolbar"
import { cn } from "@/lib/utils"
import { formatBytes } from "@/lib/format-utils"
import {
  distributeToColumns,
  estimateItemHeight,
} from "@/hooks/project-workspace-utils"
import { useProjectChat } from "@/hooks/use-project-chat"
import { useProjectFiles } from "@/hooks/use-project-files"
import { useProjectRealtime } from "@/hooks/use-project-realtime"
import { useProjectUploads } from "@/hooks/use-project-uploads"
import { useWorkspaceSelection } from "@/hooks/use-workspace-selection"
import {
  gsap,
  prefersReducedMotion,
  pulseGlow,
  setupColumnParallax,
} from "@/hooks/use-gsap-dashboard"
import type {
  ChatRecord,
  Project,
  ProjectFileWithUrls,
} from "@/types/workspace"

const FilePreviewModal = dynamic(
  () =>
    import("@/components/workspace/file-preview-modal").then((module) => ({
      default: module.FilePreviewModal,
    })),
  { ssr: false }
)

const FullscreenVideoDialog = dynamic(
  () =>
    import("@/components/workspace/fullscreen-video-dialog").then((module) => ({
      default: module.FullscreenVideoDialog,
    })),
  { ssr: false }
)

const BugReportButton = dynamic(
  () =>
    import("@/components/bug-report/bug-report-button").then((module) => ({
      default: module.BugReportButton,
    })),
  { ssr: false }
)

const ProjectChatController = dynamic(
  () =>
    import("@/components/chat/project-chat-controller").then((module) => ({
      default: module.ProjectChatController,
    })),
  { ssr: false }
)

const ApprovalPanel = dynamic(
  () =>
    import("@/components/chat/approval-panel").then((module) => ({
      default: module.ApprovalPanel,
    })),
  { ssr: false }
)

type ProjectWorkspaceClientProps = {
  initialProject: Project
  initialChats: ChatRecord[]
  initialFiles: ProjectFileWithUrls[]
  initialChatId?: string | null
}

export default function ProjectWorkspaceClient({
  initialProject,
  initialChats,
  initialFiles,
  initialChatId = null,
}: ProjectWorkspaceClientProps) {
  const { projectId } = useParams<{ projectId: string }>()
  const router = useRouter()
  const onboarding = useOnboarding()
  const { suggestedPrompt, setSuggestedPrompt } = onboarding

  const [requireApproval, setRequireApproval] = useState(false)
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false)
  const [approvalPanelRequested, setApprovalPanelRequested] = useState(false)
  const [chatControllerRequested, setChatControllerRequested] = useState(false)
  const [columnCount, setColumnCount] = useState(3)
  const [justAddedKeys, setJustAddedKeys] = useState<Record<string, number>>({})

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bentoGridRef = useRef<HTMLDivElement>(null)
  const prevWorkspacePathRef = useRef<string | null>(null)
  const prevCardKeysRef = useRef<Set<string>>(new Set())
  const projectHeaderRef = useRef<HTMLDivElement>(null)
  const bentoLabelRef = useRef<HTMLDivElement>(null)
  const pageEntranceRef = useRef(false)
  const columnRefs = useRef<(HTMLElement | null)[]>([])

  const handleBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back()
      return
    }

    router.push("/dashboard")
  }, [router])

  const {
    filesByPath,
    filesLoading,
    ensureFileUrls,
    fullscreenVideoFile,
    handleAudioPlayStateChange,
    handleVideoPlayStateChange,
    imageMetadata,
    loadProjectFiles,
    mediaDurations,
    openFilePreview,
    openVideoFullscreen,
    playingAudioPath,
    playingCardVideoPath,
    previewFile,
    previewPath,
    projectFiles,
    refreshProjectFilesIncrementally,
    registerDuration,
    registerImageMetadata,
    setAudioRef,
    setCardVideoRef,
    setPreviewPath,
    setProjectFiles,
    setVideoFullscreenPath,
    toggleAudioPlayback,
    toggleCardVideoPlayback,
    videoFullscreenPath,
  } = useProjectFiles({
    projectId,
    initialFiles,
  })

  const {
    activeWorkspacePath,
    breadcrumbs,
    clearSelection,
    clearSelectionIfWorkspaceBackground,
    navigateToFolder,
    navigateUp,
    selectedFile,
    selectedFilePaths,
    selectedFiles,
    selectedFolderKeys,
    selectedWorkspaceCount,
    selectedWorkspaceLabel,
    selectSingleFile,
    setActiveWorkspacePath,
    toggleFileSelection,
    toggleFolderSelection,
    visibleWorkspaceItems,
  } = useWorkspaceSelection({
    projectFiles,
    filesByPath,
    onFirstFileSelected: () => {
      if (onboarding.active && onboarding.stepName === "select-files") {
        onboarding.nextStep()
      }
    },
  })

  const {
    activeChat,
    approvalsLoading,
    chatExpanded,
    chatList,
    createChat,
    deleteChat,
    handleApprovalDecision,
    handleSend,
    hasUnread,
    input,
    isLoading,
    messages,
    messagesEndRef,
    pendingApprovals,
    refreshApprovals,
    selectChat,
    setChatExpanded,
    setInput,
    status,
  } = useProjectChat({
    projectId,
    initialChats,
    initialChatId,
    requireApproval,
    selectedFile,
    selectedFiles,
    onMessageStarted: () => {
      if (onboarding.active && onboarding.stepName === "chat-with-files") {
        onboarding.nextStep()
      }
    },
  })

  const handleSetChatExpanded = useCallback(
    (next: boolean) => {
      if (next) {
        setChatControllerRequested(true)
      }
      setChatExpanded(next)
    },
    [setChatExpanded]
  )

  const handleApprovalDialogOpenChange = useCallback((next: boolean) => {
    if (next) {
      setApprovalPanelRequested(true)
    }
    setApprovalDialogOpen(next)
  }, [])

  const highlightPaths = useCallback((paths: string[]) => {
    if (!paths.length) return

    const expiresAt = Date.now() + 2600
    startTransition(() => {
      setJustAddedKeys((prev) => {
        const next = { ...prev }
        for (const path of paths) {
          next[path] = expiresAt
        }
        return next
      })
    })
  }, [])

  const {
    completedUploads,
    deleteSelectedFiles,
    deletingFiles,
    fileInputRef,
    handleUpload,
    totalUploadBytes,
    totalUploads,
    uploadProgress,
    uploadedBytes,
    uploading,
  } = useProjectUploads({
    projectId,
    projectFiles,
    selectedFilePaths,
    selectedFolderKeys,
    onFilesMerged: setProjectFiles,
    onFilesDeleted: () => {
      clearSelection()
      void loadProjectFiles({
        autoSelectNew: false,
        eventType: "files_updated",
        background: true,
      })
    },
    onSelectUploadedPath: selectSingleFile,
    onSetActiveWorkspacePath: setActiveWorkspacePath,
    onHighlightPaths: highlightPaths,
    onUploadCompleted: () => {
      if (onboarding.active && onboarding.stepName === "upload-files") {
        onboarding.nextStep()
      }
    },
  })

  useProjectRealtime({
    projectId,
    onHighlightPaths: highlightPaths,
    loadProjectFiles,
    refreshProjectFilesIncrementally,
  })

  const columns = useMemo(
    () =>
      distributeToColumns(visibleWorkspaceItems, columnCount, (item) =>
        estimateItemHeight(item, 300, imageMetadata)
      ),
    [columnCount, imageMetadata, visibleWorkspaceItems]
  )

  const selectedFilePathSet = useMemo(
    () => new Set(selectedFilePaths),
    [selectedFilePaths]
  )
  const selectedFolderKeySet = useMemo(
    () => new Set(selectedFolderKeys),
    [selectedFolderKeys]
  )

  const prewarmPreviewPaths = useMemo(() => {
    const paths: string[] = []

    for (const item of visibleWorkspaceItems) {
      if (item.type !== "file") continue

      const file = item.file
      const canPreviewInline =
        file.kind === "video" ||
        file.kind === "audio" ||
        file.kind === "pdf" ||
        file.kind === "text"

      if (!canPreviewInline || (file.inlineUrl && file.downloadUrl)) {
        continue
      }

      paths.push(file.path)
      if (paths.length >= 18) break
    }

    return paths
  }, [visibleWorkspaceItems])

  useEffect(() => {
    if (!prewarmPreviewPaths.length) return

    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number }
      ) => number
      cancelIdleCallback?: (handle: number) => void
    }

    let cancelled = false
    const prewarm = () => {
      if (!cancelled) {
        void ensureFileUrls(prewarmPreviewPaths)
      }
    }

    if (typeof idleWindow.requestIdleCallback === "function") {
      const idleHandle = idleWindow.requestIdleCallback(prewarm, {
        timeout: 900,
      })

      return () => {
        cancelled = true
        idleWindow.cancelIdleCallback?.(idleHandle)
      }
    }

    const timeoutId = window.setTimeout(prewarm, 160)
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [ensureFileUrls, prewarmPreviewPaths])

  useEffect(() => {
    const update = () => {
      const width = window.innerWidth
      if (width < 768) {
        setColumnCount(1)
      } else if (width < 1280) {
        setColumnCount(2)
      } else {
        setColumnCount(3)
      }
    }

    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  useEffect(() => {
    if (!suggestedPrompt) return

    setInput(suggestedPrompt)
    setSuggestedPrompt(null)
    startTransition(() => {
      handleSetChatExpanded(true)
    })
  }, [handleSetChatExpanded, setInput, setSuggestedPrompt, suggestedPrompt])

  useEffect(() => {
    startTransition(() => {
      handleSetChatExpanded(false)
    })
  }, [activeWorkspacePath, handleSetChatExpanded])

  useEffect(() => {
    if (prefersReducedMotion()) {
      prevWorkspacePathRef.current = activeWorkspacePath
      return
    }

    const grid = bentoGridRef.current
    if (!grid) return

    const allCards = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-workspace-card]")
    )
    if (allCards.length === 0) return

    const prevPath = prevWorkspacePathRef.current
    const didNavigate = prevPath !== activeWorkspacePath
    prevWorkspacePathRef.current = activeWorkspacePath

    const currentKeys = new Set(
      allCards.map((card) => card.dataset.cardKey ?? "")
    )
    gsap.set(allCards, { clearProps: "opacity,x,y,scale" })

    if (didNavigate) {
      gsap.set(allCards, { opacity: 0, x: 40, scale: 0.96 })
      gsap.to(allCards, {
        opacity: 1,
        x: 0,
        scale: 1,
        stagger: {
          amount: Math.min(allCards.length * 0.06, 0.5),
          from: "random",
        },
        duration: 0.45,
        ease: "back.out(1.5)",
        overwrite: true,
      })
    } else {
      const prevKeys = prevCardKeysRef.current
      const newCards = allCards.filter(
        (card) => !prevKeys.has(card.dataset.cardKey ?? "")
      )

      if (newCards.length > 0 && newCards.length < allCards.length) {
        gsap.set(newCards, { opacity: 0, y: 24, scale: 0.92 })
        gsap.to(newCards, {
          opacity: 1,
          y: 0,
          scale: 1,
          stagger: 0.06,
          duration: 0.5,
          ease: "back.out(1.7)",
          overwrite: true,
        })
      } else if (newCards.length === allCards.length) {
        gsap.set(allCards, { opacity: 0, y: 30, scale: 0.96 })
        gsap.to(allCards, {
          opacity: 1,
          y: 0,
          scale: 1,
          stagger: {
            amount: Math.min(allCards.length * 0.06, 0.5),
            from: "random",
          },
          duration: 0.45,
          ease: "back.out(1.5)",
          overwrite: true,
        })
      }
    }

    prevCardKeysRef.current = currentKeys
  }, [activeWorkspacePath, visibleWorkspaceItems])

  useEffect(() => {
    if (prefersReducedMotion()) return

    const grid = bentoGridRef.current
    if (!grid) return

    const keys = Object.keys(justAddedKeys)
    if (!keys.length) return

    for (const key of keys) {
      const card = grid.querySelector<HTMLElement>(
        `[data-card-key="${CSS.escape(key)}"]`
      )

      if (card && !card.dataset.glowFired) {
        card.dataset.glowFired = "1"
        pulseGlow(card)
      }
    }
  }, [justAddedKeys])

  useEffect(() => {
    if (filesLoading || pageEntranceRef.current) return
    pageEntranceRef.current = true

    if (prefersReducedMotion()) {
      return
    }

    const timeline = gsap.timeline()

    if (projectHeaderRef.current) {
      timeline.from(projectHeaderRef.current, {
        y: -15,
        opacity: 0,
        duration: 0.35,
        ease: "power2.out",
      })
    }

    if (bentoLabelRef.current) {
      timeline.from(
        bentoLabelRef.current,
        { x: -10, opacity: 0, duration: 0.25, ease: "power2.out" },
        "-=0.15"
      )
    }
  }, [filesLoading])

  useEffect(() => {
    const scroller = scrollContainerRef.current
    if (!scroller) return

    const cols = columnRefs.current.filter(Boolean) as HTMLElement[]
    if (cols.length < 2) return

    return setupColumnParallax(scroller, cols, {
      intensity: 0.012,
      maxOffset: 24,
    })
  }, [columnCount, visibleWorkspaceItems])

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      setJustAddedKeys((prev) => {
        let changed = false
        const next: Record<string, number> = {}

        for (const [key, expiresAt] of Object.entries(prev)) {
          if (expiresAt > now) {
            next[key] = expiresAt
          } else {
            changed = true
          }
        }

        return changed ? next : prev
      })
    }, 1200)

    return () => clearInterval(interval)
  }, [])

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleUpload}
      />

      <div ref={projectHeaderRef} className="shrink-0 py-3 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleBack}
              className="rounded-lg border border-white/10 bg-black/20 text-[#9cadb4] hover:border-[#01aa99]/40 hover:bg-[#142327] hover:text-[#b8f2ed]"
            >
              <ArrowLeft className="size-4" />
            </Button>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.24em] text-[#728088]">
                CURRENT PROJECT
              </p>
              <h1 className="truncate text-base font-semibold text-[#e8f1f4] sm:text-lg">
                {initialProject.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={requireApproval ? "default" : "outline"}
              size="sm"
              onClick={() => setRequireApproval((value) => !value)}
              className="h-9 rounded-lg"
            >
              <ShieldAlert className="size-3.5" />
              {requireApproval ? "Approvals on" : "Approvals off"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (activeChat) {
                  void refreshApprovals(activeChat.id)
                }
                handleApprovalDialogOpenChange(true)
              }}
              className="h-9 rounded-lg"
            >
              Pending approvals ({pendingApprovals.length})
            </Button>

            <span className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-[#90a0a7]">
              {isLoading ? "PROCESSING" : "SYSTEM_ONLINE"}
            </span>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                void loadProjectFiles()
              }}
              className="h-9 rounded-lg border border-white/12 bg-black/20 px-3 text-[10px] font-semibold tracking-[0.16em] text-[#c5d2d8] hover:bg-black/35"
            >
              <RefreshCw
                className={cn("size-3.5", filesLoading && "animate-spin")}
              />
              RELOAD
            </Button>

            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              data-onboarding="upload-files"
              className="h-9 rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#031918] shadow-[0_0_20px_rgba(0,169,152,0.25)] hover:from-[#2ad3c2] hover:to-[#0da99b]"
            >
              <Upload className="size-3.5" />
              {uploading ? "UPLOADING" : "UPLOAD FILES"}
            </Button>

            {selectedWorkspaceCount > 0 && (
              <Button
                type="button"
                size="sm"
                disabled={deletingFiles}
                onClick={() => {
                  void deleteSelectedFiles()
                }}
                className="h-9 rounded-lg border border-[#b34b58]/65 bg-gradient-to-b from-[#f46b7d] to-[#c64559] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#22090d] shadow-[0_0_20px_rgba(220,80,100,0.24)] hover:from-[#ff7c8d] hover:to-[#db576a]"
              >
                <Trash2
                  className={cn("size-3.5", deletingFiles && "animate-pulse")}
                />
                {deletingFiles ? "DELETING" : "DELETE SELECTION"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {approvalPanelRequested ? (
        <ApprovalPanel
          open={approvalDialogOpen}
          loading={approvalsLoading}
          approvals={pendingApprovals}
          onOpenChange={handleApprovalDialogOpenChange}
          onRefresh={async () => {
            if (!activeChat) return
            await refreshApprovals(activeChat.id)
          }}
          onDecision={handleApprovalDecision}
        />
      ) : null}

      {uploading && (
        <div className="rounded-2xl border border-[#1ca094]/35 bg-[#122322]/85 px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs text-[#a3b6b7]">
            <span>
              Subiendo {completedUploads}/{totalUploads} archivo(s)
            </span>
            <span className="font-semibold text-[#d0ecea]">
              {uploadProgress}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/30">
            <div
              className="h-full bg-gradient-to-r from-[#19c2b3] to-[#0da093] transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <div className="mt-1 text-xs text-[#94aaab]">
            {formatBytes(uploadedBytes)} / {formatBytes(totalUploadBytes)}
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-0 overflow-hidden">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div ref={bentoLabelRef}>
            <WorkspaceToolbar
              projectId={projectId}
              activeWorkspacePath={activeWorkspacePath}
              breadcrumbs={breadcrumbs}
              visibleItemCount={visibleWorkspaceItems.length}
              selectedWorkspaceCount={selectedWorkspaceCount}
              selectedWorkspaceLabel={selectedWorkspaceLabel}
              onGoToRoot={() => setActiveWorkspacePath(null)}
              onNavigateToCrumb={setActiveWorkspacePath}
              onNavigateUp={navigateUp}
              onClearSelection={clearSelection}
            />
          </div>

          <WorkspaceGrid
            projectId={projectId}
            filesLoading={filesLoading}
            columnCount={columnCount}
            activeWorkspacePath={activeWorkspacePath}
            visibleWorkspaceItems={visibleWorkspaceItems}
            columns={columns}
            selectedFilePathSet={selectedFilePathSet}
            selectedFolderKeySet={selectedFolderKeySet}
            mediaDurations={mediaDurations}
            imageMetadata={imageMetadata}
            playingCardVideoPath={playingCardVideoPath}
            playingAudioPath={playingAudioPath}
            scrollContainerRef={scrollContainerRef}
            gridRef={bentoGridRef}
            onColumnRefChange={(index, element) => {
              columnRefs.current[index] = element
            }}
            onWorkspaceBackgroundClick={clearSelectionIfWorkspaceBackground}
            onToggleFolderSelection={toggleFolderSelection}
            onNavigateToFolder={navigateToFolder}
            onToggleFileSelection={toggleFileSelection}
            onOpenFilePreview={openFilePreview}
            onToggleCardVideoPlayback={toggleCardVideoPlayback}
            onOpenVideoFullscreen={openVideoFullscreen}
            onRegisterDuration={registerDuration}
            onVideoPlayStateChange={handleVideoPlayStateChange}
            onSetCardVideoRef={setCardVideoRef}
            onRegisterImageMetadata={registerImageMetadata}
            onToggleAudioPlayback={toggleAudioPlayback}
            onAudioPlayStateChange={handleAudioPlayStateChange}
            onSetAudioRef={setAudioRef}
          />

          {chatControllerRequested ? (
            <ProjectChatController
              expanded={chatExpanded}
              onSetExpanded={handleSetChatExpanded}
              chatList={chatList}
              activeChat={activeChat}
              onSelectChat={selectChat}
              onCreateChat={createChat}
              onDeleteChat={deleteChat}
              messages={messages}
              input={input}
              onInputChange={setInput}
              onSend={handleSend}
              isLoading={isLoading}
              status={status}
              messagesEndRef={messagesEndRef}
              selectedFiles={selectedFiles}
              onClearSelection={clearSelection}
              pendingApprovals={pendingApprovals}
              hasUnread={hasUnread}
              utilityControls={
                <>
                  <OnboardingManual variant="inline" />
                  <BugReportButton
                    variant="inline"
                    projectId={projectId}
                    chatId={activeChat?.id}
                    messages={messages}
                    selectedFiles={selectedFiles.map((file) => ({
                      path: file.path,
                      name: file.name,
                      kind: file.kind,
                    }))}
                  />
                </>
              }
            />
          ) : (
            <div className="absolute right-0 bottom-0 left-0 z-30 border-t border-r border-l border-white/10 bg-[#121516]/95 px-4 py-3 backdrop-blur-xl">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-[0.22em] text-[#7a8890]">
                    TON
                  </p>
                  <p className="truncate text-xs font-semibold text-[#dbe8ed]">
                    {hasUnread
                      ? "New activity available"
                      : pendingApprovals.length > 0
                        ? "Approvals pending"
                        : "Open chat when you need it"}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setChatControllerRequested(true)
                    handleSetChatExpanded(true)
                  }}
                  className="relative h-9 rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#031918] shadow-[0_0_20px_rgba(0,169,152,0.25)] hover:from-[#2ad3c2] hover:to-[#0da99b]"
                >
                  Open chat
                  {(hasUnread || pendingApprovals.length > 0) && (
                    <span className="ml-2 rounded-full bg-[#062623] px-1.5 py-0.5 text-[9px] font-bold text-[#7df2e4]">
                      {pendingApprovals.length > 0
                        ? pendingApprovals.length
                        : "new"}
                    </span>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <FilePreviewModal
        open={Boolean(previewPath)}
        projectId={projectId}
        file={previewFile}
        onOpenChange={(open) => {
          if (!open) setPreviewPath(null)
        }}
      />

      <FullscreenVideoDialog
        file={fullscreenVideoFile ?? null}
        open={Boolean(videoFullscreenPath)}
        onClose={() => setVideoFullscreenPath(null)}
      />
    </div>
  )
}
