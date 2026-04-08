import { createHash } from "crypto"
import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import { getFilesystem } from "./request-context"

const TEMP_DIR_PREFIX = "mastra-s3-"

export interface DownloadedFile {
  localPath: string
  s3Path: string
  size: number
}

export function createTempWorkspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), TEMP_DIR_PREFIX))
}

export function getTempPathForS3File(s3Path: string, tempDir: string): string {
  const hash = createHash("sha256").update(s3Path).digest("hex").slice(0, 16)
  const ext = path.extname(s3Path)
  const baseName = path.basename(s3Path, ext)
  return path.join(tempDir, `${baseName}_${hash}${ext}`)
}

export async function downloadFromS3(
  filesystem: ReturnType<typeof getFilesystem>,
  s3Path: string,
  localPath: string
): Promise<DownloadedFile> {
  const dir = path.dirname(localPath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }

  const content = await filesystem.readFile(s3Path)
  fs.writeFileSync(localPath, content)

  const stats = fs.statSync(localPath)
  return {
    localPath,
    s3Path,
    size: stats.size,
  }
}

export async function uploadToS3(
  filesystem: ReturnType<typeof getFilesystem>,
  localPath: string,
  s3Path: string
): Promise<void> {
  if (!fs.existsSync(localPath)) {
    throw new Error(`Local file not found: ${localPath}`)
  }

  const content = fs.readFileSync(localPath)
  await filesystem.writeFile(s3Path, content)
}

export async function ensureLocalFile(
  filesystem: ReturnType<typeof getFilesystem>,
  s3Path: string,
  tempDir: string
): Promise<DownloadedFile> {
  const localPath = getTempPathForS3File(s3Path, tempDir)

  if (fs.existsSync(localPath)) {
    const stats = fs.statSync(localPath)
    return {
      localPath,
      s3Path,
      size: stats.size,
    }
  }

  return downloadFromS3(filesystem, s3Path, localPath)
}

export function cleanupTempWorkspace(tempDir: string): void {
  try {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  } catch {
    // Ignore cleanup errors
  }
}
