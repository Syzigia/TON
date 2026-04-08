import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import ProjectWorkspaceClient from "@/components/dashboard/project-workspace-client"
import { getChatsByProject, getProject } from "@/src/mastra/db"
import { createProjectWorkspace } from "@/src/mastra/workspace/s3"
import {
  listProjectFilesSnapshot,
  sortProjectFiles,
} from "@/src/server/projects/files"

type ProjectPageProps = {
  params: Promise<{ projectId: string }>
  searchParams: Promise<{ chatId?: string }>
}

export default async function ProjectPage({
  params,
  searchParams,
}: ProjectPageProps) {
  const [{ projectId }, { chatId }] = await Promise.all([params, searchParams])
  const { userId } = await auth()

  if (!userId) {
    notFound()
  }

  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    notFound()
  }

  const [chats, files] = await Promise.all([
    getChatsByProject(projectId),
    (async () => {
      const { filesystem } = createProjectWorkspace(project.s3Prefix)
      return sortProjectFiles(await listProjectFilesSnapshot(filesystem))
    })(),
  ])

  return (
    <ProjectWorkspaceClient
      initialProject={{
        id: project.id,
        name: project.name,
      }}
      initialChats={chats}
      initialFiles={files.map((file) => ({
        ...file,
        inlineUrl: null,
        downloadUrl: null,
        urlExpiresAt: null,
      }))}
      initialChatId={typeof chatId === "string" ? chatId : null}
    />
  )
}
