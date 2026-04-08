"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useChat } from "@ai-sdk/react"
import { Button } from "@/components/ui/button"
import { ApprovalPanel } from "@/components/chat/approval-panel"
import { FilePreviewModal } from "@/components/workspace/file-preview-modal"
import { FullscreenVideoDialog } from "@/components/workspace/fullscreen-video-dialog"
import { FolderCard } from "@/components/workspace/folder-card"
import { VideoCard } from "@/components/workspace/video-card"
import { ImageCard } from "@/components/workspace/image-card"
import { AudioCard } from "@/components/workspace/audio-card"
import { PdfCard } from "@/components/workspace/pdf-card"
import { OtherFileCard } from "@/components/workspace/other-file-card"
import { TextCard } from "@/components/workspace/text-card"
import { cn } from "@/lib/utils"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import { useOnboarding } from "@/components/onboarding/onboarding-provider"
import {
  formatBytes,
  getFileTypeIcon,
  getFileTypeLabel,
} from "@/lib/format-utils"
import {
  gsap,
  pulseGlow,
  hoverLiftEnter,
  hoverLiftLeave,
  setupColumnParallax,
} from "@/hooks/use-gsap-dashboard"
import { ChatDock } from "@/components/workspace/chat-dock"
import { BugReportButton } from "@/components/bug-report/bug-report-button"
import { OnboardingManual } from "@/components/onboarding/onboarding-manual"
import { stripEphemeralContext } from "@/lib/chat-ephemeral-context"
import {
  filterVisibleAssistantParts,
  stripInternalCoordinatorFeedback,
} from "@/lib/internal-chat-feedback"
import type {
  ChatRecord,
  Project,
  ProjectFileKind,
  ProjectFileRecord,
  ProjectFileWithUrls,
  ProjectFilesResponse,
  ProjectFileUrlsResponse,
  ChatMessagesResponse,
  WorkspaceCardItem,
  LoadedChatMessages,
  PendingApproval,
  ApprovalsResponse,
  WorkspaceRealtimeEvent,
  LoadProjectFilesOptions,
} from "@/types/workspace"
import {
  ArrowLeft,
  ChevronRight,
  RefreshCw,
  Trash2,
  Upload,
  ShieldAlert,
  X,
} from "lucide-react"

const URL_EXPIRY_GUARD_MS = 25_000

function makeTitleFromMessage(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim()
  const maxLength = 64
  if (!normalized) return "Chat"
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1)}…`
    : normalized
}

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".avif",
  ".heic",
])

const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".avi",
  ".mkv",
  ".flv",
  ".wmv",
])

const AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
  ".flac",
  ".opus",
  ".aiff",
  ".wma",
])

function inferProjectFileKind(
  fileName: string,
  mimeType: string
): ProjectFileKind {
  const extIndex = fileName.lastIndexOf(".")
  const ext = extIndex >= 0 ? fileName.slice(extIndex).toLowerCase() : ""
  const mime = mimeType.toLowerCase()

  if (ext === ".pdf" || mime === "application/pdf") {
    return "pdf"
  }
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith("image/")) {
    return "image"
  }
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith("video/")) {
    return "video"
  }
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith("audio/")) {
    return "audio"
  }

  if (ext === ".txt" || mime === "text/plain") {
    return "text"
  }

  return "other"
}

/**
 * Estimate the visual height of a workspace item for the masonry column layout.
 * Used by the shortest-column distribution algorithm.
 */
function estimateItemHeight(
  item: WorkspaceCardItem,
  columnWidth: number,
  imageMeta: Record<string, { width: number; height: number }>
): number {
  if (item.type === "folder") return 180

  const file = item.file
  switch (file.kind) {
    case "image": {
      const meta = imageMeta[file.path]
      if (meta && meta.width > 0) {
        // Clamp portrait images to 3:4 ratio (same as ImageCard)
        const MIN_WIDTH_RATIO = 3 / 4
        const naturalRatio = meta.width / meta.height
        const clampedRatio = Math.max(naturalRatio, MIN_WIDTH_RATIO)
        return Math.min((1 / clampedRatio) * columnWidth, 420)
      }
      return Math.min(columnWidth, 420) // fallback: square, capped
    }
    case "video":
      return columnWidth * 0.5625 + 56 // 16:9 + info bar
    case "audio":
      return 96
    case "pdf":
      return Math.min(columnWidth * 1.2, 360)
    case "text":
      return 280 + 56 // preview area + info bar
    default:
      return 120
  }
}

/**
 * Distribute items across N columns using a shortest-column-first algorithm.
 * Returns an array of N arrays, each containing the items for that column.
 */
function distributeToColumns<T>(
  items: T[],
  columnCount: number,
  getHeight: (item: T) => number
): T[][] {
  if (columnCount <= 0) return []
  if (columnCount === 1) return [items]

  const columns: T[][] = Array.from({ length: columnCount }, () => [])
  const heights: number[] = new Array(columnCount).fill(0)

  for (const item of items) {
    let minIdx = 0
    for (let i = 1; i < columnCount; i++) {
      if (heights[i] < heights[minIdx]) minIdx = i
    }
    columns[minIdx].push(item)
    heights[minIdx] += getHeight(item)
  }

  return columns
}

/**
 * Column width class for the river layout.
 * 3 columns: 29% / 42% / 29% (center hero)
 * 2 columns: 46% / 54%
 * 1 column: 100%
 */
function getColumnWidthClass(colIdx: number, columnCount: number): string {
  if (columnCount === 3) {
    return colIdx === 1 ? "w-[42%]" : "w-[29%]"
  }
  if (columnCount === 2) {
    return colIdx === 0 ? "w-[46%]" : "w-[54%]"
  }
  return "w-full"
}

/** Extract the first path segment from a file path (the root folder name). */
function getRootFolderFromPath(path: string): string | null {
  const normalized = path.trim().replace(/\\/g, "/")
  const segments = normalized.split("/")
  if (segments.length > 1 && segments[0]) return segments[0]
  return null
}

/** Pretty-print a folder name: replace underscores/hyphens with spaces and title-case. */
function prettifyFolderName(folder: string): string {
  return folder.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function uploadFileWithProgress({
  url,
  file,
  contentType,
  onProgress,
}: {
  url: string
  file: File
  contentType: string
  onProgress: (loaded: number, total: number) => void
}): Promise<{ ok: boolean; status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    xhr.setRequestHeader(
      "Content-Type",
      contentType || file.type || "application/octet-stream"
    )

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded, event.total)
        return
      }
      onProgress(event.loaded, file.size)
    }

    xhr.onerror = () => {
      reject(new Error("Network/CORS error during direct upload"))
    }

    xhr.onabort = () => {
      reject(new Error("Upload aborted"))
    }

    xhr.onload = () => {
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        responseText: xhr.responseText || "",
      })
    }

    xhr.send(file)
  })
}

function mergeProjectFiles(
  current: ProjectFileWithUrls[],
  incoming: ProjectFileWithUrls[]
) {
  const map = new Map(current.map((file) => [file.path, file]))

  for (const next of incoming) {
    const previous = map.get(next.path)
    map.set(next.path, previous ? { ...previous, ...next } : next)
  }

  return Array.from(map.values()).sort((left, right) => {
    const order: Record<ProjectFileKind, number> = {
      video: 0,
      image: 1,
      pdf: 2,
      audio: 3,
      text: 4,
      other: 5,
    }

    const orderDiff = order[left.kind] - order[right.kind]
    if (orderDiff !== 0) return orderDiff

    const leftTime = left.modifiedAt ? new Date(left.modifiedAt).getTime() : 0
    const rightTime = right.modifiedAt
      ? new Date(right.modifiedAt).getTime()
      : 0
    if (leftTime !== rightTime) return rightTime - leftTime

    return left.name.localeCompare(right.name)
  })
}

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const onboarding = useOnboarding()
  const chatIdFromUrl = searchParams.get("chatId")

  const [project, setProject] = useState<Project | null>(null)
  const [chatList, setChatList] = useState<ChatRecord[]>([])
  const [activeChat, setActiveChat] = useState<ChatRecord | null>(null)
  const [input, setInput] = useState("")
  const [chatsLoaded, setChatsLoaded] = useState(false)
  const [requireApproval, setRequireApproval] = useState(false)
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false)
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>(
    []
  )
  const [approvalsLoading, setApprovalsLoading] = useState(false)

  const [projectFiles, setProjectFiles] = useState<ProjectFileWithUrls[]>([])
  const [filesLoading, setFilesLoading] = useState(true)
  const [selectedFilePaths, setSelectedFilePaths] = useState<string[]>([])
  const [selectedFolderKeys, setSelectedFolderKeys] = useState<string[]>([])
  const [activeWorkspacePath, setActiveWorkspacePath] = useState<string | null>(
    null
  )
  const [justAddedKeys, setJustAddedKeys] = useState<Record<string, number>>({})

  const [uploading, setUploading] = useState(false)
  const [deletingFiles, setDeletingFiles] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadedBytes, setUploadedBytes] = useState(0)
  const [totalUploadBytes, setTotalUploadBytes] = useState(0)
  const [completedUploads, setCompletedUploads] = useState(0)
  const [totalUploads, setTotalUploads] = useState(0)

  const [previewPath, setPreviewPath] = useState<string | null>(null)
  const [videoFullscreenPath, setVideoFullscreenPath] = useState<string | null>(
    null
  )

  const [chatExpanded, setChatExpanded] = useState(false)
  const [hasUnread, setHasUnread] = useState(false)
  const [playingAudioPath, setPlayingAudioPath] = useState<string | null>(null)
  const [playingCardVideoPath, setPlayingCardVideoPath] = useState<
    string | null
  >(null)
  const [mediaDurations, setMediaDurations] = useState<Record<string, number>>(
    {}
  )
  const [imageMetadata, setImageMetadata] = useState<
    Record<string, { width: number; height: number }>
  >({})

  // Column River layout: responsive column count
  const [columnCount, setColumnCount] = useState(3)

  useEffect(() => {
    const update = () => {
      const w = window.innerWidth
      if (w < 768) setColumnCount(1)
      else if (w < 1280) setColumnCount(2)
      else setColumnCount(3)
    }
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  // ── Auto-fill chat input from capabilities panel suggested prompt ──
  useEffect(() => {
    if (onboarding.suggestedPrompt) {
      setInput(onboarding.suggestedPrompt)
      onboarding.setSuggestedPrompt(null)
      setChatExpanded(true)
    }
  }, [onboarding.suggestedPrompt, onboarding.setSuggestedPrompt])

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bentoGridRef = useRef<HTMLDivElement>(null)
  const prevWorkspacePathRef = useRef<string | null>(null)
  const prevCardKeysRef = useRef<Set<string>>(new Set())
  const projectHeaderRef = useRef<HTMLDivElement>(null)
  const bentoLabelRef = useRef<HTMLDivElement>(null)
  const pageEntranceRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const loadMessagesRequestRef = useRef(0)
  const messageCacheRef = useRef<Record<string, UIMessage[]>>({})
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevMessagesLenRef = useRef(0)

  // Stores a pending message that should be sent once a newly created chat
  // becomes active and the useChat hook re-initializes with the correct chatId.
  const pendingSendRef = useRef<{
    text: string
    body: Record<string, unknown>
  } | null>(null)

  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({})
  const cardVideoRefs = useRef<Record<string, HTMLVideoElement | null>>({})

  const filesByPathRef = useRef<Map<string, ProjectFileWithUrls>>(new Map())
  const inFlightUrlPathsRef = useRef<Set<string>>(new Set())
  const eventSourceRef = useRef<EventSource | null>(null)
  const columnRefs = useRef<(HTMLElement | null)[]>([])

  const chatTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: {
          agentId: "coordinatorAgent",
          projectId,
          chatId: activeChat?.id,
          requireApproval,
        },
      }),
    [projectId, activeChat?.id, requireApproval]
  )

  const { messages, sendMessage, status, setMessages } = useChat({
    id: `project-${projectId}-chat-${activeChat?.id ?? "pending"}`,
    transport: chatTransport,
    onToolCall: async ({ toolCall }) => {
      const toolName = toolCall.toolName
      const toolCallId = toolCall.toolCallId
      const activeChatId = activeChat?.id

      if (!toolName || !toolCallId || !activeChatId) {
        return
      }

      void refreshApprovals(activeChatId)
    },
  })

  const cacheMessages = useCallback((chatId: string, nextMessages: UIMessage[]) => {
    messageCacheRef.current = {
      ...messageCacheRef.current,
      [chatId]: nextMessages,
    }
  }, [])

  const clearCachedMessages = useCallback((chatId: string) => {
    const next = { ...messageCacheRef.current }
    delete next[chatId]
    messageCacheRef.current = next
  }, [])

  // Flush a pending message that was queued while a new chat was being created.
  // At this point chatTransport has re-memoized with the correct chatId.
  useEffect(() => {
    const pending = pendingSendRef.current
    if (!pending || !activeChat?.id) return

    // Clear ref before sending to prevent double-sends on fast re-renders
    pendingSendRef.current = null
    sendMessage({ text: pending.text }, { body: pending.body })
  }, [activeChat?.id, sendMessage])

  async function refreshApprovals(chatId: string) {
    setApprovalsLoading(true)
    try {
      const res = await fetch(`/api/chat/approvals?chatId=${chatId}`)
      if (!res.ok) {
        setPendingApprovals([])
        return
      }
      const data = (await res.json()) as ApprovalsResponse
      setPendingApprovals(Array.isArray(data.pending) ? data.pending : [])
    } finally {
      setApprovalsLoading(false)
    }
  }

  async function handleApprovalDecision(
    approval: PendingApproval,
    decision: "approve" | "decline"
  ) {
    const response = await fetch("/api/chat/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: approval.chatId,
        runId: approval.runId,
        toolCallId: approval.toolCallId,
        decision,
      }),
    })

    if (!response.ok) {
      const details = await response.text().catch(() => "")
      alert(`Failed to ${decision} tool call. ${details}`)
      await refreshApprovals(approval.chatId)
      return
    }

    await response.text().catch(() => "")

    if (activeChat) {
      const loaded = await loadChatMessages(activeChat.id)
      if (loaded.ok) {
        setMessages(loaded.messages)
        cacheMessages(activeChat.id, loaded.messages)
      }
    }

    await refreshApprovals(approval.chatId)
  }

  const filesByPath = useMemo(() => {
    const map = new Map<string, ProjectFileWithUrls>()
    for (const file of projectFiles) {
      map.set(file.path, file)
    }
    return map
  }, [projectFiles])

  const selectedPrimaryPath = useMemo(
    () => selectedFilePaths[selectedFilePaths.length - 1] ?? null,
    [selectedFilePaths]
  )

  const selectedFile = useMemo(
    () =>
      selectedPrimaryPath
        ? (filesByPath.get(selectedPrimaryPath) ?? null)
        : null,
    [selectedPrimaryPath, filesByPath]
  )

  const selectedFiles = useMemo(
    () =>
      selectedFilePaths
        .map((path) => filesByPath.get(path))
        .filter((file): file is ProjectFileWithUrls => file != null),
    [selectedFilePaths, filesByPath]
  )

  const selectedWorkspaceCount =
    selectedFilePaths.length + selectedFolderKeys.length

  const selectedWorkspaceLabel = useMemo(() => {
    if (selectedWorkspaceCount === 0) return ""

    if (selectedWorkspaceCount === 1 && selectedFilePaths.length === 1) {
      return selectedFile?.name ?? "1 file selected"
    }

    if (selectedWorkspaceCount === 1 && selectedFolderKeys.length === 1) {
      const key = selectedFolderKeys[0]
      const label = prettifyFolderName(key ?? "")
      return label ? `${label} (folder)` : "1 folder selected"
    }

    return `${selectedWorkspaceCount} items selected`
  }, [
    selectedWorkspaceCount,
    selectedFilePaths.length,
    selectedFolderKeys,
    selectedFile,
  ])

  /**
   * Generic folder navigation: compute visible items (folders + files) at the
   * current `activeWorkspacePath` depth. Works for arbitrary nesting.
   */
  const visibleWorkspaceItems = useMemo<WorkspaceCardItem[]>(() => {
    const prefix = activeWorkspacePath ? `${activeWorkspacePath}/` : ""
    const folderCounts = new Map<string, number>()
    const directFiles: ProjectFileWithUrls[] = []

    for (const file of projectFiles) {
      // Only consider files under the current prefix
      if (prefix && !file.path.startsWith(prefix)) continue

      const relativePath = prefix ? file.path.slice(prefix.length) : file.path
      const slashIndex = relativePath.indexOf("/")

      if (slashIndex === -1) {
        // File is directly at this level
        directFiles.push(file)
      } else {
        // File is inside a subfolder
        const folderName = relativePath.slice(0, slashIndex)
        folderCounts.set(folderName, (folderCounts.get(folderName) ?? 0) + 1)
      }
    }

    const folders: WorkspaceCardItem[] = Array.from(folderCounts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([folderName, count]) => ({
        type: "folder",
        key: prefix ? `${prefix}${folderName}` : folderName,
        label: prettifyFolderName(folderName),
        count,
      }))

    const files: WorkspaceCardItem[] = directFiles.map((file) => ({
      type: "file",
      file,
    }))

    return [...folders, ...files]
  }, [activeWorkspacePath, projectFiles])

  // Column River: distribute items across columns using shortest-column-first
  const columns = useMemo(
    () =>
      distributeToColumns(visibleWorkspaceItems, columnCount, (item) =>
        estimateItemHeight(item, 300, imageMetadata)
      ),
    [visibleWorkspaceItems, columnCount, imageMetadata]
  )

  // ── GSAP card animations ─────────────────────────────────────────────
  // Navigation → animate ALL cards.  Incremental update → only NEW cards.
  useEffect(() => {
    const grid = bentoGridRef.current
    if (!grid) return

    const allCards = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-workspace-card]")
    )
    if (allCards.length === 0) return

    const prevPath = prevWorkspacePathRef.current
    const didNavigate = prevPath !== activeWorkspacePath
    prevWorkspacePathRef.current = activeWorkspacePath

    // Build current key set from DOM
    const currentKeys = new Set(allCards.map((c) => c.dataset.cardKey ?? ""))

    // Clear stale inline styles from previously interrupted tweens so cards
    // never remain visually hidden after incremental updates.
    gsap.set(allCards, { clearProps: "opacity,x,y,scale" })

    if (didNavigate) {
      // Full entrance – slide from right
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
      // Incremental – only animate cards whose key wasn't in the previous set
      const prevKeys = prevCardKeysRef.current
      const newCards = allCards.filter(
        (c) => !prevKeys.has(c.dataset.cardKey ?? "")
      )

      if (newCards.length > 0 && newCards.length < allCards.length) {
        // Only new ones: pop in from below with a slight scale bounce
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
        // All cards are new (e.g. first load) – full stagger entrance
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
      // else: nothing new → no animation (items may have been removed)
    }

    prevCardKeysRef.current = currentKeys
  }, [activeWorkspacePath, visibleWorkspaceItems])

  // Pulse glow for "just added" items
  useEffect(() => {
    const grid = bentoGridRef.current
    if (!grid) return

    const keys = Object.keys(justAddedKeys)
    if (keys.length === 0) return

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

  // ── GSAP page entrance timeline (one-time) ──
  useEffect(() => {
    if (filesLoading || pageEntranceRef.current) return
    pageEntranceRef.current = true

    const tl = gsap.timeline()

    const header = projectHeaderRef.current
    if (header) {
      tl.from(header, {
        y: -15,
        opacity: 0,
        duration: 0.35,
        ease: "power2.out",
      })
    }

    const label = bentoLabelRef.current
    if (label) {
      tl.from(
        label,
        { x: -10, opacity: 0, duration: 0.25, ease: "power2.out" },
        "-=0.15"
      )
    }

    // Bento cards are animated by the separate workspace effect above
  }, [filesLoading])

  // ── Chat overlay open/close animation ──────────────────────────────────
  /** Navigate up one directory level (or to root if already at top). */
  const navigateUp = useCallback(() => {
    if (!activeWorkspacePath) return
    const lastSlash = activeWorkspacePath.lastIndexOf("/")
    if (lastSlash === -1) {
      setActiveWorkspacePath(null)
    } else {
      setActiveWorkspacePath(activeWorkspacePath.slice(0, lastSlash))
    }
  }, [activeWorkspacePath])

  /** Breadcrumb segments for the current path. */
  const breadcrumbs = useMemo(() => {
    if (!activeWorkspacePath) return []
    const segments = activeWorkspacePath.split("/")
    return segments.map((segment, index) => ({
      label: prettifyFolderName(segment),
      path: segments.slice(0, index + 1).join("/"),
    }))
  }, [activeWorkspacePath])

  const previewFile = useMemo(
    () => (previewPath ? (filesByPath.get(previewPath) ?? null) : null),
    [previewPath, filesByPath]
  )

  const fullscreenVideoFile = useMemo(
    () =>
      videoFullscreenPath
        ? (filesByPath.get(videoFullscreenPath) ?? null)
        : null,
    [videoFullscreenPath, filesByPath]
  )

  const isLoading = status === "submitted" || status === "streaming"

  useEffect(() => {
    filesByPathRef.current = filesByPath
  }, [filesByPath])

  // Parallax effect for column river layout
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
    setSelectedFilePaths((prev) => prev.filter((path) => filesByPath.has(path)))
  }, [filesByPath])

  useEffect(() => {
    if (!selectedFilePaths.length) return
    if (!activeWorkspacePath) return
    setSelectedFilePaths((prev) =>
      prev.filter((path) => path.startsWith(`${activeWorkspacePath}/`))
    )
  }, [selectedFilePaths.length, activeWorkspacePath])

  useEffect(() => {
    if (activeWorkspacePath) {
      // When inside a folder, keep only folder keys that are subfolders of current path
      setSelectedFolderKeys((prev) =>
        prev.filter((key) => key.startsWith(`${activeWorkspacePath}/`))
      )
      return
    }

    // At root: keep only folder keys that correspond to visible folders
    const visibleFolderKeys = new Set(
      visibleWorkspaceItems
        .filter(
          (item): item is Extract<WorkspaceCardItem, { type: "folder" }> =>
            item.type === "folder"
        )
        .map((item) => item.key)
    )

    setSelectedFolderKeys((prev) =>
      prev.filter((key) => visibleFolderKeys.has(key))
    )
  }, [activeWorkspacePath, visibleWorkspaceItems])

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

  function toggleFileSelection(
    filePath: string,
    event: React.MouseEvent<HTMLElement>
  ) {
    const isMulti = event.shiftKey || event.metaKey || event.ctrlKey
    if (isMulti) {
      event.preventDefault()
    }

    setSelectedFilePaths((prev) => {
      if (!isMulti) {
        return [filePath]
      }

      if (prev.includes(filePath)) {
        return prev.filter((path) => path !== filePath)
      }

      return [...prev, filePath]
    })

    // Onboarding: advance to chat step after first file selection
    if (onboarding.active && onboarding.stepName === "select-files") {
      onboarding.nextStep()
    }
  }

  function clearSelectionIfWorkspaceBackground(
    event: React.MouseEvent<HTMLElement>
  ) {
    if (event.target !== event.currentTarget) return
    setSelectedFilePaths([])
    setSelectedFolderKeys([])
  }

  function toggleFolderSelection(
    folderKey: string,
    event: React.MouseEvent<HTMLElement>
  ) {
    event.stopPropagation()
    const isMulti = event.shiftKey || event.metaKey || event.ctrlKey

    if (!isMulti) {
      setSelectedFolderKeys([folderKey])
      setSelectedFilePaths([])
      return
    }

    setSelectedFolderKeys((prev) => {
      if (prev.includes(folderKey)) {
        return prev.filter((key) => key !== folderKey)
      }
      return [...prev, folderKey]
    })
  }

  async function deleteSelectedFiles() {
    if (
      (!selectedFilePaths.length && !selectedFolderKeys.length) ||
      deletingFiles
    ) {
      return
    }

    const folderPaths = selectedFolderKeys.flatMap((folderKey) =>
      projectFiles
        .filter((file) => file.path.startsWith(`${folderKey}/`))
        .map((file) => file.path)
    )

    const targetPaths = Array.from(
      new Set([...selectedFilePaths, ...folderPaths])
    )
    if (!targetPaths.length) return

    setDeletingFiles(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/files`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: targetPaths }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        const message =
          typeof data?.error === "string" ? data.error : "Could not delete"
        alert(message)
        return
      }

      setSelectedFilePaths([])
      setSelectedFolderKeys([])
      void loadProjectFiles({
        autoSelectNew: false,
        eventType: "files_updated",
        background: true,
      })
    } finally {
      setDeletingFiles(false)
    }
  }

  const ensureFileUrls = useCallback(
    async (candidatePaths: string[]) => {
      const uniquePaths = Array.from(
        new Set(
          candidatePaths.map((candidate) => candidate.trim()).filter(Boolean)
        )
      )

      const now = Date.now()
      const pathsToFetch = uniquePaths.filter((candidate) => {
        const file = filesByPathRef.current.get(candidate)

        const stale = file
          ? !file.inlineUrl ||
            !file.downloadUrl ||
            !file.urlExpiresAt ||
            file.urlExpiresAt - URL_EXPIRY_GUARD_MS <= now
          : true

        if (!stale) return false
        if (inFlightUrlPathsRef.current.has(candidate)) return false

        return true
      })

      if (!pathsToFetch.length) return

      for (const candidate of pathsToFetch) {
        inFlightUrlPathsRef.current.add(candidate)
      }

      try {
        const res = await fetch(`/api/projects/${projectId}/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths: pathsToFetch }),
        })

        if (!res.ok) {
          return
        }

        const data = (await res.json()) as ProjectFileUrlsResponse
        const urls = Array.isArray(data.urls) ? data.urls : []
        if (!urls.length) return

        const baseTime = Date.now()
        const urlMap = new Map(urls.map((entry) => [entry.path, entry]))

        setProjectFiles((prev) =>
          prev.map((file) => {
            const next = urlMap.get(file.path)
            if (!next) return file

            return {
              ...file,
              mimeType: next.mimeType || file.mimeType,
              inlineUrl: next.inlineUrl,
              downloadUrl: next.downloadUrl,
              urlExpiresAt: baseTime + next.expiresInSeconds * 1000,
            }
          })
        )
      } finally {
        for (const candidate of pathsToFetch) {
          inFlightUrlPathsRef.current.delete(candidate)
        }
      }
    },
    [projectId]
  )

  const loadProjectFiles = useCallback(
    async (options?: LoadProjectFilesOptions) => {
      if (!options?.background) {
        setFilesLoading(true)
      }

      try {
        const res = await fetch(`/api/projects/${projectId}/files`)
        if (!res.ok) {
          setProjectFiles([])
          return
        }

        const data = (await res.json()) as ProjectFilesResponse
        const incomingFiles = Array.isArray(data.files) ? data.files : []

        setProjectFiles((prev) => {
          const previousMap = new Map(prev.map((file) => [file.path, file]))

          return incomingFiles.map((file) => {
            const previous = previousMap.get(file.path)

            return {
              ...file,
              inlineUrl: previous?.inlineUrl ?? null,
              downloadUrl: previous?.downloadUrl ?? null,
              urlExpiresAt: previous?.urlExpiresAt ?? null,
            }
          })
        })

        if (options?.autoSelectNew && options.eventType !== "files_updated") {
          const incomingPathSet = new Set(
            incomingFiles.map((file) => file.path)
          )
          const hintedPaths = (options.eventPaths ?? []).filter((path) =>
            incomingPathSet.has(path)
          )

          // Highlight newly added files/folders but do NOT auto-navigate.
          // Auto-navigating into a folder while the user is browsing somewhere
          // else is disorienting — just show the highlight on the folder card.
          for (const p of hintedPaths) {
            setJustAddedKeys((prev) => ({
              ...prev,
              [p]: Date.now() + 2200,
            }))
          }

          for (const folder of options.eventFolders ?? []) {
            setJustAddedKeys((prev) => ({
              ...prev,
              [`folder-${folder}`]: Date.now() + 2200,
            }))
          }
        }

        if (
          options?.eventType === "files_added" &&
          options.eventPaths?.length
        ) {
          const imagePaths = new Set(
            incomingFiles
              .filter((file) => file.kind === "image")
              .map((file) => file.path)
          )

          for (const path of options.eventPaths) {
            if (imagePaths.has(path)) {
              setJustAddedKeys((prev) => ({
                ...prev,
                [path]: Date.now() + 2600,
              }))
            }
          }
        }

        setImageMetadata((prev) => {
          let changed = false
          const next = { ...prev }

          for (const file of incomingFiles) {
            if (
              file.kind !== "image" ||
              !file.imageWidth ||
              !file.imageHeight ||
              next[file.path]
            ) {
              continue
            }

            next[file.path] = {
              width: file.imageWidth,
              height: file.imageHeight,
            }
            changed = true
          }

          return changed ? next : prev
        })

        const filePathsNeedingUrls = incomingFiles
          .filter((file) => file.kind !== "image")
          .map((file) => file.path)

        void ensureFileUrls(filePathsNeedingUrls)
      } finally {
        if (!options?.background) {
          setFilesLoading(false)
        }
      }
    },
    [projectId, ensureFileUrls]
  )

  const loadChatMessages = useCallback(
    async (chatId: string): Promise<LoadedChatMessages> => {
      try {
        const res = await fetch(
          `/api/projects/${projectId}/chats/${chatId}/messages`
        )
        if (!res.ok) return { ok: false, messages: [] }

        const data = (await res.json()) as ChatMessagesResponse
        const stored = Array.isArray(data.messages) ? data.messages : []

        const uiMessages: UIMessage[] = stored.map((message) => {
          const visibleParts = Array.isArray(message.parts)
            ? filterVisibleAssistantParts(message.parts, message.role)
            : []
          const visibleNestedParts = Array.isArray(message.content?.parts)
            ? filterVisibleAssistantParts(message.content.parts, message.role)
            : []
          const visibleLegacyParts = Array.isArray(message.content?.content)
            ? filterVisibleAssistantParts(message.content.content, message.role)
            : []

          const textFromRootParts =
            visibleParts
              .filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const textFromParts =
            visibleNestedParts
              .filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const textFromLegacyContent =
            visibleLegacyParts
              .filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const rawText =
            textFromRootParts || textFromParts || textFromLegacyContent
          const text =
            message.role === "user"
              ? stripEphemeralContext(rawText)
              : stripInternalCoordinatorFeedback(rawText)

          const baseParts =
            visibleParts.length > 0
              ? visibleParts
              : visibleNestedParts.length > 0
                ? visibleNestedParts
                : visibleLegacyParts

          const normalizedParts = baseParts.map((part) => {
                if (
                  message.role === "user" &&
                  part.type === "text" &&
                  typeof part.text === "string"
                ) {
                  return {
                    ...part,
                    text: stripEphemeralContext(part.text),
                  }
                }
                return part
              })

          return {
            id: message.id,
            role: message.role,
            parts:
              normalizedParts.length > 0
                ? normalizedParts
                : text
                  ? [{ type: "text", text }]
                  : [],
          } as UIMessage
        })

        return { ok: true, messages: uiMessages }
      } catch {
        return { ok: false, messages: [] }
      }
    },
    [projectId]
  )

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // ── Unread notification: set hasUnread when new messages arrive while dock is collapsed
  useEffect(() => {
    if (messages.length > prevMessagesLenRef.current && !chatExpanded) {
      setHasUnread(true)
    }
    prevMessagesLenRef.current = messages.length
  }, [messages.length, chatExpanded])

  useEffect(() => {
    if (chatExpanded) setHasUnread(false)
  }, [chatExpanded])

  // ── Auto-collapse dock when navigating folders
  useEffect(() => {
    setChatExpanded(false)
  }, [activeWorkspacePath])

  useEffect(() => {
    let cancelled = false

    setChatsLoaded(false)

    Promise.all([
      fetch(`/api/projects/${projectId}`),
      fetch(`/api/projects/${projectId}/chats`),
    ])
      .then(async ([projectRes, chatsRes]) => {
        if (cancelled) return

        if (projectRes.ok) {
          const loadedProject = (await projectRes.json()) as Project
          setProject(loadedProject)
        } else {
          router.push("/dashboard")
          return
        }

        if (!chatsRes.ok) {
          setChatList([])
          setActiveChat(null)
          setMessages([])
          return
        }

        const chats = (await chatsRes.json()) as ChatRecord[]
        setChatList(chats)

        if (!chats.length) {
          setActiveChat(null)
          setMessages([])
          return
        }

        const selected =
          (chatIdFromUrl
            ? chats.find((chat) => chat.id === chatIdFromUrl)
            : null) ||
          chats[0] ||
          null

        setActiveChat(selected)
      })
      .finally(() => {
        if (!cancelled) {
          setChatsLoaded(true)
        }
      })

    return () => {
      cancelled = true
    }
  }, [projectId, router, chatIdFromUrl, setMessages])

  useEffect(() => {
    void loadProjectFiles()
  }, [loadProjectFiles])

  useEffect(() => {
    if (!projectId) return

    const source = new EventSource(`/api/projects/${projectId}/events`)
    eventSourceRef.current = source

    const onWorkspaceEvent = (event: MessageEvent) => {
      let parsed: WorkspaceRealtimeEvent | null = null
      try {
        parsed = JSON.parse(event.data) as WorkspaceRealtimeEvent
      } catch {
        parsed = null
      }

      if (!parsed) return

      const payload = parsed.payload ?? {}
      const eventPaths = Array.isArray(payload.paths)
        ? payload.paths.filter(
            (path): path is string => typeof path === "string"
          )
        : []
      const eventFolders = Array.isArray(payload.folders)
        ? payload.folders.filter(
            (folder): folder is string => typeof folder === "string"
          )
        : []

      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current)
      }

      const shouldIncrementalRefresh = parsed.eventType === "files_added"

      if (shouldIncrementalRefresh) {
        const now = Date.now()
        for (const path of eventPaths) {
          setJustAddedKeys((prev) => ({
            ...prev,
            [path]: now + 2600,
          }))
        }
      }

      refreshDebounceRef.current = setTimeout(() => {
        void loadProjectFiles({
          autoSelectNew: parsed?.eventType !== "files_updated",
          eventPaths,
          eventFolders,
          eventType: parsed?.eventType,
          background: true,
        })
      }, 250)
    }

    source.addEventListener("workspace_event", onWorkspaceEvent)

    source.onerror = () => {
      // EventSource retries automatically.
    }

    return () => {
      source.removeEventListener("workspace_event", onWorkspaceEvent)
      source.close()
      eventSourceRef.current = null
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current)
        refreshDebounceRef.current = null
      }
    }
  }, [projectId, loadProjectFiles])

  useEffect(() => {
    if (!chatsLoaded) return

    const activeChatId = activeChat?.id ?? null
    if (activeChatId === chatIdFromUrl) return

    const nextUrl = activeChatId
      ? `/dashboard/${projectId}?chatId=${activeChatId}`
      : `/dashboard/${projectId}`

    router.replace(nextUrl, { scroll: false })
  }, [activeChat?.id, chatIdFromUrl, chatsLoaded, projectId, router])

  useEffect(() => {
    const requestId = ++loadMessagesRequestRef.current
    const activeChatId = activeChat?.id ?? null

    async function hydrateActiveChat() {
      if (!activeChatId) {
        setMessages([])
        return
      }

      const cached = messageCacheRef.current[activeChatId]
      if (cached) {
        setMessages(cached)
      } else {
        setMessages([])
      }

      const loaded = await loadChatMessages(activeChatId)

      if (requestId !== loadMessagesRequestRef.current) return
      if (!loaded.ok) return

      setMessages(loaded.messages)
      cacheMessages(activeChatId, loaded.messages)
    }

    void hydrateActiveChat()
  }, [activeChat?.id, cacheMessages, loadChatMessages, setMessages])

  useEffect(() => {
    if (!activeChat) {
      setPendingApprovals([])
      return
    }

    void refreshApprovals(activeChat.id)
  }, [activeChat])

  useEffect(() => {
    const activeChatId = activeChat?.id
    if (!activeChatId) return
    cacheMessages(activeChatId, messages)
  }, [activeChat?.id, cacheMessages, messages])

  async function renameChat(chatId: string, title: string) {
    const nextTitle = title.trim()
    if (!nextTitle) return

    const res = await fetch(`/api/projects/${projectId}/chats/${chatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: nextTitle }),
    })

    if (!res.ok) return

    setChatList((prev) =>
      prev.map((chat) =>
        chat.id === chatId ? { ...chat, title: nextTitle } : chat
      )
    )

    setActiveChat((prev) =>
      prev && prev.id === chatId ? { ...prev, title: nextTitle } : prev
    )
  }

  async function createChat() {
    const res = await fetch(`/api/projects/${projectId}/chats`, {
      method: "POST",
    })

    if (!res.ok) return

    const chat = (await res.json()) as ChatRecord
    setChatList((prev) => [chat, ...prev])
    setActiveChat(chat)
    setMessages([])
    cacheMessages(chat.id, [])
    setInput("")
    setChatExpanded(true)
  }

  async function deleteChat(e: React.MouseEvent, chatId: string) {
    e.stopPropagation()

    await fetch(`/api/projects/${projectId}/chats/${chatId}`, {
      method: "DELETE",
    })

    setChatList((prev) => prev.filter((chat) => chat.id !== chatId))
    clearCachedMessages(chatId)

    if (activeChat?.id === chatId) {
      setActiveChat(null)
      setMessages([])
      setInput("")
    }
  }

  function selectChat(chat: ChatRecord) {
    setActiveChat(chat)
    setInput("")
    setChatExpanded(true)
  }

  async function handleSend() {
    if (!input.trim() || isLoading) return

    // Onboarding: advance to complete after first message
    if (onboarding.active && onboarding.stepName === "chat-with-files") {
      onboarding.nextStep()
    }

    const userText = input.trim()

    // Build file context once (used for both immediate send and deferred send)
    const filesToSend =
      selectedFiles.length > 0
        ? selectedFiles.map((file) => ({
            path: file.path,
            name: file.name,
            kind: file.kind,
            mimeType: file.mimeType,
            size: file.size,
            modifiedAt: file.modifiedAt,
          }))
        : undefined

    const buildBody = (chatId: string) => ({
      agentId: "coordinatorAgent",
      projectId,
      chatId,
      // Legacy single-file fields (backward compat)
      selectedFilePath: selectedFile?.path,
      selectedFileName: selectedFile?.name,
      selectedFileKind: selectedFile?.kind,
      selectedFileMimeType: selectedFile?.mimeType,
      selectedFileSize: selectedFile?.size,
      selectedFileModifiedAt: selectedFile?.modifiedAt,
      // Multi-file support
      selectedFiles: filesToSend,
    })

    // --- New chat: create it and defer the send until useChat re-initializes ---
    if (!activeChat) {
      try {
        const res = await fetch(`/api/projects/${projectId}/chats`, {
          method: "POST",
        })
        if (!res.ok) return
        const chat = (await res.json()) as ChatRecord
        setChatList((prev) => [chat, ...prev])

        if (chat.title.startsWith("Chat ")) {
          void renameChat(chat.id, makeTitleFromMessage(userText))
        }

        // Store the message to send once activeChat updates and chatTransport
        // re-memoizes with the correct chatId.
        pendingSendRef.current = {
          text: userText,
          body: buildBody(chat.id),
        }

        setMessages([])
        cacheMessages(chat.id, [])
        setChatExpanded(true)
        setActiveChat(chat) // triggers re-render → chatTransport updates → useEffect fires pending send
      } catch {
        return
      }

      setInput("")
      return
    }

    // --- Existing chat: send immediately ---
    if (activeChat.title.startsWith("Chat ")) {
      void renameChat(activeChat.id, makeTitleFromMessage(userText))
    }

    sendMessage({ text: userText }, { body: buildBody(activeChat.id) })

    setInput("")
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files?.length) return

    const selectedFiles = Array.from(files)
    const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0)

    setUploadProgress(0)
    setUploadedBytes(0)
    setTotalUploadBytes(totalBytes)
    setCompletedUploads(0)
    setTotalUploads(selectedFiles.length)
    setUploading(true)

    try {
      const presignRes = await fetch(
        `/api/projects/${projectId}/upload/presign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            files: selectedFiles.map((file) => ({
              name: file.name,
              type: file.type,
              size: file.size,
            })),
          }),
        }
      )

      if (!presignRes.ok) {
        let details = ""
        try {
          const data = await presignRes.json()
          details = data?.details || data?.error || ""
        } catch {
          details = await presignRes.text()
        }

        alert(
          `Failed to prepare upload (HTTP ${presignRes.status}).${
            details ? `\n${details}` : ""
          }`
        )
        return
      }

      const presignResult = await presignRes.json()
      const uploads = presignResult.uploads as Array<{
        path: string
        contentType: string
        url: string
      }>

      let uploadedCount = 0
      const errors: string[] = []
      const loadedPerFile = new Array(selectedFiles.length).fill(0)
      const uploadedRecords: ProjectFileWithUrls[] = []

      const updateGlobalProgress = () => {
        const totalLoaded = loadedPerFile.reduce((sum, value) => sum + value, 0)
        setUploadedBytes(totalLoaded)
        const progress =
          totalBytes > 0 ? Math.round((totalLoaded / totalBytes) * 100) : 0
        setUploadProgress(Math.min(100, progress))
      }

      await Promise.all(
        uploads.map(async (upload, index) => {
          const file = selectedFiles[index]
          if (!file) {
            errors.push(`Missing local file for ${upload.path}`)
            return
          }

          let putRes: Response

          try {
            const result = await uploadFileWithProgress({
              url: upload.url,
              file,
              contentType:
                upload.contentType || file.type || "application/octet-stream",
              onProgress: (loaded, total) => {
                const normalizedLoaded = Math.min(loaded, total || file.size)
                loadedPerFile[index] = normalizedLoaded
                updateGlobalProgress()
              },
            })

            putRes = new Response(result.responseText, {
              status: result.status,
            })
          } catch (error) {
            const message =
              error instanceof Error
                ? error.message
                : "Network/CORS error during direct upload"
            errors.push(`${file.name}: ${message}`)
            return
          }

          if (!putRes.ok) {
            let bodyPreview = ""
            try {
              bodyPreview = (await putRes.text()).slice(0, 280)
            } catch {
              bodyPreview = ""
            }

            const message = bodyPreview
              ? `${file.name}: upload failed (${putRes.status}) ${bodyPreview}`
              : `${file.name}: upload failed (${putRes.status})`
            errors.push(message)
            return
          }

          uploadedCount += 1
          setCompletedUploads((value) => value + 1)
          loadedPerFile[index] = file.size
          updateGlobalProgress()

          uploadedRecords.push({
            path: upload.path,
            name: upload.path.split("/").pop() || upload.path,
            size: file.size,
            mimeType:
              upload.contentType || file.type || "application/octet-stream",
            kind: inferProjectFileKind(
              upload.path,
              upload.contentType || file.type || "application/octet-stream"
            ),
            modifiedAt: new Date().toISOString(),
            inlineUrl: null,
            downloadUrl: null,
            urlExpiresAt: null,
          })
        })
      )

      if (uploadedCount > 0) {
        const uploadedPaths = uploads
          .filter(
            (_, index) =>
              loadedPerFile[index] >= (selectedFiles[index]?.size ?? 0)
          )
          .map((upload) => upload.path)

        setProjectFiles((prev) => mergeProjectFiles(prev, uploadedRecords))
        void ensureFileUrls(uploadedPaths)

        const latestPath = uploadedPaths[uploadedPaths.length - 1]
        if (latestPath) {
          setSelectedFilePaths([latestPath])
          const rootFolder = getRootFolderFromPath(latestPath)
          if (rootFolder) {
            setActiveWorkspacePath(rootFolder)
          }
        }

        for (const uploadedPath of uploadedPaths) {
          setJustAddedKeys((prev) => ({
            ...prev,
            [uploadedPath]: Date.now() + 2600,
          }))
        }

        void fetch(`/api/projects/${projectId}/upload/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths: uploadedPaths }),
        }).catch(() => undefined)
      }

      if (errors.length > 0) {
        alert(
          `Uploaded ${uploadedCount}/${selectedFiles.length} file(s). Errors:\n${errors
            .slice(0, 5)
            .join("\n")}`
        )
      }
      // Onboarding: advance to select-files step after first upload
      if (
        onboarding.active &&
        onboarding.stepName === "upload-files" &&
        uploadedCount > 0
      ) {
        onboarding.nextStep()
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      alert(`Upload failed.\n${message}`)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  async function openFilePreview(file: ProjectFileWithUrls) {
    if (file.kind !== "image") {
      await ensureFileUrls([file.path])
    }
    setPreviewPath(file.path)
  }

  async function openVideoFullscreen(file: ProjectFileWithUrls) {
    await ensureFileUrls([file.path])
    setVideoFullscreenPath(file.path)
  }

  async function toggleAudioPlayback(file: ProjectFileWithUrls) {
    await ensureFileUrls([file.path])

    const target = audioRefs.current[file.path]
    if (!target) return

    if (playingAudioPath && playingAudioPath !== file.path) {
      audioRefs.current[playingAudioPath]?.pause()
    }

    if (target.paused || playingAudioPath !== file.path) {
      await target.play().catch(() => undefined)
      setPlayingAudioPath(file.path)
      return
    }

    target.pause()
    setPlayingAudioPath(null)
  }

  async function toggleCardVideoPlayback(file: ProjectFileWithUrls) {
    await ensureFileUrls([file.path])

    const target = cardVideoRefs.current[file.path]
    if (!target) return

    if (playingCardVideoPath && playingCardVideoPath !== file.path) {
      cardVideoRefs.current[playingCardVideoPath]?.pause()
    }

    if (target.paused || playingCardVideoPath !== file.path) {
      await target.play().catch(() => undefined)
      setPlayingCardVideoPath(file.path)
      return
    }

    target.pause()
    setPlayingCardVideoPath(null)
  }

  function registerDuration(path: string, duration: number) {
    if (!Number.isFinite(duration) || duration <= 0) return

    setMediaDurations((prev) => {
      if (prev[path] === duration) return prev
      return { ...prev, [path]: duration }
    })
  }

  function registerImageMetadata(path: string, width: number, height: number) {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return

    setImageMetadata((prev) => {
      const current = prev[path]
      if (current && current.width === width && current.height === height) {
        return prev
      }

      return {
        ...prev,
        [path]: { width, height },
      }
    })
  }

  // ── Callbacks for extracted card components ──────────────────────────────

  const handleVideoPlayStateChange = useCallback(
    (path: string, playing: boolean) => {
      setPlayingCardVideoPath(
        playing ? path : (prev) => (prev === path ? null : prev)
      )
    },
    []
  )

  const handleAudioPlayStateChange = useCallback(
    (path: string, playing: boolean) => {
      setPlayingAudioPath(
        playing ? path : (prev) => (prev === path ? null : prev)
      )
    },
    []
  )

  const setCardVideoRef = useCallback(
    (path: string, el: HTMLVideoElement | null) => {
      if (el) {
        cardVideoRefs.current[path] = el
      } else {
        delete cardVideoRefs.current[path]
      }
    },
    []
  )

  const setAudioRef = useCallback(
    (path: string, el: HTMLAudioElement | null) => {
      if (el) {
        audioRefs.current[path] = el
      } else {
        delete audioRefs.current[path]
      }
    },
    []
  )

  const handleNavigateToFolder = useCallback((folderKey: string) => {
    setActiveWorkspacePath(folderKey)
  }, [])

  const handleCloseFullscreenVideo = useCallback(() => {
    setVideoFullscreenPath(null)
  }, [])

  if (!project) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#181c20]/90 p-6 text-sm text-[#8d9aa1]">
        Loading project...
      </div>
    )
  }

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
              onClick={() => router.push("/dashboard")}
              className="rounded-lg border border-white/10 bg-black/20 text-[#9cadb4] hover:border-[#01aa99]/40 hover:bg-[#142327] hover:text-[#b8f2ed]"
            >
              <ArrowLeft className="size-4" />
            </Button>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.24em] text-[#728088]">
                CURRENT PROJECT
              </p>
              <h1 className="truncate text-base font-semibold text-[#e8f1f4] sm:text-lg">
                {project.name}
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
                setApprovalDialogOpen(true)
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

      <ApprovalPanel
        open={approvalDialogOpen}
        loading={approvalsLoading}
        approvals={pendingApprovals}
        onOpenChange={setApprovalDialogOpen}
        onRefresh={async () => {
          if (!activeChat) return
          await refreshApprovals(activeChat.id)
        }}
        onDecision={handleApprovalDecision}
      />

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
          <div
            ref={bentoLabelRef}
            className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-[10px] font-semibold tracking-[0.24em] text-[#728088]">
                WORKSPACE
              </p>
              {activeWorkspacePath ? (
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold sm:text-base">
                  <button
                    type="button"
                    onClick={() => setActiveWorkspacePath(null)}
                    className="text-[#7ab8b0] transition-colors hover:text-[#01aa99]"
                  >
                    Principal
                  </button>
                  {breadcrumbs.map((crumb) => (
                    <span
                      key={crumb.path}
                      className="flex items-center gap-1.5"
                    >
                      <ChevronRight className="size-3.5 text-[#4a5f66]" />
                      {crumb.path === activeWorkspacePath ? (
                        <span className="text-[#dbe8ed]">{crumb.label}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveWorkspacePath(crumb.path)}
                          className="text-[#7ab8b0] transition-colors hover:text-[#01aa99]"
                        >
                          {crumb.label}
                        </button>
                      )}
                    </span>
                  ))}
                  <span className="ml-1 text-xs font-normal text-[#728088]">
                    ({visibleWorkspaceItems.length})
                  </span>
                </div>
              ) : (
                <h2 className="mt-1 text-sm font-semibold text-[#dbe8ed] sm:text-base">
                  Project files and folders ({visibleWorkspaceItems.length})
                </h2>
              )}
            </div>

            <div className="flex items-center gap-2">
              {activeWorkspacePath && (
                <Button
                  type="button"
                  size="sm"
                  onClick={navigateUp}
                  className="h-9 rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#031918] shadow-[0_0_20px_rgba(0,169,152,0.25)] hover:from-[#2ad3c2] hover:to-[#0da99b]"
                >
                  <ArrowLeft className="size-3.5" />
                  BACK
                </Button>
              )}

              {selectedWorkspaceCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFilePaths([])
                    setSelectedFolderKeys([])
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#01aa99]/45 bg-[#123237]/65 px-3 py-1.5 text-xs text-[#daf8f3]"
                >
                  <span className="max-w-[12rem] truncate">
                    {selectedWorkspaceLabel}
                  </span>
                  <X className="size-3.5" />
                </button>
              ) : (
                <span className="rounded-xl border border-white/12 bg-black/22 px-3 py-1.5 text-xs text-[#9aacb2]">
                  Selecciona un archivo para usarlo con el chat
                </span>
              )}
            </div>
          </div>

          <section
            ref={scrollContainerRef}
            data-onboarding="select-files"
            className="relative min-h-0 w-full flex-1 overflow-y-auto pb-[110px]"
          >
            {filesLoading ? (
              /* ── Skeleton: Column River placeholder ── */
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
                      .map((h, i) => (
                        <div
                          key={`skel-${colIdx}-${i}`}
                          className="animate-pulse rounded-2xl border border-white/10 bg-black/22"
                          style={{ height: h }}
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
              /* ── Column River layout ── */
              <div
                ref={bentoGridRef}
                key={activeWorkspacePath ?? "root-workspace"}
                className="flex w-full gap-2 px-2"
                onClick={clearSelectionIfWorkspaceBackground}
              >
                {columns.map((colItems, colIdx) => (
                  <div
                    key={`col-${colIdx}`}
                    ref={(el) => {
                      columnRefs.current[colIdx] = el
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
                            isSelected={selectedFolderKeys.includes(item.key)}
                            onToggleSelection={toggleFolderSelection}
                            onNavigate={handleNavigateToFolder}
                          />
                        )
                      }

                      const file = item.file
                      const isSelected = selectedFilePaths.includes(file.path)
                      const FileTypeIcon = getFileTypeIcon(file.kind)

                      return (
                        <article
                          key={file.path}
                          onClick={(event: React.MouseEvent<HTMLElement>) =>
                            toggleFileSelection(file.path, event)
                          }
                          onDoubleClick={(
                            event: React.MouseEvent<HTMLElement>
                          ) => {
                            event.stopPropagation()
                            void openFilePreview(file)
                          }}
                          onMouseEnter={(e) =>
                            isSelected
                              ? hoverLiftEnter(e.currentTarget, {
                                  y: -4,
                                  scale: 1.06,
                                  shadow:
                                    "0 0 40px rgba(1,170,153,0.7), 0 0 80px rgba(1,170,153,0.35), 0 22px 44px rgba(0,0,0,0.4)",
                                })
                              : hoverLiftEnter(e.currentTarget, {
                                  y: -4,
                                  scale: 1.02,
                                  shadow: "0 22px 44px rgba(0,0,0,0.45)",
                                })
                          }
                          onMouseLeave={(e) =>
                            isSelected
                              ? hoverLiftLeave(e.currentTarget, {
                                  shadow:
                                    "0 0 20px rgba(1,170,153,0.6), 0 0 40px rgba(1,170,153,0.3), 0 8px 24px rgba(0,0,0,0.5)",
                                })
                              : hoverLiftLeave(e.currentTarget)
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
                              {/* Chrome crown - bright highlight at top */}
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

                              {/* Inner chrome sheen */}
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

                              {/* Bright top bezel line */}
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

                              {/* Inner ring glow */}
                              <div
                                className="pointer-events-none absolute inset-[2px] z-30 rounded-lg"
                                style={{
                                  boxShadow:
                                    "inset 0 0 20px rgba(1,170,153,0.2)",
                                }}
                              />
                            </>
                          )}

                          <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-[#d3dee3]">
                            <FileTypeIcon className="size-3" />
                            {getFileTypeLabel(file.kind)}
                          </div>

                          {file.kind === "video" ? (
                            <VideoCard
                              file={file}
                              fileDuration={mediaDurations[file.path]}
                              isPlaying={playingCardVideoPath === file.path}
                              onTogglePlayback={toggleCardVideoPlayback}
                              onExpandFullscreen={openVideoFullscreen}
                              onRegisterDuration={registerDuration}
                              onPlayStateChange={handleVideoPlayStateChange}
                              cardVideoRef={setCardVideoRef}
                            />
                          ) : file.kind === "image" ? (
                            <ImageCard
                              projectId={projectId}
                              file={file}
                              imageMetadata={imageMetadata[file.path]}
                              onOpenPreview={openFilePreview}
                              onRegisterImageMetadata={registerImageMetadata}
                            />
                          ) : file.kind === "pdf" ? (
                            <PdfCard
                              file={file}
                              onOpenPreview={openFilePreview}
                            />
                          ) : file.kind === "audio" ? (
                            <AudioCard
                              file={file}
                              fileDuration={mediaDurations[file.path]}
                              isPlaying={playingAudioPath === file.path}
                              onTogglePlayback={toggleAudioPlayback}
                              onRegisterDuration={registerDuration}
                              onPlayStateChange={handleAudioPlayStateChange}
                              audioRef={setAudioRef}
                            />
                          ) : file.kind === "text" ? (
                            <TextCard
                              file={file}
                              onOpenPreview={openFilePreview}
                            />
                          ) : (
                            <OtherFileCard file={file} />
                          )}
                        </article>
                      )
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Chat Dock (persistent bottom drawer) ──────────────────── */}
          <ChatDock
            expanded={chatExpanded}
            onSetExpanded={setChatExpanded}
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
            onClearSelection={() => {
              setSelectedFilePaths([])
              setSelectedFolderKeys([])
            }}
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
                  selectedFiles={selectedFiles.map((f) => ({
                    path: f.path,
                    name: f.name,
                    kind: f.kind,
                  }))}
                />
              </>
            }
          />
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
        onClose={handleCloseFullscreenVideo}
      />

    </div>
  )
}
