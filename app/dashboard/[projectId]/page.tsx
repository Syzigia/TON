"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useChat } from "@ai-sdk/react"
import { AnimatePresence, motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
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
  ArrowLeft,
  Bot,
  ChevronRight,
  Download,
  Expand,
  File,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
  Wrench,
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

function getDeterministicBentoSpan(file: ProjectFileRecord): string {
  if (file.kind === "audio") {
    return "row-span-1 col-span-2"
  }

  let hash = 0
  const str = file.path + file.size.toString()
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i)
    hash |= 0
  }
  const absHash = Math.abs(hash)

  if (file.kind === "video") {
    const videoShapes = [
      "row-span-3 col-span-3",
      "row-span-4 col-span-4",
      "row-span-5 col-span-5",
    ]
    return videoShapes[absHash % videoShapes.length]
  }

  const shapes = [
    "row-span-2 col-span-2",
    "row-span-3 col-span-2",
    "row-span-2 col-span-3",
    "row-span-4 col-span-3",
    "row-span-3 col-span-4",
  ]
  return shapes[absHash % shapes.length]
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

  const [chatCollapsed, setChatCollapsed] = useState(false)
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

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const loadMessagesRequestRef = useRef(0)
  const messageCacheRef = useRef<Record<string, UIMessage[]>>({})
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const handleWheel = (e: WheelEvent) => {
      const hasVerticalOverflow =
        container.scrollHeight > container.clientHeight + 1

      if (!hasVerticalOverflow && e.deltaY !== 0 && !e.shiftKey) {
        e.preventDefault()
        container.scrollLeft += e.deltaY
      }
    }

    container.addEventListener("wheel", handleWheel, { passive: false })
    return () => {
      container.removeEventListener("wheel", handleWheel)
    }
  }, [])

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
    setChatCollapsed(false)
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
    setChatCollapsed(false)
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
        setChatCollapsed(false)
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

      <div className="shrink-0 py-3 sm:py-4">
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

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.24em] text-[#728088]">
              WORKSPACE BENTO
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
                  <span key={crumb.path} className="flex items-center gap-1.5">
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
                Archivos y carpetas del proyecto ({visibleWorkspaceItems.length}
                )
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
          className="relative min-h-0 w-full flex-1 overflow-x-auto overflow-y-auto pb-4"
        >
          {filesLoading ? (
            <div className="grid h-full auto-cols-[140px] [grid-auto-flow:column_dense] grid-rows-[repeat(6,minmax(100px,1fr))] gap-1 pr-[1rem] sm:auto-cols-[160px] sm:gap-1.5 xl:auto-cols-[200px] xl:grid-rows-[repeat(6,minmax(120px,1fr))] xl:pr-[30rem]">
              {Array.from({ length: 8 }).map((_, index) => (
                <div
                  key={`skeleton-${index}`}
                  className="col-span-12 row-span-2 animate-pulse rounded-2xl border border-white/10 bg-black/22 md:col-span-6 xl:col-span-4"
                />
              ))}
            </div>
          ) : visibleWorkspaceItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/20 p-8 text-sm text-[#8a999f]">
              {activeWorkspacePath
                ? "Esta carpeta no tiene archivos todavia."
                : "No hay archivos en este proyecto. Sube PDF, imagenes, videos o audios para poblar el bento."}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeWorkspacePath ?? "root-workspace"}
                initial={{ opacity: 0, x: 24, scale: 0.985 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.985 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="grid h-full auto-cols-[140px] [grid-auto-flow:column_dense] grid-rows-[repeat(6,minmax(100px,1fr))] gap-1 pr-[1rem] sm:auto-cols-[160px] sm:gap-1.5 xl:auto-cols-[200px] xl:grid-rows-[repeat(6,minmax(120px,1fr))] xl:pr-[30rem]"
                onClick={clearSelectionIfWorkspaceBackground}
              >
                <AnimatePresence initial={false} mode="popLayout">
                  {visibleWorkspaceItems.map((item) => {
                    if (item.type === "folder") {
                      const isFolderSelected = selectedFolderKeys.includes(
                        item.key
                      )
                      const isFolderJustAdded =
                        typeof justAddedKeys[`folder-${item.key}`] === "number"
                      return (
                        <motion.article
                          key={`folder-${item.key}`}
                          layout
                          initial={{ opacity: 0, y: 12, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -10, scale: 0.96 }}
                          transition={{
                            duration: 0.24,
                            ease: [0.22, 1, 0.36, 1],
                            layout: {
                              type: "spring",
                              stiffness: 360,
                              damping: 30,
                            },
                          }}
                          onClick={(event: React.MouseEvent<HTMLElement>) => {
                            toggleFolderSelection(item.key, event)
                          }}
                          onDoubleClick={(
                            event: React.MouseEvent<HTMLElement>
                          ) => {
                            event.stopPropagation()
                            setActiveWorkspacePath(item.key)
                          }}
                          data-workspace-card="true"
                          className={cn(
                            "group col-span-3 row-span-3 cursor-pointer overflow-hidden rounded-2xl border border-white/12 bg-[#1e2529] shadow-[0_18px_36px_rgba(0,0,0,0.34)] transition-shadow duration-200 hover:shadow-[0_22px_42px_rgba(0,0,0,0.4)]",
                            isFolderSelected &&
                              "border-[#01aa99]/65 ring-1 ring-[#01aa99]/30",
                            isFolderJustAdded &&
                              "shadow-[0_0_30px_rgba(1,170,153,0.38)] ring-2 ring-[#01aa99]/60"
                          )}
                        >
                          <div className="relative flex h-[60%] items-center justify-center bg-[#2a3034]">
                            <div className="relative h-[5.1rem] w-[7.3rem]">
                              <div className="absolute top-0 left-2 h-6 w-[4rem] rounded-t-[0.8rem] rounded-br-[0.7rem] bg-[#01887a]" />
                              <div className="absolute top-[0.3rem] left-[1rem] h-2 w-[3.2rem] rounded-full bg-[#01887a]" />
                              <div className="absolute inset-x-0 top-3 h-[3.9rem] rounded-[0.9rem] bg-[#01887a]" />
                              <div className="absolute inset-x-0 top-[0.9rem] h-[4.2rem] rounded-[0.9rem] border border-[#028e80] bg-[#01aa99]" />
                              <div className="absolute inset-0 grid place-items-center text-[#07332f]">
                                <Folder className="size-5" />
                              </div>
                            </div>
                          </div>
                          <div className="flex h-[40%] flex-col justify-center border-t border-white/6 bg-[#1a2125] px-4">
                            <p className="truncate text-sm font-semibold text-[#dce7eb] sm:text-base">
                              {item.label}
                            </p>
                            <p className="mt-1 text-xs text-[#839198]">
                              {item.count} archivos
                            </p>
                          </div>
                        </motion.article>
                      )
                    }

                    const file = item.file
                    const isSelected = selectedFilePaths.includes(file.path)
                    const isJustAdded =
                      typeof justAddedKeys[file.path] === "number"
                    const FileTypeIcon = getFileTypeIcon(file.kind)
                    const fileDuration = mediaDurations[file.path]
                    const fileImageMeta = imageMetadata[file.path]

                    return (
                      <motion.article
                        key={file.path}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 0.96 }}
                        transition={{
                          duration: 0.24,
                          ease: [0.22, 1, 0.36, 1],
                          layout: {
                            type: "spring",
                            stiffness: 360,
                            damping: 30,
                          },
                        }}
                        onClick={(event: React.MouseEvent<HTMLElement>) =>
                          toggleFileSelection(file.path, event)
                        }
                        onDoubleClick={(
                          event: React.MouseEvent<HTMLElement>
                        ) => {
                          event.stopPropagation()
                          void openFilePreview(file)
                        }}
                        data-workspace-card="true"
                        className={cn(
                          "group relative cursor-pointer overflow-hidden rounded-xl border bg-[#1b2025] shadow-[0_4px_20px_rgba(0,0,0,0.4)]",
                          getDeterministicBentoSpan(file),
                          isSelected
                            ? "border-[#01aa99]/65 ring-1 ring-[#01aa99]/30"
                            : "border-white/10",
                          isJustAdded &&
                            "shadow-[0_0_30px_rgba(1,170,153,0.38)] ring-2 ring-[#01aa99]/60"
                        )}
                      >
                        <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-[#d3dee3]">
                          <FileTypeIcon className="size-3" />
                          {getFileTypeLabel(file.kind)}
                        </div>

                        {file.kind === "video" ? (
                          <>
                            <div className="absolute inset-0 bg-black/30" />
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

                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3">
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
                                <Maximize2 className="size-3.5" />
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
                          <div className="flex h-full flex-col">
                            <div className="relative min-h-0 flex-1 overflow-hidden bg-[#111417]">
                              {file.inlineUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={file.inlineUrl}
                                  alt={file.name}
                                  className="h-full w-full object-cover"
                                  onLoad={(event) =>
                                    registerImageMetadata(
                                      file.path,
                                      event.currentTarget.naturalWidth,
                                      event.currentTarget.naturalHeight
                                    )
                                  }
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-[#6f8088]">
                                  Preview no disponible
                                </div>
                              )}
                            </div>

                            <div className="space-y-2 border-t border-white/10 bg-[#171d21] p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#e6f0f3]">
                                    {file.name}
                                  </p>
                                  <p className="text-xs text-[#8ca0a8]">
                                    {formatBytes(file.size)} ·{" "}
                                    {formatFileDate(file.modifiedAt)}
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

                              <div className="rounded-lg border border-white/8 bg-black/18 px-2.5 py-1.5 text-[11px] text-[#9bb0b8]">
                                {fileImageMeta
                                  ? `${fileImageMeta.width} x ${fileImageMeta.height} px`
                                  : "Cargando metadatos..."}
                              </div>
                            </div>
                          </div>
                        ) : file.kind === "pdf" ? (
                          <div className="flex h-full flex-col">
                            <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0f1317]">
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
                                    onClick={(event) => event.stopPropagation()}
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
                          <div className="flex h-full flex-col justify-center p-3">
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

                            <div className="mt-4 flex items-center gap-3">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  void toggleAudioPlayback(file)
                                }}
                                className="shrink-0 rounded-full border border-white/15 bg-[#01aa99]/15 text-[#01aa99] hover:bg-[#01aa99]/30 hover:text-white"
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
                          <div className="flex h-full flex-col justify-between p-3">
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
                      </motion.article>
                    )
                  })}
                </AnimatePresence>
              </motion.div>
            </AnimatePresence>
          )}
        </section>
      </div>

      <motion.section
        layout
        className={cn(
          "fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:right-4 sm:w-[27rem] xl:right-6 xl:w-[28rem]",
          chatCollapsed ? "h-14" : "h-[min(80svh,760px)]"
        )}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#151b1f]/95 shadow-[0_28px_58px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.22em] text-[#7a8890]">
                CHAT FLOTANTE
              </p>
              <p className="truncate text-xs font-semibold text-[#dbe8ed]">
                {activeChat?.title ?? "Sin chat activo"}
              </p>
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={createChat}
                className="rounded-md border border-white/12 bg-black/25 text-[#b3c2c8] hover:bg-black/40"
              >
                <Plus className="size-3.5" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setChatCollapsed((prev) => !prev)}
                className="rounded-md border border-white/12 bg-black/25 text-[#b3c2c8] hover:bg-black/40"
              >
                {chatCollapsed ? (
                  <Maximize2 className="size-3.5" />
                ) : (
                  <Minimize2 className="size-3.5" />
                )}
              </Button>
            </div>
          </header>

          {!chatCollapsed && (
            <>
              <div className="border-b border-white/8 px-2 py-2">
                <ScrollArea className="w-full whitespace-nowrap">
                  <div className="flex items-center gap-1 pr-2">
                    {chatList.length === 0 ? (
                      <div className="rounded-md border border-dashed border-white/14 px-2 py-1 text-[11px] text-[#86969d]">
                        No hay conversaciones
                      </div>
                    ) : (
                      chatList.map((chat) => (
                        <div
                          key={chat.id}
                          onClick={() => selectChat(chat)}
                          className={cn(
                            "group flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors",
                            activeChat?.id === chat.id
                              ? "border-[#01aa99]/45 bg-[#12363a]/55 text-[#dcf9f6]"
                              : "border-white/10 bg-black/16 text-[#a2b3b9] hover:bg-black/25"
                          )}
                        >
                          <MessageSquare className="size-3" />
                          <span className="max-w-[9.5rem] truncate">
                            {chat.title}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={(event) => deleteChat(event, chat.id)}
                            className="size-5 rounded border border-transparent bg-transparent text-[#8fa0a8] opacity-0 transition-opacity group-hover:opacity-100 hover:border-[#d25b5b]/45 hover:bg-[#3b1f22]/60 hover:text-[#f09d9d]"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </div>

              <div className="min-h-0 flex-1 p-3">
                {!activeChat ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/14 bg-black/16 p-4 text-center text-xs text-[#8ea0a8]">
                    Crea o selecciona un chat para comenzar.
                  </div>
                ) : (
                  <ScrollArea className="h-full pr-1">
                    <div className="space-y-3 pr-2 pb-4">
                      {messages.map((message) => (
                        <MessageBubble key={message.id} message={message} />
                      ))}

                      {messages.length === 0 && status === "ready" && (
                        <div className="rounded-xl border border-dashed border-white/15 bg-black/20 px-3 py-5 text-sm text-[#8a999f]">
                          No hay mensajes en este chat.
                        </div>
                      )}

                      {status === "submitted" && (
                        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/18 px-3 py-2 text-xs text-[#96a7ad]">
                          <Loader2 className="size-3.5 animate-spin" />
                          Procesando respuesta...
                        </div>
                      )}

                      <div ref={messagesEndRef} />
                    </div>
                  </ScrollArea>
                )}
              </div>

              <div className="border-t border-white/10 bg-[#11161a]/85 p-2.5">
                {selectedFiles.length > 0 && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#01aa99]/35 bg-[#102c30]/58 px-2.5 py-1.5 text-xs text-[#d2f5f1]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded-md border border-[#01aa99]/35 bg-[#01aa99]/15 px-1.5 py-0.5 text-[10px] font-semibold">
                        {selectedFiles.length === 1
                          ? getFileTypeLabel(selectedFiles[0].kind)
                          : `${selectedFiles.length} archivos`}
                      </span>
                      <span className="truncate">
                        {selectedFiles.length === 1
                          ? selectedFiles[0].name
                          : selectedFiles.map((f) => f.name).join(", ")}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFilePaths([])
                        setSelectedFolderKeys([])
                      }}
                      className="text-[#9fd6d0] hover:text-[#d7f9f4]"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#101418]/88 p-2">
                  <Textarea
                    placeholder="Escribe un mensaje..."
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault()
                        handleSend()
                      }
                    }}
                    className="min-h-11 flex-1 resize-none rounded-xl border-white/10 bg-[#14191d]/90 px-3 py-2 text-sm text-[#d7e5ea] placeholder:text-[#6f7d84] focus-visible:border-[#01aa99]/60 focus-visible:ring-[#01aa99]/25"
                    rows={1}
                  />
                  <Button
                    type="button"
                    size="icon"
                    disabled={isLoading || !input.trim()}
                    onClick={handleSend}
                    className="size-11 rounded-xl border border-[#1aa99d]/65 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] text-[#031918] shadow-[0_0_22px_rgba(0,169,152,0.24)] hover:from-[#2ad3c2] hover:to-[#0da99b] disabled:opacity-40 disabled:shadow-none disabled:grayscale"
                  >
                    <Send className="size-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </motion.section>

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
                    <Minimize2 className="size-3.5" />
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

function MessageBubble({ message }: { message: UIMessage }) {
  const toolParts = message.parts.filter((part) => isToolPart(part))
  const textParts = message.parts.filter((part) => part.type === "text")
  const isUser = message.role === "user"

  return (
    <div
      className={cn("flex gap-2.5", isUser ? "justify-end" : "justify-start")}
    >
      {!isUser && (
        <div className="mt-1 grid size-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/18">
          <Bot className="size-3.5 text-[#8ea1a8]" />
        </div>
      )}

      <div
        className={cn(
          "max-w-[94%] min-w-0 rounded-2xl border px-3 py-2.5",
          isUser
            ? "border-[#01aa99]/42 bg-[#0f3134]/66 text-[#d7f7f4]"
            : "border-white/10 bg-[#14191d]/86 text-[#d5e2e7]"
        )}
      >
        {toolParts.map((part) => {
          const toolName =
            "toolName" in part
              ? (part.toolName as string)
              : part.type.replace(/^tool-/, "")
          const toolCallId =
            "toolCallId" in part ? (part.toolCallId as string) : part.type
          const state = "state" in part ? (part.state as string) : "unknown"
          const isDone = state === "result" || state === "output-available"

          return (
            <div
              key={toolCallId}
              className="mb-2 flex items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-[11px] text-[#95a7ae]"
            >
              {isDone ? (
                <Wrench className="size-3 shrink-0 text-[#15b9ab]" />
              ) : (
                <Loader2 className="size-3 shrink-0 animate-spin text-[#89a1a6]" />
              )}
              <span className="truncate">{formatToolName(toolName)}</span>
              {isDone && (
                <span className="ml-auto text-[10px] font-semibold tracking-[0.12em] text-[#67df95]">
                  DONE
                </span>
              )}
            </div>
          )
        })}

        <div className="text-[13px] leading-6 whitespace-pre-wrap">
          {textParts.map((part, index) =>
            part.type === "text" ? <span key={index}>{part.text}</span> : null
          )}
        </div>
      </div>

      {isUser && (
        <div className="mt-1 grid size-7 shrink-0 place-items-center rounded-lg border border-[#01aa99]/40 bg-[#0e2b30]/70">
          <User className="size-3.5 text-[#74dfd4]" />
        </div>
      )}
    </div>
  )
}
