import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { toIsoString } from "../shared"

function toChat(row: any) {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    threadId: row.threadId,
    createdAt: toIsoString(row._creationTime)!,
    updatedAt: toIsoString(row.updatedAtMs)!,
  }
}

function toNullableChat(row: any) {
  return row ? toChat(row) : null
}

export async function createChat(params: {
  id: string
  projectId: string
  title: string
  threadId: string
}) {
  const chat = await runConvexMutation<any>(convexApi.db.chats.createChat, {
    id: params.id,
    projectId: params.projectId,
    title: params.title,
    threadId: params.threadId,
  })

  return toChat(chat)
}

export async function getChatsByProject(projectId: string) {
  const chats = await runConvexQuery<any[]>(
    convexApi.db.chats.getChatsByProject,
    {
      projectId,
    }
  )

  return chats.map(toChat)
}

export async function getChat(chatId: string) {
  const chat = await runConvexQuery<any | null>(convexApi.db.chats.getChat, {
    chatId,
  })

  return toNullableChat(chat)
}

export async function updateChatTitle(chatId: string, title: string) {
  await runConvexMutation<any | null>(convexApi.db.chats.updateChatTitle, {
    chatId,
    title,
  })
}

export async function deleteChat(chatId: string) {
  await runConvexMutation<null>(convexApi.db.chats.deleteChat, { chatId })
}
