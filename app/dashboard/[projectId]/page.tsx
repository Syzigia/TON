"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useChat } from "@ai-sdk/react"
import { Button } from "@/components/ui/button"
import { ApprovalPanel } from "@/components/chat/approval-panel"
import { FilePreviewModal } from "@/components/workspace/file-preview-modal"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  gsap,
  pulseGlow,
  hoverLiftEnter,
  hoverLiftLeave,
  setupColumnParallax,
} from "@/hooks/use-gsap-dashboard"
import { ChatDock } from "@/components/workspace/chat-dock"
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Expand,
  File,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  ShieldAlert,
  X,
} from "lucide-react"

type ChatRecord = {
  id: string
  title: string
  threadId: string
  createdAt: string
}

type Project = {
  id: string
  name: string
}

type ProjectFileKind = "pdf" | "image" | "video" | "audio" | "other"

type ProjectFileRecord = {
  path: string
  name: string
  size: number
  mimeType: string
  kind: ProjectFileKind
  modifiedAt: string | null
}

type ProjectFileWithUrls = ProjectFileRecord & {
  inlineUrl: string | null
  downloadUrl: string | null
  urlExpiresAt: number | null
}

type ProjectFilesResponse = {
  files?: ProjectFileRecord[]
}

type ProjectFileUrlRecord = {
  path: string
  inlineUrl: string
  downloadUrl: string
  expiresInSeconds: number
  mimeType: string
}

type ProjectFileUrlsResponse = {
  urls?: ProjectFileUrlRecord[]
}

type StoredMessage = {
  id: string
  role: "assistant" | "user" | "system"
  parts?: Array<{
    type: string
    text?: string
    [key: string]: unknown
  }>
  content?: {
    parts?: Array<{
      type: string
      text?: string
    }>
    content?: Array<{
      type: string
      text?: string
    }>
  }
}

type ChatMessagesResponse = {
  messages?: StoredMessage[]
}

type WorkspaceCardItem =
  | {
      type: "folder"
      key: string
      label: string
      count: number
    }
  | {
      type: "file"
      file: ProjectFileWithUrls
    }

type LoadedChatMessages = {
  ok: boolean
  messages: UIMessage[]
}

type PendingApproval = {
  id: string
  chatId: string
  runId: string
  toolCallId: string
  toolName: string
  riskLevel: string
  policyAction: string
  status: string
  createdAt: string
  expiresAt: string
}

type ApprovalsResponse = {
  pending?: PendingApproval[]
}

type WorkspaceRealtimeEvent = {
  id: number
  eventType: "files_added" | "files_moved" | "folder_created" | "files_updated"
  payload?: {
    paths?: string[]
    folders?: string[]
    source?: string
    [key: string]: unknown
  }
  createdAt?: string
}

type LoadProjectFilesOptions = {
  autoSelectNew?: boolean
  eventPaths?: string[]
  eventFolders?: string[]
  eventType?: WorkspaceRealtimeEvent["eventType"]
  background?: boolean
}

const URL_EXPIRY_GUARD_MS = 25_000

function stripSelectedFileContext(text: string): string {
  const marker = "Contexto del archivo seleccionado:"
  const index = text.indexOf(marker)
  if (index < 0) return text
  return text.slice(0, index).trimEnd()
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  const value = bytes / 1024 ** exponent
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return "--:--"

  const total = Math.max(0, Math.round(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

function formatFileDate(isoDate: string | null): string {
  if (!isoDate) return "Sin fecha"

  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return "Sin fecha"

  return parsed.toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function makeTitleFromMessage(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim()
  const maxLength = 64
  if (!normalized) return "Chat"
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1)}…`
    : normalized
}

function getFileTypeIcon(kind: ProjectFileKind) {
  switch (kind) {
    case "pdf":
      return FileText
    case "image":
      return FileImage
    case "video":
      return FileVideo
    case "audio":
      return FileAudio
    default:
      return File
  }
}

function getFileTypeLabel(kind: ProjectFileKind): string {
  switch (kind) {
    case "pdf":
      return "PDF"
    case "image":
      return "Imagen"
    case "video":
      return "Video"
    case "audio":
      return "Audio"
    default:
      return "Archivo"
  }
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
        return Math.min((meta.height / meta.width) * columnWidth, 420)
      }
      return Math.min(columnWidth, 420) // fallback: square, capped
    }
    case "video":
      return columnWidth * 0.5625 + 56 // 16:9 + info bar
    case "audio":
      return 96
    case "pdf":
      return Math.min(columnWidth * 1.2, 360)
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

function isToolPart(part: UIMessage["parts"][number]): boolean {
  return part.type.startsWith("tool-") || part.type === "dynamic-tool"
}

function formatToolName(name: string): string {
  return name.replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase())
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
      other: 4,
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
  const chatIdFromUrl = searchParams.get("chatId")

  const [project, setProject] = useState<Project | null>(null)
  const [chatList, setChatList] = useState<ChatRecord[]>([])
  const [activeChat, setActiveChat] = useState<ChatRecord | null>(null)
  const [input, setInput] = useState("")
  const [chatsLoaded, setChatsLoaded] = useState(false)
  const [messageCache, setMessageCache] = useState<Record<string, UIMessage[]>>(
    {}
  )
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
  const [audioProgress, setAudioProgress] = useState<Record<string, number>>({})
  const [playingCardVideoPath, setPlayingCardVideoPath] = useState<
    string | null
  >(null)
  const [mediaDurations, setMediaDurations] = useState<Record<string, number>>(
    {}
  )
  const [imageMetadata, setImageMetadata] = useState<
    Record<string, { width: number; height: number }>
  >({})
  const [videoPlayerState, setVideoPlayerState] = useState({
    duration: 0,
    currentTime: 0,
    isPlaying: false,
    volume: 1,
    muted: false,
  })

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
  const fullscreenVideoRef = useRef<HTMLVideoElement>(null)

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

      if (!toolName || !toolCallId || !activeChat?.id) {
        return
      }

      await refreshApprovals(activeChat.id)
    },
  })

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
      const loaded = await loadChatMessages(activeChat)
      if (loaded.ok) {
        setMessages(loaded.messages)
        setMessageCache((prev) => ({
          ...prev,
          [activeChat.id]: loaded.messages,
        }))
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
      return selectedFile?.name ?? "1 archivo seleccionado"
    }

    if (selectedWorkspaceCount === 1 && selectedFolderKeys.length === 1) {
      const key = selectedFolderKeys[0]
      const label = prettifyFolderName(key ?? "")
      return label ? `${label} (carpeta)` : "1 carpeta seleccionada"
    }

    return `${selectedWorkspaceCount} elementos seleccionados`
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
    messageCacheRef.current = messageCache
  }, [messageCache])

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
          typeof data?.error === "string" ? data.error : "No se pudo eliminar"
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
        if (file && file.kind === "other") return false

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

        const previewablePaths = incomingFiles
          .filter((file) => file.kind !== "other")
          .map((file) => file.path)

        void ensureFileUrls(previewablePaths)
      } finally {
        if (!options?.background) {
          setFilesLoading(false)
        }
      }
    },
    [projectId, ensureFileUrls]
  )

  const loadChatMessages = useCallback(
    async (chat: ChatRecord): Promise<LoadedChatMessages> => {
      try {
        const res = await fetch(
          `/api/projects/${projectId}/chats/${chat.id}/messages`
        )
        if (!res.ok) return { ok: false, messages: [] }

        const data = (await res.json()) as ChatMessagesResponse
        const stored = Array.isArray(data.messages) ? data.messages : []

        const uiMessages: UIMessage[] = stored.map((message) => {
          const textFromRootParts =
            message.parts
              ?.filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const textFromParts =
            message.content?.parts
              ?.filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const textFromLegacyContent =
            message.content?.content
              ?.filter((part) => part.type === "text" && part.text)
              .map((part) => part.text)
              .join("\n") || ""

          const rawText =
            textFromRootParts || textFromParts || textFromLegacyContent
          const text =
            message.role === "user"
              ? stripSelectedFileContext(rawText)
              : rawText

          const normalizedParts = Array.isArray(message.parts)
            ? message.parts.map((part) => {
                if (
                  message.role === "user" &&
                  part.type === "text" &&
                  typeof part.text === "string"
                ) {
                  return {
                    ...part,
                    text: stripSelectedFileContext(part.text),
                  }
                }
                return part
              })
            : []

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

    async function hydrateActiveChat() {
      if (!activeChat) {
        setMessages([])
        return
      }

      const cached = messageCacheRef.current[activeChat.id]
      if (cached) {
        setMessages(cached)
      } else {
        setMessages([])
      }

      const loaded = await loadChatMessages(activeChat)

      if (requestId !== loadMessagesRequestRef.current) return
      if (!loaded.ok) return

      setMessages(loaded.messages)
      setMessageCache((prev) => ({
        ...prev,
        [activeChat.id]: loaded.messages,
      }))
    }

    void hydrateActiveChat()
  }, [activeChat, loadChatMessages, setMessages])

  useEffect(() => {
    if (!activeChat) {
      setPendingApprovals([])
      return
    }

    void refreshApprovals(activeChat.id)
  }, [activeChat])

  useEffect(() => {
    if (!activeChat) return

    const activeChatId = activeChat.id

    setMessageCache((prev) => {
      const previous = prev[activeChatId]

      if (
        previous &&
        previous.length === messages.length &&
        previous.every((message, index) => message.id === messages[index]?.id)
      ) {
        return prev
      }

      return {
        ...prev,
        [activeChatId]: messages,
      }
    })
  }, [activeChat, messages])

  useEffect(() => {
    const videoElement = fullscreenVideoRef.current
    if (!videoElement || !videoFullscreenPath) {
      return
    }

    const sync = () => {
      setVideoPlayerState({
        duration: Number.isFinite(videoElement.duration)
          ? videoElement.duration
          : 0,
        currentTime: videoElement.currentTime,
        isPlaying: !videoElement.paused,
        volume: videoElement.volume,
        muted: videoElement.muted,
      })
    }

    sync()
    const eventNames = [
      "timeupdate",
      "loadedmetadata",
      "play",
      "pause",
      "volumechange",
    ] as const

    for (const eventName of eventNames) {
      videoElement.addEventListener(eventName, sync)
    }

    void videoElement.play().catch(() => undefined)

    return () => {
      for (const eventName of eventNames) {
        videoElement.removeEventListener(eventName, sync)
      }
    }
  }, [videoFullscreenPath])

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
    setMessageCache((prev) => ({ ...prev, [chat.id]: [] }))
    setInput("")
    setChatExpanded(true)
  }

  async function deleteChat(e: React.MouseEvent, chatId: string) {
    e.stopPropagation()

    await fetch(`/api/projects/${projectId}/chats/${chatId}`, {
      method: "DELETE",
    })

    setChatList((prev) => prev.filter((chat) => chat.id !== chatId))
    setMessageCache((prev) => {
      const next = { ...prev }
      delete next[chatId]
      return next
    })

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
        setMessageCache((prev) => ({ ...prev, [chat.id]: [] }))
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
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      alert(`Upload failed.\n${message}`)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  async function openFilePreview(file: ProjectFileWithUrls) {
    await ensureFileUrls([file.path])
    setPreviewPath(file.path)
  }

  async function openVideoFullscreen(file: ProjectFileWithUrls) {
    await ensureFileUrls([file.path])
    setVideoFullscreenPath(file.path)
  }

  function handleAudioSeek(path: string, time: number) {
    const target = audioRefs.current[path]
    if (target) {
      target.currentTime = time
      setAudioProgress((prev) => ({ ...prev, [path]: time }))
    }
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

  function toggleFullscreenVideoPlayback() {
    const videoElement = fullscreenVideoRef.current
    if (!videoElement) return

    if (videoElement.paused) {
      void videoElement.play().catch(() => undefined)
      return
    }

    videoElement.pause()
  }

  function handleFullscreenSeek(seconds: number) {
    const videoElement = fullscreenVideoRef.current
    if (!videoElement) return
    videoElement.currentTime = seconds
  }

  function handleFullscreenVolume(volume: number) {
    const videoElement = fullscreenVideoRef.current
    if (!videoElement) return

    const clamped = Math.max(0, Math.min(1, volume))
    videoElement.volume = clamped
    videoElement.muted = clamped === 0
  }

  function toggleFullscreenMute() {
    const videoElement = fullscreenVideoRef.current
    if (!videoElement) return
    videoElement.muted = !videoElement.muted
  }

  if (!project) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#181c20]/90 p-6 text-sm text-[#8d9aa1]">
        Cargando proyecto...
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
                PROYECTO ACTUAL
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
              {isLoading ? "PROCESANDO" : "SISTEMA_ONLINE"}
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
              RECARGAR
            </Button>

            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="h-9 rounded-lg border border-[#1aa99d]/60 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] px-3.5 text-[10px] font-semibold tracking-[0.16em] text-[#031918] shadow-[0_0_20px_rgba(0,169,152,0.25)] hover:from-[#2ad3c2] hover:to-[#0da99b]"
            >
              <Upload className="size-3.5" />
              {uploading ? "SUBIENDO" : "SUBIR ARCHIVOS"}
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
                {deletingFiles ? "ELIMINANDO" : "ELIMINAR SELECCION"}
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
                  Archivos y carpetas del proyecto (
                  {visibleWorkspaceItems.length})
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
                  VOLVER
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
            className="relative min-h-0 w-full flex-1 overflow-y-auto pb-[72px]"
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
                  ? "Esta carpeta no tiene archivos todavia."
                  : "No hay archivos en este proyecto. Sube PDF, imagenes, videos o audios para comenzar."}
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
                        const isFolderSelected = selectedFolderKeys.includes(
                          item.key
                        )
                        return (
                          <article
                            key={`folder-${item.key}`}
                            onClick={(event: React.MouseEvent<HTMLElement>) => {
                              toggleFolderSelection(item.key, event)
                            }}
                            onDoubleClick={(
                              event: React.MouseEvent<HTMLElement>
                            ) => {
                              event.stopPropagation()
                              setActiveWorkspacePath(item.key)
                            }}
                            onMouseEnter={(e) =>
                              hoverLiftEnter(e.currentTarget)
                            }
                            onMouseLeave={(e) =>
                              hoverLiftLeave(e.currentTarget)
                            }
                            data-workspace-card="true"
                            data-card-key={`folder-${item.key}`}
                            className={cn(
                              "group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-white/12 bg-[#1e2529] px-4 py-8 shadow-[0_18px_36px_rgba(0,0,0,0.34)]",
                              isFolderSelected &&
                                "border-[#01aa99]/65 ring-1 ring-[#01aa99]/30"
                            )}
                          >
                            <div className="grid size-14 place-items-center rounded-2xl border border-[#028e80] bg-[#01aa99]">
                              <Folder className="size-7 text-[#07332f]" />
                            </div>
                            <p className="mt-3 truncate text-sm font-semibold text-[#dce7eb] sm:text-base">
                              {item.label}
                            </p>
                            <p className="mt-1 text-xs text-[#839198]">
                              {item.count} archivos
                            </p>
                          </article>
                        )
                      }

                      const file = item.file
                      const isSelected = selectedFilePaths.includes(file.path)
                      const FileTypeIcon = getFileTypeIcon(file.kind)
                      const fileDuration = mediaDurations[file.path]
                      const fileImageMeta = imageMetadata[file.path]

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
                            hoverLiftEnter(e.currentTarget, {
                              y: -4,
                              scale: 1.02,
                              shadow: "0 22px 44px rgba(0,0,0,0.45)",
                            })
                          }
                          onMouseLeave={(e) => hoverLiftLeave(e.currentTarget)}
                          data-workspace-card="true"
                          data-card-key={file.path}
                          className={cn(
                            "group relative cursor-pointer overflow-hidden rounded-xl border bg-[#1b2025] shadow-[0_4px_20px_rgba(0,0,0,0.4)]",
                            isSelected
                              ? "border-[#01aa99]/65 ring-1 ring-[#01aa99]/30"
                              : "border-white/10"
                          )}
                        >
                          <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-[#d3dee3]">
                            <FileTypeIcon className="size-3" />
                            {getFileTypeLabel(file.kind)}
                          </div>

                          {file.kind === "video" ? (
                            <>
                              <div
                                className="relative w-full overflow-hidden bg-black/30"
                                style={{ aspectRatio: "16/9" }}
                              >
                                {file.inlineUrl ? (
                                  <video
                                    ref={(element) => {
                                      cardVideoRefs.current[file.path] = element
                                    }}
                                    src={file.inlineUrl}
                                    className="h-full w-full object-cover"
                                    playsInline
                                    preload="metadata"
                                    onLoadedMetadata={(event) =>
                                      registerDuration(
                                        file.path,
                                        event.currentTarget.duration
                                      )
                                    }
                                    onPlay={() =>
                                      setPlayingCardVideoPath(file.path)
                                    }
                                    onPause={() =>
                                      setPlayingCardVideoPath((prev) =>
                                        prev === file.path ? null : prev
                                      )
                                    }
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-[#6f8088]">
                                    Preview no disponible
                                  </div>
                                )}
                              </div>

                              <div className="bg-gradient-to-t from-black/75 to-transparent p-3">
                                <p className="truncate text-sm font-semibold text-[#edf6f8]">
                                  {file.name}
                                </p>
                                <div className="mt-1 flex items-center justify-between text-xs text-[#b7c7cc]">
                                  <span>{formatBytes(file.size)}</span>
                                  <span>{formatDuration(fileDuration)}</span>
                                </div>
                              </div>

                              <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    void toggleCardVideoPlayback(file)
                                  }}
                                  className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
                                >
                                  {playingCardVideoPath === file.path ? (
                                    <Pause className="size-3.5" />
                                  ) : (
                                    <Play className="size-3.5" />
                                  )}
                                </Button>

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    void openVideoFullscreen(file)
                                  }}
                                  className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
                                >
                                  <Expand className="size-3.5" />
                                </Button>

                                {file.downloadUrl && (
                                  <a
                                    href={file.downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className="rounded-md border border-white/20 bg-black/40 text-[#d8e8ed] hover:bg-black/60"
                                    >
                                      <Download className="size-3.5" />
                                    </Button>
                                  </a>
                                )}
                              </div>
                            </>
                          ) : file.kind === "image" ? (
                            <div className="flex flex-col">
                              {/* Image preview — natural aspect ratio, capped height */}
                              <div className="relative max-h-[420px] w-full overflow-hidden bg-[#111417]">
                                {file.inlineUrl ? (
                                  <>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={file.inlineUrl}
                                      alt={file.name}
                                      className="w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                                      style={{
                                        aspectRatio: fileImageMeta
                                          ? `${fileImageMeta.width}/${fileImageMeta.height}`
                                          : "1/1",
                                        maxHeight: "420px",
                                      }}
                                      onLoad={(event) =>
                                        registerImageMetadata(
                                          file.path,
                                          event.currentTarget.naturalWidth,
                                          event.currentTarget.naturalHeight
                                        )
                                      }
                                      onError={(event) => {
                                        const img = event.currentTarget
                                        img.style.display = "none"
                                        const fallback =
                                          img.nextElementSibling as HTMLElement | null
                                        if (fallback)
                                          fallback.style.display = "flex"
                                      }}
                                    />
                                    {/* Error fallback (hidden by default, shown via onError) */}
                                    <div
                                      className="hidden w-full items-center justify-center py-16"
                                      aria-hidden
                                    >
                                      <FileImage className="size-10 text-[#3a4a52]" />
                                    </div>
                                  </>
                                ) : (
                                  /* Loading skeleton */
                                  <div
                                    className="flex max-h-[420px] w-full items-center justify-center"
                                    style={{
                                      aspectRatio: fileImageMeta
                                        ? `${fileImageMeta.width}/${fileImageMeta.height}`
                                        : "1/1",
                                    }}
                                  >
                                    <div className="flex flex-col items-center gap-2">
                                      <div className="size-10 animate-pulse rounded-lg bg-white/6" />
                                      <span className="text-[10px] text-[#4a5a62]">
                                        Cargando...
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Info bar below the image — matches video/PDF style */}
                              <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#171d21] p-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#e6f0f3]">
                                    {file.name}
                                  </p>
                                  <p className="text-xs text-[#8ca0a8]">
                                    {formatBytes(file.size)}
                                    {fileImageMeta
                                      ? ` · ${fileImageMeta.width}×${fileImageMeta.height}`
                                      : ""}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      void openFilePreview(file)
                                    }}
                                    className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
                                  >
                                    <Expand className="size-3.5" />
                                  </Button>

                                  {file.downloadUrl && (
                                    <a
                                      href={file.downloadUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(event) =>
                                        event.stopPropagation()
                                      }
                                    >
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
                                      >
                                        <Download className="size-3.5" />
                                      </Button>
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : file.kind === "pdf" ? (
                            <div className="flex flex-col">
                              <div
                                className="relative w-full overflow-hidden bg-[#0f1317]"
                                style={{ aspectRatio: "5/6" }}
                              >
                                {file.inlineUrl ? (
                                  <iframe
                                    src={`${file.inlineUrl}#toolbar=0&navpanes=0&scrollbar=0`}
                                    title={file.name}
                                    className="h-full w-full"
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-[#6f8088]">
                                    Preview no disponible
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#171d21] p-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#e6f0f3]">
                                    {file.name}
                                  </p>
                                  <p className="text-xs text-[#8ca0a8]">
                                    {formatBytes(file.size)}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      void openFilePreview(file)
                                    }}
                                    className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
                                  >
                                    <Expand className="size-3.5" />
                                  </Button>

                                  {file.downloadUrl && (
                                    <a
                                      href={file.downloadUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(event) =>
                                        event.stopPropagation()
                                      }
                                    >
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="rounded-md border border-white/15 bg-black/25 text-[#c4d3d8] hover:bg-black/40"
                                      >
                                        <Download className="size-3.5" />
                                      </Button>
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : file.kind === "audio" ? (
                            <div className="flex h-24 flex-col justify-center p-3">
                              <audio
                                ref={(element) => {
                                  if (element) {
                                    audioRefs.current[file.path] = element
                                    return
                                  }
                                  delete audioRefs.current[file.path]
                                }}
                                src={file.inlineUrl ?? undefined}
                                preload="metadata"
                                onLoadedMetadata={(event) =>
                                  registerDuration(
                                    file.path,
                                    event.currentTarget.duration
                                  )
                                }
                                onTimeUpdate={(event) => {
                                  const currentTarget =
                                    event.currentTarget as HTMLAudioElement | null
                                  const currentTime =
                                    currentTarget?.currentTime ??
                                    audioRefs.current[file.path]?.currentTime ??
                                    0
                                  setAudioProgress((prev) => ({
                                    ...prev,
                                    [file.path]: currentTime,
                                  }))
                                }}
                                onPlay={() => setPlayingAudioPath(file.path)}
                                onPause={() =>
                                  setPlayingAudioPath((prev) =>
                                    prev === file.path ? null : prev
                                  )
                                }
                                onEnded={() =>
                                  setPlayingAudioPath((prev) =>
                                    prev === file.path ? null : prev
                                  )
                                }
                              />

                              <div className="flex items-center gap-3">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    void toggleAudioPlayback(file)
                                  }}
                                  className="btn-teal-glow shrink-0 rounded-full border border-white/15 bg-[#01aa99]/15 text-[#01aa99] hover:bg-[#01aa99]/30 hover:text-white"
                                >
                                  {playingAudioPath === file.path ? (
                                    <Pause className="size-4" />
                                  ) : (
                                    <Play className="size-4" />
                                  )}
                                </Button>

                                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="truncate text-sm font-semibold text-[#e6f0f3]">
                                      {file.name}
                                    </p>
                                    {file.downloadUrl && (
                                      <a
                                        href={file.downloadUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(event) =>
                                          event.stopPropagation()
                                        }
                                      >
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          className="shrink-0 rounded-md text-[#8ca0a8] hover:bg-black/25 hover:text-[#c4d3d8]"
                                        >
                                          <Download className="size-3.5" />
                                        </Button>
                                      </a>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 text-xs font-medium text-[#8ca0a8]">
                                    <span className="w-10 tabular-nums">
                                      {formatDuration(
                                        audioProgress[file.path] || 0
                                      )}
                                    </span>
                                    <input
                                      type="range"
                                      min={0}
                                      max={fileDuration || 100}
                                      value={audioProgress[file.path] || 0}
                                      step="any"
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) => {
                                        e.stopPropagation()
                                        handleAudioSeek(
                                          file.path,
                                          Number(e.target.value)
                                        )
                                      }}
                                      className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-black/30 accent-[#01aa99]"
                                    />
                                    <span className="w-10 text-right tabular-nums">
                                      {formatDuration(fileDuration)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div
                              className="flex flex-col justify-between p-3"
                              style={{ minHeight: 120 }}
                            >
                              <div className="flex items-start gap-2">
                                <div className="grid size-10 place-items-center rounded-xl border border-white/15 bg-black/20 text-[#9bb0b8]">
                                  <File className="size-5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#e6f0f3]">
                                    {file.name}
                                  </p>
                                  <p className="text-xs text-[#8ca0a8]">
                                    {formatBytes(file.size)}
                                  </p>
                                </div>
                              </div>

                              <div className="text-xs text-[#81949b]">
                                {formatFileDate(file.modifiedAt)}
                              </div>
                            </div>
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
          />
        </div>
      </div>

      <FilePreviewModal
        open={Boolean(previewPath)}
        file={previewFile}
        onOpenChange={(open) => {
          if (!open) setPreviewPath(null)
        }}
      />

      <Dialog
        open={Boolean(videoFullscreenPath)}
        onOpenChange={(open) => {
          if (!open) setVideoFullscreenPath(null)
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[min(96vw,1280px)] rounded-2xl border-white/12 bg-[#0d1114] p-3"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>
              {fullscreenVideoFile?.name ?? "Reproductor"}
            </DialogTitle>
          </DialogHeader>

          <div className="overflow-hidden rounded-xl border border-white/12 bg-black">
            <div className="relative aspect-video w-full bg-black">
              {fullscreenVideoFile?.inlineUrl ? (
                <video
                  ref={fullscreenVideoRef}
                  src={fullscreenVideoFile.inlineUrl}
                  className="h-full w-full object-contain"
                  playsInline
                  preload="metadata"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-[#8ea0a8]">
                  Cargando video...
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-white/10 bg-[#11161a] px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-[#dce9ee]">
                  {fullscreenVideoFile?.name ?? "Video"}
                </p>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={toggleFullscreenVideoPlayback}
                    className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    {videoPlayerState.isPlaying ? (
                      <Pause className="size-3.5" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={toggleFullscreenMute}
                    className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    {videoPlayerState.muted || videoPlayerState.volume === 0 ? (
                      <VolumeX className="size-3.5" />
                    ) : (
                      <Volume2 className="size-3.5" />
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setVideoFullscreenPath(null)}
                    className="rounded-md border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="min-w-[3rem] text-xs text-[#9eb1ba]">
                  {formatDuration(videoPlayerState.currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(videoPlayerState.duration, 0.001)}
                  step={0.1}
                  value={Math.min(
                    videoPlayerState.currentTime,
                    videoPlayerState.duration
                  )}
                  onChange={(event) =>
                    handleFullscreenSeek(Number(event.currentTarget.value))
                  }
                  className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/25"
                />
                <span className="min-w-[3rem] text-right text-xs text-[#9eb1ba]">
                  {formatDuration(videoPlayerState.duration)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Volume2 className="size-4 text-[#9eb1ba]" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={videoPlayerState.muted ? 0 : videoPlayerState.volume}
                  onChange={(event) =>
                    handleFullscreenVolume(Number(event.currentTarget.value))
                  }
                  className="h-1 w-32 cursor-pointer appearance-none rounded-full bg-white/25"
                />

                {fullscreenVideoFile?.downloadUrl && (
                  <a
                    href={fullscreenVideoFile.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto"
                  >
                    <Button
                      type="button"
                      className="rounded-lg border border-white/15 bg-black/25 text-[#cfdde3] hover:bg-black/38"
                    >
                      <Download className="size-4" />
                      Descargar
                    </Button>
                  </a>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
