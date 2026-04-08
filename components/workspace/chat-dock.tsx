"use client"

import { memo, useCallback, useEffect, useMemo, useRef } from "react"
import type { UIMessage } from "ai"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { stripInternalCoordinatorFeedback } from "@/lib/internal-chat-feedback"
import { AgentStatusIndicator } from "@/components/ui/agent-status-indicator"
import { ChatMarkdown } from "@/components/ui/chat-markdown"
import { formatToolName, getFileTypeLabel } from "@/lib/format-utils"
import gsap from "gsap"
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react"
import type {
  ChatRecord,
  PendingApproval,
  ProjectFileWithUrls,
} from "@/types/workspace"

// ── Props ──────────────────────────────────────────────────────────────────

export type ChatDockProps = {
  expanded: boolean
  onSetExpanded: (expanded: boolean) => void

  chatList: ChatRecord[]
  activeChat: ChatRecord | null
  onSelectChat: (chat: ChatRecord) => void
  onCreateChat: () => void
  onDeleteChat: (e: React.MouseEvent, chatId: string) => void

  messages: UIMessage[]
  input: string
  onInputChange: (value: string) => void
  onSend: () => void
  isLoading: boolean
  status: string
  messagesEndRef: React.RefObject<HTMLDivElement | null>

  selectedFiles: ProjectFileWithUrls[]
  onClearSelection: () => void

  pendingApprovals: PendingApproval[]
  hasUnread: boolean
  utilityControls?: React.ReactNode
}

// ── Helpers ────────────────────────────────────────────────────────────────

function isToolPart(part: UIMessage["parts"][number]): boolean {
  return part.type.startsWith("tool-") || part.type === "dynamic-tool"
}

function getToolPartDescriptor(
  part: UIMessage["parts"][number],
  index: number
): {
  key: string
  toolName: string
  isDone: boolean
} {
  if (
    part.type === "tool-invocation" &&
    "toolInvocation" in part &&
    part.toolInvocation &&
    typeof part.toolInvocation === "object"
  ) {
    const invocation = part.toolInvocation as {
      toolCallId?: unknown
      toolName?: unknown
      state?: unknown
    }
    const toolCallId =
      typeof invocation.toolCallId === "string" && invocation.toolCallId
        ? invocation.toolCallId
        : `tool-invocation-${index}`
    const toolName =
      typeof invocation.toolName === "string" && invocation.toolName
        ? invocation.toolName
        : "tool"
    const state =
      typeof invocation.state === "string" ? invocation.state : "call"

    return {
      key: `${toolCallId}-${index}`,
      toolName,
      isDone: state === "result",
    }
  }

  const toolName =
    "toolName" in part && typeof part.toolName === "string"
      ? part.toolName
      : part.type.replace(/^tool-/, "")
  const toolCallId =
    "toolCallId" in part && typeof part.toolCallId === "string"
      ? part.toolCallId
      : `${part.type}-${toolName}-${index}`
  const state = "state" in part ? (part.state as string) : "unknown"

  return {
    key: toolCallId,
    toolName,
    isDone: state === "result" || state === "output-available",
  }
}

// ── Collapsed dock height (px) ─────────────────────────────────────────────
const DOCK_COLLAPSED_HEIGHT = 56

// ── MessageBubble (memoized to avoid re-render on every streaming token) ──

type MessageBubbleProps = {
  message: UIMessage
  isLastAssistant?: boolean
  status?: string
}

const MessageBubble = memo(function MessageBubble({
  message,
  isLastAssistant,
  status,
}: MessageBubbleProps) {
  const toolParts = message.parts.filter((part) => isToolPart(part))
  const isUser = message.role === "user"
  const textParts = message.parts
    .filter((part) => part.type === "text")
    .flatMap((part) => {
      if (isUser || typeof part.text !== "string") {
        return [part]
      }

      const cleaned = stripInternalCoordinatorFeedback(part.text)
      if (!cleaned) {
        return []
      }

      if (cleaned === part.text.trim()) {
        return [part]
      }

      return [
        {
          ...part,
          text: cleaned,
        },
      ]
    })

  const showIndicator =
    !isUser &&
    isLastAssistant &&
    (status === "submitted" || status === "streaming")

  return (
    <div
      className={cn("flex gap-2.5", isUser ? "justify-end" : "justify-start")}
    >
      {!isUser && (
        <div className="relative mt-1 grid size-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/18">
          {showIndicator ? (
            <AgentStatusIndicator
              status={status as "submitted" | "streaming"}
              size={28}
              className="absolute inset-0"
            />
          ) : (
            <Bot className="size-3.5 text-[#8ea1a8]" />
          )}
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
        {toolParts.map((part, index) => {
          const { key, toolName, isDone } = getToolPartDescriptor(part, index)

          return (
            <div
              key={key}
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

        <div className="text-[13px] leading-6">
          {textParts.map((part, index) =>
            part.type === "text" ? (
              <ChatMarkdown key={index} content={part.text} />
            ) : null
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
})

// ── ChatDock ───────────────────────────────────────────────────────────────

export function ChatDock({
  expanded,
  onSetExpanded,
  chatList,
  activeChat,
  onSelectChat,
  onCreateChat,
  onDeleteChat,
  messages,
  input,
  onInputChange,
  onSend,
  isLoading,
  status,
  messagesEndRef,
  selectedFiles,
  onClearSelection,
  pendingApprovals,
  hasUnread,
  utilityControls,
}: ChatDockProps) {
  const dockRef = useRef<HTMLDivElement>(null)

  // Determine the last assistant message ID for the animated indicator
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i].id
    }
    return null
  }, [messages])

  // ── GSAP expand / collapse ───────────────────────────────────────────
  // Re-run when `expanded` toggles or when the presence of selected files
  // changes (the context-chips row adds height to the collapsed dock).
  const hasSelectedFiles = selectedFiles.length > 0

  useEffect(() => {
    const el = dockRef.current
    if (!el) return

    // Kill any in-flight animation to prevent conflicts
    gsap.killTweensOf(el)

    if (expanded) {
      gsap.to(el, {
        height: "min(55vh, 480px)",
        duration: 0.35,
        ease: "power3.out",
      })
    } else {
      // Use a taller collapsed height when context-chips row is present
      // so the textarea + send button are never clipped.
      const collapsedH = hasSelectedFiles ? 100 : DOCK_COLLAPSED_HEIGHT
      gsap.to(el, {
        height: collapsedH,
        duration: 0.28,
        ease: "power3.inOut",
      })
    }

    return () => {
      gsap.killTweensOf(el)
    }
  }, [expanded, hasSelectedFiles])

  // ── Auto-scroll messages to bottom (only on new message IDs) ──────
  const prevMessageCountRef = useRef(0)
  useEffect(() => {
    if (expanded && messages.length > prevMessageCountRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
    prevMessageCountRef.current = messages.length
  }, [messages.length, expanded, messagesEndRef])

  // ── Escape key → collapse ────────────────────────────────────────────
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && expanded) {
        onSetExpanded(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [expanded, onSetExpanded])

  // ── Send handler (Enter / button click) ──────────────────────────────
  const handleSendAndExpand = useCallback(() => {
    onSend()
    if (!expanded) {
      onSetExpanded(true)
    }
  }, [onSend, expanded, onSetExpanded])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault()
        handleSendAndExpand()
      }
    },
    [handleSendAndExpand]
  )

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div
      ref={dockRef}
      data-onboarding="chat-dock"
      className="absolute right-0 bottom-0 left-0 z-30 flex flex-col overflow-hidden rounded-t-2xl border-t border-r border-l border-white/10 bg-[#121516]/95 backdrop-blur-xl"
      style={{ height: DOCK_COLLAPSED_HEIGHT }}
    >
      {/* ── Expanded: header + tabs + messages (kept in DOM, hidden via CSS) ── */}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          !expanded && "invisible h-0 overflow-hidden"
        )}
      >
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
          <div className="flex items-center gap-3">
            <div className="grid size-7 place-items-center rounded-lg border border-[#01aa99]/30 bg-[#01aa99]/10">
              <Bot className="size-3.5 text-[#01aa99]" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.22em] text-[#7a8890]">
                COPILOT
              </p>
              <p className="truncate text-xs font-semibold text-[#dbe8ed]">
                {activeChat?.title ?? "No active chat"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onCreateChat}
              className="rounded-md border border-white/12 bg-black/25 text-[#b3c2c8] hover:bg-black/40"
            >
              <Plus className="size-3.5" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onSetExpanded(false)}
              className="rounded-md border border-white/12 bg-black/25 text-[#b3c2c8] hover:bg-black/40"
            >
              <ChevronDown className="size-3.5" />
            </Button>
          </div>
        </header>

        {/* Chat tabs */}
        <div className="shrink-0 border-b border-white/8 px-3 py-2">
          <ScrollArea className="w-full whitespace-nowrap">
            <div className="flex items-center gap-1.5 pr-2">
              {chatList.length === 0 ? (
                <div className="rounded-md border border-dashed border-white/14 px-2 py-1 text-[11px] text-[#86969d]">
                  No conversations
                </div>
              ) : (
                chatList.map((chat) => (
                  <div
                    key={chat.id}
                    onClick={() => onSelectChat(chat)}
                    className={cn(
                      "group flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors",
                      activeChat?.id === chat.id
                        ? "border-[#01aa99]/45 bg-[#12363a]/55 text-[#dcf9f6]"
                        : "border-white/10 bg-black/16 text-[#a2b3b9] hover:bg-black/25"
                    )}
                  >
                    <MessageSquare className="size-3" />
                    <span className="max-w-[12rem] truncate">{chat.title}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={(event) => onDeleteChat(event, chat.id)}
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

        {/* Messages area */}
        <div className="min-h-0 flex-1 p-3">
          {!activeChat ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/14 bg-black/16 p-4 text-center text-xs text-[#8ea0a8]">
              Create or select a chat to get started.
            </div>
          ) : (
            <ScrollArea className="h-full pr-1">
              <div className="space-y-3 pr-2 pb-4">
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    isLastAssistant={message.id === lastAssistantId}
                    status={status}
                  />
                ))}

                {messages.length === 0 && status === "ready" && (
                  <div className="rounded-xl border border-dashed border-white/15 bg-black/20 px-3 py-5 text-sm text-[#8a999f]">
                    No messages in this chat.
                  </div>
                )}

                {status === "submitted" && (
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/18 px-3 py-2 text-xs text-[#96a7ad]">
                    <AgentStatusIndicator status="submitted" size={16} />
                    Processing response...
                  </div>
                )}

                {status === "streaming" && (
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/18 px-3 py-2 text-xs text-[#96a7ad]">
                    <AgentStatusIndicator status="streaming" size={16} />
                    Generating response...
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>
          )}
        </div>
      </div>

      {/* ── Input bar (always visible — collapsed or expanded) ───────── */}
      <div className="shrink-0 border-t border-white/10 bg-[#11161a]/85 px-3 py-2">
        {/* Selected files chips (only when expanded or in collapsed) */}
        {selectedFiles.length > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#01aa99]/35 bg-[#102c30]/58 px-2.5 py-1.5 text-xs text-[#d2f5f1]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded-md border border-[#01aa99]/35 bg-[#01aa99]/15 px-1.5 py-0.5 text-[10px] font-semibold">
                {selectedFiles.length === 1
                  ? getFileTypeLabel(selectedFiles[0].kind)
                  : `${selectedFiles.length} files`}
              </span>
              <span className="truncate">
                {selectedFiles.length === 1
                  ? selectedFiles[0].name
                  : selectedFiles.map((f) => f.name).join(", ")}
              </span>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[#9fd6d0] hover:text-[#d7f9f4]"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <Textarea
            placeholder="Type a message..."
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            className="min-h-9 flex-1 resize-none rounded-xl border-white/10 bg-[#14191d]/90 px-3 py-2 text-sm text-[#d7e5ea] placeholder:text-[#6f7d84] focus-visible:border-[#01aa99]/60 focus-visible:ring-[#01aa99]/25"
            rows={1}
          />

          {isLoading ? (
            <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/12 bg-black/25">
              <AgentStatusIndicator
                status={status as "submitted" | "streaming"}
                size={32}
              />
            </div>
          ) : (
            <Button
              type="button"
              size="icon"
              disabled={!input.trim()}
              onClick={handleSendAndExpand}
              className="size-9 rounded-xl border border-[#1aa99d]/65 bg-gradient-to-b from-[#1fc6b6] to-[#09988b] text-[#031918] shadow-[0_0_22px_rgba(0,169,152,0.24)] hover:from-[#2ad3c2] hover:to-[#0da99b] disabled:opacity-40 disabled:shadow-none disabled:grayscale"
            >
              <Send className="size-3.5" />
            </Button>
          )}

          {utilityControls ? (
            <div className="flex shrink-0 items-center gap-2">
              {utilityControls}
            </div>
          ) : null}

          {/* Expand / collapse toggle */}
          <button
            type="button"
            onClick={() => onSetExpanded(!expanded)}
            className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-white/12 bg-black/25 text-[#b3c2c8] transition-colors hover:bg-black/40"
          >
            {expanded ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronUp className="size-4" />
            )}

            {/* Unread / pending notification dot */}
            {(hasUnread || pendingApprovals.length > 0) && !expanded && (
              <span className="absolute -top-1 -right-1 grid size-4 animate-pulse place-items-center rounded-full bg-[#01aa99] text-[8px] font-bold text-[#031918]">
                {pendingApprovals.length > 0 ? pendingApprovals.length : ""}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
