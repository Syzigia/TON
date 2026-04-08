import type { UIMessage } from "ai"

// ── Agent status ───────────────────────────────────────────────────────────

export type AgentStatus = "submitted" | "streaming" | "ready" | "error"

// ── Project ────────────────────────────────────────────────────────────────

export type Project = {
  id: string
  name: string
}

// ── Chat ───────────────────────────────────────────────────────────────────

export type ChatRecord = {
  id: string
  title: string
  threadId: string
  createdAt: string
}

// ── Project files ──────────────────────────────────────────────────────────

export type ProjectFileKind =
  | "pdf"
  | "image"
  | "video"
  | "audio"
  | "text"
  | "other"

export type ProjectFileRecord = {
  path: string
  name: string
  size: number
  mimeType: string
  kind: ProjectFileKind
  modifiedAt: string | null
  imageWidth?: number | null
  imageHeight?: number | null
  imageBlurDataUrl?: string | null
}

export type ProjectFileWithUrls = ProjectFileRecord & {
  inlineUrl: string | null
  downloadUrl: string | null
  urlExpiresAt: number | null
}

export type ProjectFilesResponse = {
  files?: ProjectFileRecord[]
}

export type ProjectFileUrlRecord = {
  path: string
  inlineUrl: string
  downloadUrl: string
  expiresInSeconds: number
  mimeType: string
}

export type ProjectFileUrlsResponse = {
  urls?: ProjectFileUrlRecord[]
}

export type ProjectFileLookupRecord = ProjectFileRecord & {
  inlineUrl?: string
  downloadUrl?: string
  expiresInSeconds?: number
}

export type ProjectFileLookupResponse = {
  files?: ProjectFileLookupRecord[]
  missing?: string[]
}

// ── Stored messages (API shape) ────────────────────────────────────────────

export type StoredMessage = {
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

export type ChatMessagesResponse = {
  messages?: StoredMessage[]
}

// ── Workspace layout ───────────────────────────────────────────────────────

export type WorkspaceCardItem =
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

export type LoadedChatMessages = {
  ok: boolean
  messages: UIMessage[]
}

// ── Approvals ──────────────────────────────────────────────────────────────

export type PendingApproval = {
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

export type ApprovalsResponse = {
  pending?: PendingApproval[]
}

// ── Realtime events ────────────────────────────────────────────────────────

export type WorkspaceRealtimeEvent = {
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

export type LoadProjectFilesOptions = {
  autoSelectNew?: boolean
  eventPaths?: string[]
  eventFolders?: string[]
  eventType?: WorkspaceRealtimeEvent["eventType"]
  background?: boolean
}
