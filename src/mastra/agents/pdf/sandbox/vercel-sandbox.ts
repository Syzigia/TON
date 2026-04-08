import { Sandbox } from "@vercel/sandbox"
import * as fs from "fs"
import * as path from "path"
import {
  SandboxExecutor,
  ExecutionResult,
  CONTAINER_WORK_DIR,
} from "../docker/executor"
import { logger } from "../../../lib/logger"

export { CONTAINER_WORK_DIR }

let sandboxInstance: Sandbox | null = null

type SandboxCommandError = {
  message?: string
  stack?: string
  stdout?: () => Promise<string>
  stderr?: () => Promise<string>
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function getErrorStack(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined
}

function asSandboxCommandError(error: unknown): SandboxCommandError {
  if (typeof error === "object" && error !== null) {
    return error as SandboxCommandError
  }
  return {}
}

export function getSandbox(): Sandbox | null {
  return sandboxInstance
}

export class VercelSandbox implements SandboxExecutor {
  private sandbox: Sandbox | null = null
  private dependenciesInstalled = false

  constructor() {
    console.log("[VercelSandbox] Constructor called")
  }

  async initialize(): Promise<void> {
    console.log("[VercelSandbox] Creating new sandbox...")
    this.sandbox = await Sandbox.create({
      runtime: "node22",
      timeout: 300000,
    })
    sandboxInstance = this.sandbox
    console.log("[VercelSandbox] Sandbox created:", this.sandbox.sandboxId)
  }

  private async installDependencies(): Promise<void> {
    if (this.dependenciesInstalled) {
      console.log("[VercelSandbox] Dependencies already installed")
      return
    }

    console.log("[VercelSandbox] Installing system dependencies...")

    try {
      const sysResult = await this.sandbox!.runCommand({
        cmd: "sudo",
        args: ["dnf", "install", "-y", "poppler-utils"],
        stdout: process.stdout,
        stderr: process.stderr,
      })
      console.log(
        "[VercelSandbox] poppler-utils install exit code:",
        sysResult.exitCode
      )
    } catch (e) {
      console.log(
        "[VercelSandbox] Warning: Could not install poppler-utils:",
        getErrorMessage(e)
      )
    }

    console.log("[VercelSandbox] Installing npm dependencies...")

    try {
      // Step 1: Write package.json with dependencies
      const packageJson = {
        name: "pdf-sandbox",
        dependencies: {
          "pdf-lib": "^1.17.1",
          "pdf-parse": "^1.1.1",
          pdfkit: "^0.15.0",
        },
      }

      await this.sandbox!.writeFiles([
        {
          path: "package.json",
          content: Buffer.from(JSON.stringify(packageJson, null, 2)),
        },
      ])
      console.log("[VercelSandbox] Wrote package.json")

      // Step 2: Install npm packages with streaming output (matches Vercel's approach)
      const installResult = await this.sandbox!.runCommand({
        cmd: "npm",
        args: ["install", "--loglevel", "verbose"],
        cwd: "/vercel/sandbox",
        stdout: process.stdout,
        stderr: process.stderr,
      })

      console.log(
        "[VercelSandbox] npm install exit code:",
        installResult.exitCode
      )

      // Step 3: Verify installation by listing node_modules
      const listResult = await this.sandbox!.runCommand("ls", [
        "-la",
        "/vercel/sandbox/node_modules",
      ])
      const nodeModulesContent = await listResult.stdout()
      console.log("[VercelSandbox] node_modules contents:", nodeModulesContent)

      // Also check if our specific packages are there
      const checkPdfLib = await this.sandbox!.runCommand("ls", [
        "-la",
        "/vercel/sandbox/node_modules/pdf-lib",
      ]).catch(() => null)
      const checkPdfParse = await this.sandbox!.runCommand("ls", [
        "-la",
        "/vercel/sandbox/node_modules/pdf-parse",
      ]).catch(() => null)
      const checkPdfKit = await this.sandbox!.runCommand("ls", [
        "-la",
        "/vercel/sandbox/node_modules/pdfkit",
      ]).catch(() => null)

      console.log(
        "[VercelSandbox] pdf-lib installed:",
        checkPdfLib ? "yes" : "no"
      )
      console.log(
        "[VercelSandbox] pdf-parse installed:",
        checkPdfParse ? "yes" : "no"
      )
      console.log(
        "[VercelSandbox] pdfkit installed:",
        checkPdfKit ? "yes" : "no"
      )

      console.log("[VercelSandbox] npm packages installed successfully")
    } catch (e) {
      const sandboxError = asSandboxCommandError(e)
      console.log(
        "[VercelSandbox] Warning: Could not install npm packages:",
        getErrorMessage(e)
      )
      const errorOutput = sandboxError.stdout ? await sandboxError.stdout() : ""
      const errorStderr = sandboxError.stderr ? await sandboxError.stderr() : ""
      console.log("[VercelSandbox] npm error stdout:", errorOutput)
      console.log("[VercelSandbox] npm error stderr:", errorStderr)
    }

    this.dependenciesInstalled = true
  }

  async execute(
    script: string,
    inputFiles: string[],
    outputFiles: string[]
  ): Promise<ExecutionResult> {
    if (!this.sandbox) {
      await this.initialize()
    }

    await this.installDependencies()

    try {
      console.log("[VercelSandbox] Preparing input files...")

      const filesToWrite: { path: string; content: Buffer }[] = []

      for (const file of inputFiles) {
        if (fs.existsSync(file)) {
          const fileName = path.basename(file)
          const content = fs.readFileSync(file)
          filesToWrite.push({
            path: `input/${fileName}`,
            content,
          })
          console.log(`[VercelSandbox] Will upload: ${fileName}`)
        }
      }

      const scriptFileName = `script_${Date.now()}.js`
      filesToWrite.push({
        path: `input/${scriptFileName}`,
        content: Buffer.from(script),
      })
      console.log(`[VercelSandbox] Will upload script: ${scriptFileName}`)

      await this.sandbox!.mkDir("input")
      await this.sandbox!.mkDir("output")
      await this.sandbox!.writeFiles(filesToWrite)

      console.log("[VercelSandbox] Running script...")
      const result = await this.sandbox!.runCommand({
        cmd: "node",
        args: [`input/${scriptFileName}`],
        cwd: "/vercel/sandbox",
      })

      const exitCode = result.exitCode
      const stdout = await result.stdout()
      const stderr = await result.stderr()

      console.log("[VercelSandbox] Script finished with exit code:", exitCode)
      console.log("[VercelSandbox] stdout:", stdout)
      console.log("[VercelSandbox] stderr:", stderr)

      const outputFileNames: string[] = []

      for (const file of outputFiles) {
        const fileName = path.basename(file)
        const srcPath = `output/${fileName}`

        const exists = await this.sandbox!.readFileToBuffer({
          path: srcPath,
        })

        if (exists) {
          const localDest = path.join(path.dirname(file), fileName)
          fs.writeFileSync(localDest, exists)
          outputFileNames.push(localDest)
          console.log(`[VercelSandbox] Downloaded: ${fileName}`)
        } else {
          console.log(`[VercelSandbox] Output file not found: ${srcPath}`)
        }
      }

      return {
        success: exitCode === 0,
        output: stdout,
        error: exitCode !== 0 ? stderr : undefined,
        files: outputFileNames,
      }
    } catch (error) {
      const errorMessage = getErrorMessage(error)
      console.error("[VercelSandbox] Error:", errorMessage)

      logger.error(
        "VercelSandbox.execute",
        errorMessage,
        {
          scriptLength: script.length,
          inputFiles: inputFiles.map((f) => path.basename(f)),
          outputFiles: outputFiles.map((f) => path.basename(f)),
        },
        getErrorStack(error)
      )

      const isBadStateError =
        errorMessage.includes("400") ||
        errorMessage.includes("410") ||
        errorMessage.includes("Status code 400") ||
        errorMessage.includes("Status code 410") ||
        errorMessage.includes("410 is not ok") ||
        errorMessage.includes("400 is not ok") ||
        errorMessage.includes("Gone") ||
        (errorMessage.includes("sandbox") && errorMessage.includes("not found"))

      if (isBadStateError) {
        console.log(
          "[VercelSandbox] Sandbox in invalid state (400/410), forcing cleanup and recreate..."
        )
        await this.cleanup()
        this.dependenciesInstalled = false

        console.log("[VercelSandbox] Retrying with fresh sandbox...")
        try {
          const retryResult = await this.executeWithFreshSandbox(
            script,
            inputFiles,
            outputFiles
          )
          return retryResult
        } catch (retryError) {
          const retryErrorMessage = getErrorMessage(retryError)
          console.error("[VercelSandbox] Retry also failed:", retryErrorMessage)
          logger.error(
            "VercelSandbox.execute.retry",
            retryErrorMessage,
            { originalError: errorMessage },
            getErrorStack(retryError)
          )
          return {
            success: false,
            error: retryErrorMessage || "Execution failed after retry",
          }
        }
      }

      return {
        success: false,
        error: getErrorMessage(error) || "Execution failed",
      }
    }
  }

  getSandboxId(): string | null {
    return this.sandbox?.sandboxId || null
  }

  getContainerId(): string | null {
    return this.getSandboxId()
  }

  private async executeWithFreshSandbox(
    script: string,
    inputFiles: string[],
    outputFiles: string[]
  ): Promise<ExecutionResult> {
    console.log("[VercelSandbox] Creating fresh sandbox for retry...")
    await this.initialize()
    await this.installDependencies()

    console.log("[VercelSandbox] Retrying script execution...")

    const filesToWrite: { path: string; content: Buffer }[] = []

    for (const file of inputFiles) {
      if (fs.existsSync(file)) {
        const fileName = path.basename(file)
        const content = fs.readFileSync(file)
        filesToWrite.push({
          path: `input/${fileName}`,
          content,
        })
        console.log(`[VercelSandbox] Will upload: ${fileName}`)
      }
    }

    const scriptFileName = `script_${Date.now()}.js`
    filesToWrite.push({
      path: `input/${scriptFileName}`,
      content: Buffer.from(script),
    })
    console.log(`[VercelSandbox] Will upload script: ${scriptFileName}`)

    await this.sandbox!.mkDir("input")
    await this.sandbox!.mkDir("output")
    await this.sandbox!.writeFiles(filesToWrite)

    console.log("[VercelSandbox] Running script...")
    const result = await this.sandbox!.runCommand({
      cmd: "node",
      args: [`input/${scriptFileName}`],
      cwd: "/vercel/sandbox",
    })

    const exitCode = result.exitCode
    const stdout = await result.stdout()
    const stderr = await result.stderr()

    console.log("[VercelSandbox] Script finished with exit code:", exitCode)
    console.log("[VercelSandbox] stdout:", stdout)
    console.log("[VercelSandbox] stderr:", stderr)

    const outputFileNames: string[] = []

    for (const file of outputFiles) {
      const fileName = path.basename(file)
      const srcPath = `output/${fileName}`

      const exists = await this.sandbox!.readFileToBuffer({
        path: srcPath,
      })

      if (exists) {
        const localDest = path.join(path.dirname(file), fileName)
        fs.writeFileSync(localDest, exists)
        outputFileNames.push(localDest)
        console.log(`[VercelSandbox] Downloaded: ${fileName}`)
      } else {
        console.log(`[VercelSandbox] Output file not found: ${srcPath}`)
      }
    }

    return {
      success: exitCode === 0,
      output: stdout,
      error: exitCode !== 0 ? stderr : undefined,
      files: outputFileNames,
    }
  }

  async cleanup(): Promise<void> {
    if (this.sandbox) {
      try {
        await this.sandbox.stop()
        console.log("[VercelSandbox] Sandbox stopped")
      } catch (e) {
        console.log("[VercelSandbox] Error stopping sandbox:", e)
      }
      this.sandbox = null
      sandboxInstance = null
    }
  }
}
