import { desc, eq, sql } from "drizzle-orm"
import { db } from "../client"
import { chats } from "../schema"

export async function createChat(params: {
  id: string
  projectId: string
  title: string
  threadId: string
}) {
  const [chat] = await db
    .insert(chats)
    .values({
      id: params.id,
      projectId: params.projectId,
      title: params.title,
      threadId: params.threadId,
    })
    .returning()

  return chat
}

export async function getChatsByProject(projectId: string) {
  return db
    .select()
    .from(chats)
    .where(eq(chats.projectId, projectId))
    .orderBy(desc(chats.createdAt))
}

export async function getChat(chatId: string) {
  const [chat] = await db.select().from(chats).where(eq(chats.id, chatId))
  return chat ?? null
}

export async function updateChatTitle(chatId: string, title: string) {
  await db
    .update(chats)
    .set({ title, updatedAt: sql`datetime('now')` })
    .where(eq(chats.id, chatId))
}

export async function deleteChat(chatId: string) {
  await db.delete(chats).where(eq(chats.id, chatId))
}
