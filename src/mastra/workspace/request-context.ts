import { RequestContext } from "@mastra/core/request-context"
import type { ToolExecutionMode } from "../tools/tool-semantics"
import {
  createProjectWorkspace,
  getDefaultS3Filesystem,
  getDefaultS3Workspace,
} from "./s3"
import { localFilesystem, workspace as localWorkspace } from "./index"

export interface ProjectContext {
  projectId: string
  s3Prefix: string
  userId: string
  executionLineId?: string
  executionMode?: ToolExecutionMode
  defaultOutputFolder?: string
}

export interface TurnExecutionContextData {
  lineId: string
  executionMode: ToolExecutionMode
  defaultOutputFolder?: string
}

export type RequestContextAccessor = {
  get: (key: string) => unknown
}

export type MaybeRequestContext = {
  requestContext?: RequestContextAccessor
}

export function isLocalStudioFilesystemEnabled() {
  return process.env.MASTRA_STUDIO_LOCAL_FS === "1"
}

export function createRequestContext(
  projectContext: ProjectContext
): RequestContext<ProjectContext> {
  const requestContext = new RequestContext<ProjectContext>()
  requestContext.set("projectId", projectContext.projectId)
  requestContext.set("s3Prefix", projectContext.s3Prefix)
  requestContext.set("userId", projectContext.userId)
  return requestContext
}

export function applyTurnExecutionContext(
  requestContext: RequestContext<ProjectContext>,
  turnContext: TurnExecutionContextData
) {
  requestContext.set("executionLineId", turnContext.lineId)
  requestContext.set("executionMode", turnContext.executionMode)
  requestContext.set("defaultOutputFolder", turnContext.defaultOutputFolder)
}

export function getFilesystem(context?: MaybeRequestContext) {
  const s3Prefix = context?.requestContext?.get("s3Prefix")
  if (s3Prefix) {
    return createProjectWorkspace(String(s3Prefix)).filesystem
  }

  if (isLocalStudioFilesystemEnabled()) {
    return localFilesystem
  }

  return getDefaultS3Filesystem()
}

export function getWorkspace(context?: MaybeRequestContext) {
  const s3Prefix = context?.requestContext?.get("s3Prefix")
  if (s3Prefix) {
    return createProjectWorkspace(String(s3Prefix)).workspace
  }

  if (isLocalStudioFilesystemEnabled()) {
    return localWorkspace
  }

  return getDefaultS3Workspace()
}

export function getProjectContext(
  context?: MaybeRequestContext
): ProjectContext | null {
  const projectId = context?.requestContext?.get("projectId")
  const s3Prefix = context?.requestContext?.get("s3Prefix")
  const userId = context?.requestContext?.get("userId")

  if (
    typeof projectId === "string" &&
    typeof s3Prefix === "string" &&
    typeof userId === "string"
  ) {
    return { projectId, s3Prefix, userId }
  }

  return null
}
