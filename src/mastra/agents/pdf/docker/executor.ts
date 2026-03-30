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
  getSandboxId(): string | null
  getContainerId?: () => string | null
}

export const CONTAINER_WORK_DIR = "/vercel/sandbox"
