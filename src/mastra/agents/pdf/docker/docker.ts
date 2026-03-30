import { spawn } from "child_process"
import * as fs from "fs"
import * as path from "path"
import * as os from "os"
import {
  SandboxExecutor,
  ExecutionResult,
  SANDBOX_IMAGE,
  CONTAINER_WORK_DIR,
} from "./executor"

export { SANDBOX_IMAGE, CONTAINER_WORK_DIR }

export class DockerSandbox implements SandboxExecutor {
  private containerId: string | null = null
  private imageName: string
  private workDir: string

  constructor(imageName: string = SANDBOX_IMAGE) {
    this.imageName = imageName
    this.workDir = path.join(process.cwd(), "temp")

    const inputDir = path.join(this.workDir, "input")
    const outputDir = path.join(this.workDir, "output")

    console.log(`[DockerSandbox] Constructor called, workDir: ${this.workDir}`)
    console.log(`[DockerSandbox] Current working directory: ${process.cwd()}`)
    console.log(`[DockerSandbox] Image name: ${this.imageName}`)

    if (!fs.existsSync(this.workDir)) {
      console.log(`[DockerSandbox] Creating temp directory: ${this.workDir}`)
      fs.mkdirSync(this.workDir, { recursive: true })
    } else {
      console.log(`[DockerSandbox] Temp directory already exists`)
    }

    if (!fs.existsSync(inputDir)) {
      console.log(`[DockerSandbox] Creating input directory: ${inputDir}`)
      fs.mkdirSync(inputDir, { recursive: true })
    }
    if (!fs.existsSync(outputDir)) {
      console.log(`[DockerSandbox] Creating output directory: ${outputDir}`)
      fs.mkdirSync(outputDir, { recursive: true })
    }
  }

  async initialize(): Promise<void> {
    await this.runCommand("docker", ["pull", this.imageName])
  }

  private async runCommand(
    command: string,
    args: string[]
  ): Promise<{ stdout: string; stderr: string }> {
    console.log(`[DockerSandbox] Running command: ${command} ${args.join(" ")}`)
    return new Promise((resolve, reject) => {
      const proc = spawn(command, args, { shell: false })
      let stdout = ""
      let stderr = ""

      proc.stdout.on("data", (data) => {
        stdout += data.toString()
      })

      proc.stderr.on("data", (data) => {
        stderr += data.toString()
      })

      proc.on("close", (code) => {
        console.log(`[DockerSandbox] Command completed with code: ${code}`)
        console.log(`[DockerSandbox] stdout: ${stdout}`)
        console.log(`[DockerSandbox] stderr: ${stderr}`)
        if (code === 0) {
          resolve({ stdout, stderr })
        } else {
          reject(new Error(stderr || stdout))
        }
      })

      proc.on("error", (err) => {
        reject(err)
      })
    })
  }

  private async ensureContainer(): Promise<string> {
    if (this.containerId) {
      console.log(
        `[DockerSandbox] Reusing existing container: ${this.containerId}`
      )
      return this.containerId
    }

    console.log(`[DockerSandbox] Creating new container...`)
    console.log(`[DockerSandbox] Image: ${this.imageName}`)

    const inputDir = path.join(this.workDir, "input")
    const outputDir = path.join(this.workDir, "output")
    console.log(
      `[DockerSandbox] Volumes: ${inputDir}:/work/input, ${outputDir}:/work/output`
    )

    try {
      const dockerArgs = [
        "run",
        "-d",
        "--rm",
        "-v",
        `${inputDir}:/work/input`,
        "-v",
        `${outputDir}:/work/output`,
        this.imageName,
        "sleep",
        "infinity",
      ]
      console.log(
        `[DockerSandbox] Docker command: docker ${dockerArgs.join(" ")}`
      )

      const result = await this.runCommand("docker", dockerArgs)
      console.log(
        `[DockerSandbox] Container created successfully: ${result.stdout.trim()}`
      )
      this.containerId = result.stdout.trim()
      return this.containerId
    } catch (error: any) {
      console.error(
        "[DockerSandbox] Failed to create container:",
        error.message
      )
      console.error("[DockerSandbox] Error details:", error)
      throw error
    }
  }

  async execute(
    script: string,
    inputFiles: string[],
    outputFiles: string[]
  ): Promise<ExecutionResult> {
    let containerId: string | null = null

    try {
      containerId = await this.ensureContainer()

      const inputDir = path.join(this.workDir, "input")
      const outputDir = path.join(this.workDir, "output")

      for (const file of inputFiles) {
        if (fs.existsSync(file)) {
          const fileName = path.basename(file)
          const destPath = path.join(inputDir, fileName)
          fs.copyFileSync(file, destPath)
          console.log(`[DockerSandbox] Copied ${file} to ${destPath}`)
        }
      }

      // Write script to a file in the input directory (shared via volume)
      const scriptFileName = `script_${Date.now()}.js`
      const scriptPath = path.join(inputDir, scriptFileName)
      fs.writeFileSync(scriptPath, script)
      console.log(`[DockerSandbox] Wrote script to ${scriptPath}`)

      // Execute the script using docker exec directly
      // Use -w to set working directory and -e NODE_PATH to find modules
      const execResult = await this.runCommand("docker", [
        "exec",
        "-e",
        "NODE_PATH=/app/node_modules",
        "-w",
        "/app",
        containerId,
        "node",
        `/work/input/${scriptFileName}`,
      ])

      // Clean up script file
      try {
        fs.unlinkSync(scriptPath)
        console.log(`[DockerSandbox] Cleaned up script file`)
      } catch (e) {
        console.log(`[DockerSandbox] Could not clean up script file: ${e}`)
      }

      const outputFileNames: string[] = []
      for (const file of outputFiles) {
        const fileName = path.basename(file)
        const srcPath = path.join(outputDir, fileName)

        if (fs.existsSync(srcPath)) {
          const destPath = path.join(this.workDir, fileName)
          fs.copyFileSync(srcPath, destPath)
          outputFileNames.push(destPath)
          console.log(`[DockerSandbox] Copied ${srcPath} to ${destPath}`)
        } else {
          console.error(`[DockerSandbox] Output file not found: ${srcPath}`)
        }
      }

      return {
        success: true,
        output: execResult.stdout,
        files: outputFileNames,
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || "Execution failed",
      }
    } finally {
      if (containerId) {
        try {
          await this.runCommand("docker", ["stop", containerId])
        } catch {}
        this.containerId = null
      }
    }
  }

  getContainerId(): string | null {
    return this.containerId
  }

  async cleanup(): Promise<void> {
    if (this.containerId) {
      try {
        await this.runCommand("docker", ["stop", this.containerId])
      } catch {}
      this.containerId = null
    }
  }
}
