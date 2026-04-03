import type { ProjectFileKind } from "@/types/workspace"
import { File, FileAudio, FileImage, FileText, FileVideo } from "lucide-react"

// ── Byte formatting ────────────────────────────────────────────────────────

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  const value = bytes / 1024 ** exponent
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

// ── Duration formatting ────────────────────────────────────────────────────

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return "--:--"

  const total = Math.max(0, Math.round(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

// ── Date formatting ────────────────────────────────────────────────────────

export function formatFileDate(isoDate: string | null): string {
  if (!isoDate) return "No date"

  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return "No date"

  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

// ── Tool name formatting ───────────────────────────────────────────────────

export function formatToolName(name: string): string {
  return name.replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase())
}

// ── File type icon mapping ─────────────────────────────────────────────────

export function getFileTypeIcon(kind: ProjectFileKind) {
  switch (kind) {
    case "pdf":
      return FileText
    case "image":
      return FileImage
    case "video":
      return FileVideo
    case "audio":
      return FileAudio
    case "text":
      return FileText
    default:
      return File
  }
}

// ── File type labels ───────────────────────────────────────────────────────

export function getFileTypeLabel(kind: ProjectFileKind): string {
  switch (kind) {
    case "pdf":
      return "PDF"
    case "image":
      return "Image"
    case "video":
      return "Video"
    case "audio":
      return "Audio"
    case "text":
      return "Text"
    default:
      return "File"
  }
}
