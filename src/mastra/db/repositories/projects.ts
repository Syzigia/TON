import { desc, eq } from "drizzle-orm"
import { db } from "../client"
import { projects } from "../schema"

export async function createProject(params: {
  id: string
  userId: string
  name: string
}) {
  const s3Prefix = `users/${params.userId}/${params.id}`
  const [project] = await db
    .insert(projects)
    .values({
      id: params.id,
      userId: params.userId,
      name: params.name,
      s3Prefix,
    })
    .returning()

  return project
}

export async function getProjectsByUser(userId: string) {
  return db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt))
}

export async function getProject(projectId: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))

  return project ?? null
}

export async function getProjectByS3Prefix(s3Prefix: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.s3Prefix, s3Prefix))

  return project ?? null
}

export async function deleteProject(projectId: string) {
  await db.delete(projects).where(eq(projects.id, projectId))
}
