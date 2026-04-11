import { getProject } from "@/src/mastra/db"
import { createRequestContext } from "@/src/mastra/workspace/context"

export const validMastraAgentIds = [
  "productionAgent",
  "coordinatorAgent",
  "photosAgent",
  "pdfAgent",
  "brandManualAgent",
  "audioVideoAgent",
  "projectExamplesAgent",
  "visualInspirationAgent",
  "industryShowcaseAgent",
  "creativeDirectionsAgent",
  "writerAgent",
  "creativeAgent",
] as const

export type MastraAgentId = (typeof validMastraAgentIds)[number]

export function isMastraAgentId(value: string): value is MastraAgentId {
  return validMastraAgentIds.includes(value as MastraAgentId)
}

/**
 * Creates a RequestContext with the project's S3 prefix resolved from DB.
 * Pass this to agent.stream() / agent.generate() so tools get the right workspace.
 */
export async function createProjectContext(userId: string, projectId: string) {
  const project = await getProject(projectId)
  if (!project || project.userId !== userId) {
    return null
  }

  const requestContext = createRequestContext({
    projectId,
    s3Prefix: project.s3Prefix,
    userId: userId,
  })

  return { project, requestContext }
}

let cachedMastra: Awaited<typeof import("@/src/mastra")>["mastra"] | null = null

export async function getMastraInstance() {
  if (cachedMastra) {
    return cachedMastra
  }

  const mod = await import("@/src/mastra")
  cachedMastra = mod.mastra
  return cachedMastra
}
