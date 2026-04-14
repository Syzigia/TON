import { convexApi, runConvexMutation, runConvexQuery } from "../client"
import { toIsoString } from "../shared"

function toProject(row: any) {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    s3Prefix: row.s3Prefix,
    createdAt: toIsoString(row._creationTime)!,
    updatedAt: toIsoString(row.updatedAtMs)!,
  }
}

function toNullableProject(row: any) {
  return row ? toProject(row) : null
}

export async function createProject(params: {
  id: string
  userId: string
  name: string
}) {
  const project = await runConvexMutation<any>(
    convexApi.db.projects.createProject,
    {
      id: params.id,
      userId: params.userId,
      name: params.name,
    }
  )

  return toProject(project)
}

export async function getProjectsByUser(userId: string) {
  const projects = await runConvexQuery<any[]>(
    convexApi.db.projects.getProjectsByUser,
    {
      userId,
    }
  )

  return projects.map(toProject)
}

export async function getProject(projectId: string) {
  const project = await runConvexQuery<any | null>(
    convexApi.db.projects.getProject,
    {
      projectId,
    }
  )

  return toNullableProject(project)
}

export async function getProjectByS3Prefix(s3Prefix: string) {
  const project = await runConvexQuery<any | null>(
    convexApi.db.projects.getProjectByS3Prefix,
    {
      s3Prefix,
    }
  )

  return toNullableProject(project)
}

export async function deleteProject(projectId: string) {
  await runConvexMutation<null>(convexApi.db.projects.deleteProject, {
    projectId,
  })
}
