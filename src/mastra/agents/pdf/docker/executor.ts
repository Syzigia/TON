export interface ExecutionResult {
  success: boolean
  output?: string
  error?: string
  files?: string[]
}

export interface SandboxExecutor {
  execute(
    script: string,
    inputFiles: string[],
    outputFiles: string[]
  ): Promise<ExecutionResult>
  getContainerId(): string | null
}

export const SANDBOX_IMAGE = "pdf-sandbox:latest"
export const CONTAINER_WORK_DIR = "/work"
