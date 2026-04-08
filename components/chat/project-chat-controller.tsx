"use client"

import type { ComponentProps } from "react"

import { ChatDock } from "@/components/workspace/chat-dock"

export type ProjectChatControllerProps = ComponentProps<typeof ChatDock>

export function ProjectChatController(props: ProjectChatControllerProps) {
  return <ChatDock {...props} />
}
