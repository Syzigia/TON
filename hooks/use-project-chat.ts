"use client"

import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { stripEphemeralContext } from "@/lib/chat-ephemeral-context"
import {
  filterVisibleAssistantParts,
  stripInternalCoordinatorFeedback,
} from "@/lib/internal-chat-feedback"
import { makeTitleFromMessage } from "@/hooks/project-workspace-utils"
import type {
  ApprovalsResponse,
  ChatMessagesResponse,
  ChatRecord,
  LoadedChatMessages,
  PendingApproval,
  ProjectFileWithUrls,
} from "@/types/workspace"

type UseProjectChatParams = {
  projectId: string
  initialChats: ChatRecord[]
  initialChatId?: string | null
  requireApproval: boolean
  selectedFile: ProjectFileWithUrls | null
  selectedFiles: ProjectFileWithUrls[]
  onMessageStarted?: () => void
}

export function useProjectChat({
  projectId,
  initialChats,
  initialChatId = null,
  requireApproval,
  selectedFile,
  selectedFiles,
  onMessageStarted,
}: UseProjectChatParams) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const chatIdFromUrl = searchParams.get("chatId")

  const [chatList, setChatList] = useState<ChatRecord[]>(initialChats)
  const [activeChat, setActiveChat] = useState<ChatRecord | null>(() => {
    if (!initialChats.length) return null

    return (
      (initialChatId
        ? initialChats.find((chat) => chat.id === initialChatId)
        : null) ??
      initialChats[0] ??
      null
    )
  })
  const [input, setInput] = useState("")
  const [chatExpanded, setChatExpanded] = useState(false)
  const [hasUnread, setHasUnread] = useState(false)
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>(
    []
  )
  const [approvalsLoading, setApprovalsLoading] = useState(false)

  const messageCacheRef = useRef<Record<string, UIMessage[]>>({})
  const loadMessagesRequestRef = useRef(0)
  const approvalsRefreshRef = useRef<{
    chatId: string
    promise: Promise<void>
  } | null>(null)
  const pendingUrlChatIdRef = useRef<string | null>(null)
  const pendingSendRef = useRef<{
    text: string
    body: Record<string, unknown>
  } | null>(null)
  const prevMessagesLenRef = useRef(0)
  const scrollFrameRef = useRef<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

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
    [activeChat?.id, projectId, requireApproval]
  )

  const { messages, sendMessage, setMessages, status } = useChat({
    id: `project-${projectId}-chat-${activeChat?.id ?? "pending"}`,
    transport: chatTransport,
    onToolCall: async ({ toolCall }) => {
      const activeChatId = activeChat?.id
      if (
        !requireApproval ||
        !toolCall.toolName ||
        !toolCall.toolCallId ||
        !activeChatId
      ) {
        return
      }

      void refreshApprovals(activeChatId)
    },
  })

  const isLoading = status === "submitted" || status === "streaming"

  const replaceChatUrl = useCallback(
    (chatId: string | null) => {
      const currentUrlChatId = chatIdFromUrl ?? null
      if (currentUrlChatId === chatId) {
        pendingUrlChatIdRef.current = null
        return
      }

      pendingUrlChatIdRef.current = chatId
      const nextUrl = chatId
        ? `/dashboard/${projectId}?chatId=${chatId}`
        : `/dashboard/${projectId}`

      router.replace(nextUrl, { scroll: false })
    },
    [chatIdFromUrl, projectId, router]
  )

  const cacheMessages = useCallback(
    (chatId: string, nextMessages: UIMessage[]) => {
      messageCacheRef.current[chatId] = nextMessages
    },
    []
  )

  const clearCachedMessages = useCallback((chatId: string) => {
    delete messageCacheRef.current[chatId]
  }, [])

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

  const refreshApprovals = useCallback(async (chatId: string) => {
    if (!chatId) return

    const inFlight = approvalsRefreshRef.current
    if (inFlight?.chatId === chatId) {
      await inFlight.promise
      return
    }

    setApprovalsLoading(true)
    const refreshPromise = (async () => {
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
        if (approvalsRefreshRef.current?.chatId === chatId) {
          approvalsRefreshRef.current = null
        }
      }
    })()

    approvalsRefreshRef.current = {
      chatId,
      promise: refreshPromise,
    }

    await refreshPromise
  }, [])

  const handleApprovalDecision = useCallback(
    async (approval: PendingApproval, decision: "approve" | "decline") => {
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
    },
    [activeChat, cacheMessages, loadChatMessages, refreshApprovals, setMessages]
  )

  useEffect(() => {
    const pending = pendingSendRef.current
    if (!pending || !activeChat?.id) return

    pendingSendRef.current = null
    sendMessage({ text: pending.text }, { body: pending.body })
  }, [activeChat?.id, sendMessage])

  useEffect(() => {
    const pendingChatId = pendingUrlChatIdRef.current
    if (pendingChatId) {
      if (chatIdFromUrl === pendingChatId) {
        pendingUrlChatIdRef.current = null
      } else {
        return
      }
    }

    if (!chatIdFromUrl || !chatList.length) return

    const matchingChat = chatList.find((chat) => chat.id === chatIdFromUrl)
    if (!matchingChat || activeChat?.id === matchingChat.id) return

    setActiveChat(matchingChat)
  }, [activeChat?.id, chatIdFromUrl, chatList])

  useEffect(() => {
    const requestId = ++loadMessagesRequestRef.current
    const activeChatId = activeChat?.id ?? null

    async function hydrateActiveChat() {
      if (!activeChatId) {
        setMessages([])
        return
      }

      const cached = messageCacheRef.current[activeChatId]
      setMessages(cached ?? [])

      const loaded = await loadChatMessages(activeChatId)
      if (requestId !== loadMessagesRequestRef.current || !loaded.ok) return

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
  }, [activeChat, refreshApprovals])

  useEffect(() => {
    const activeChatId = activeChat?.id
    if (!activeChatId) return
    cacheMessages(activeChatId, messages)
  }, [activeChat?.id, cacheMessages, messages])

  useEffect(() => {
    if (scrollFrameRef.current !== null) {
      cancelAnimationFrame(scrollFrameRef.current)
    }

    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null
      messagesEndRef.current?.scrollIntoView({
        behavior: status === "streaming" ? "auto" : "smooth",
      })
    })

    return () => {
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current)
        scrollFrameRef.current = null
      }
    }
  }, [messages, status])

  useEffect(() => {
    if (messages.length > prevMessagesLenRef.current && !chatExpanded) {
      setHasUnread(true)
    }
    prevMessagesLenRef.current = messages.length
  }, [chatExpanded, messages.length])

  useEffect(() => {
    if (chatExpanded) {
      setHasUnread(false)
    }
  }, [chatExpanded])

  const renameChat = useCallback(
    async (chatId: string, title: string) => {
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
    },
    [projectId]
  )

  const createChat = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/chats`, {
      method: "POST",
    })
    if (!res.ok) return

    const chat = (await res.json()) as ChatRecord
    setChatList((prev) => [chat, ...prev])
    setActiveChat(chat)
    replaceChatUrl(chat.id)
    setMessages([])
    cacheMessages(chat.id, [])
    setInput("")
    setChatExpanded(true)
  }, [cacheMessages, projectId, replaceChatUrl, setMessages])

  const deleteChat = useCallback(
    async (event: React.MouseEvent, chatId: string) => {
      event.stopPropagation()

      await fetch(`/api/projects/${projectId}/chats/${chatId}`, {
        method: "DELETE",
      })

      setChatList((prev) => prev.filter((chat) => chat.id !== chatId))
      clearCachedMessages(chatId)

      if (activeChat?.id === chatId) {
        const remainingChats = chatList.filter((chat) => chat.id !== chatId)
        const nextActiveChat = remainingChats[0] ?? null
        setActiveChat(nextActiveChat)
        replaceChatUrl(nextActiveChat?.id ?? null)
        setMessages([])
        setInput("")
      }
    },
    [
      activeChat?.id,
      chatList,
      clearCachedMessages,
      projectId,
      replaceChatUrl,
      setMessages,
    ]
  )

  const selectChat = useCallback(
    (chat: ChatRecord) => {
      setActiveChat(chat)
      replaceChatUrl(chat.id)
      setInput("")
      setChatExpanded(true)
    },
    [replaceChatUrl]
  )

  const handleSend = useCallback(async () => {
    if (!input.trim() || isLoading) return

    onMessageStarted?.()
    const userText = input.trim()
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
      selectedFilePath: selectedFile?.path,
      selectedFileName: selectedFile?.name,
      selectedFileKind: selectedFile?.kind,
      selectedFileMimeType: selectedFile?.mimeType,
      selectedFileSize: selectedFile?.size,
      selectedFileModifiedAt: selectedFile?.modifiedAt,
      selectedFiles: filesToSend,
    })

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

        pendingSendRef.current = {
          text: userText,
          body: buildBody(chat.id),
        }

        setMessages([])
        cacheMessages(chat.id, [])
        setChatExpanded(true)
        setActiveChat(chat)
        replaceChatUrl(chat.id)
      } catch {
        return
      }

      setInput("")
      return
    }

    if (activeChat.title.startsWith("Chat ")) {
      void renameChat(activeChat.id, makeTitleFromMessage(userText))
    }

    sendMessage({ text: userText }, { body: buildBody(activeChat.id) })
    setInput("")
  }, [
    activeChat,
    cacheMessages,
    input,
    isLoading,
    onMessageStarted,
    projectId,
    renameChat,
    replaceChatUrl,
    selectedFile,
    selectedFiles,
    sendMessage,
    setMessages,
  ])

  return {
    activeChat,
    approvalsLoading,
    chatExpanded,
    chatList,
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
    createChat,
  }
}
