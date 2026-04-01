import { Workspace } from "@mastra/core/workspace"
import { S3Filesystem, type S3FilesystemOptions } from "@mastra/s3"
import { S3Client } from "@aws-sdk/client-s3"
import type {
  FileEntry,
  ReadOptions,
  WriteOptions,
  ListOptions,
  RemoveOptions,
  CopyOptions,
  FileContent,
} from "@mastra/core/workspace"
import { trackFileWrite, trackFileDelete } from "./events"

type ResolvedS3Config = {
  bucket: string
  region: string
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
}

function requireS3Config(): ResolvedS3Config {
  const bucket = process.env.S3_BUCKET
  const region = process.env.S3_REGION || "auto"
  const endpoint = process.env.S3_ENDPOINT
  const accessKeyId = process.env.S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY

  if (!bucket) {
    throw new Error("S3_BUCKET environment variable is required")
  }
  if (!endpoint) {
    throw new Error("S3_ENDPOINT environment variable is required")
  }
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY environment variables are required"
    )
  }

  return {
    bucket,
    region,
    endpoint,
    accessKeyId,
    secretAccessKey,
  }
}

export function getS3Config() {
  return requireS3Config()
}

export function createS3Client() {
  const s3Config = requireS3Config()

  return new S3Client({
    region: s3Config.region,
    endpoint: s3Config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: s3Config.accessKeyId,
      secretAccessKey: s3Config.secretAccessKey,
    },
  })
}

/**
 * S3Filesystem wrapper that:
 * 1. Normalizes "." and "./" paths to "" so they resolve to the prefix root
 * 2. Automatically emits debounced workspace events on file mutations
 *    (write, delete, move, copy) so the frontend updates in near-real-time.
 */
class PatchedS3Filesystem extends S3Filesystem {
  private readonly s3Prefix: string | undefined

  constructor(options: S3FilesystemOptions) {
    super(options)
    this.s3Prefix = options.prefix
  }

  private normalizePath(p: string): string {
    if (p === "." || p === "./") return ""
    if (p.startsWith("./")) return p.slice(2)
    return p
  }

  override readFile(path: string, options?: ReadOptions) {
    return super.readFile(this.normalizePath(path), options)
  }

  override async writeFile(
    path: string,
    content: FileContent,
    options?: WriteOptions
  ) {
    const normalized = this.normalizePath(path)
    const result = await super.writeFile(normalized, content, options)
    if (this.s3Prefix) trackFileWrite(this.s3Prefix, normalized)
    return result
  }

  override async deleteFile(path: string, options?: RemoveOptions) {
    const normalized = this.normalizePath(path)
    const result = await super.deleteFile(normalized, options)
    if (this.s3Prefix) trackFileDelete(this.s3Prefix, normalized)
    return result
  }

  override async copyFile(src: string, dest: string, options?: CopyOptions) {
    const normalizedDest = this.normalizePath(dest)
    const result = await super.copyFile(
      this.normalizePath(src),
      normalizedDest,
      options
    )
    if (this.s3Prefix) trackFileWrite(this.s3Prefix, normalizedDest)
    return result
  }

  override async moveFile(src: string, dest: string, options?: CopyOptions) {
    const normalizedSrc = this.normalizePath(src)
    const normalizedDest = this.normalizePath(dest)
    const result = await super.moveFile(normalizedSrc, normalizedDest, options)
    if (this.s3Prefix) {
      trackFileDelete(this.s3Prefix, normalizedSrc)
      trackFileWrite(this.s3Prefix, normalizedDest)
    }
    return result
  }

  override readdir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    return super.readdir(this.normalizePath(path), options)
  }

  override exists(path: string) {
    return super.exists(this.normalizePath(path))
  }

  override stat(path: string) {
    return super.stat(this.normalizePath(path))
  }
}

export function getDefaultPrefix() {
  if (!process.env.S3_PREFIX) {
    throw new Error("S3_PREFIX environment variable is required")
  }
  return process.env.S3_PREFIX
}

let cachedDefaultS3Filesystem: PatchedS3Filesystem | null = null
let cachedDefaultS3Workspace: Workspace | null = null

export function getDefaultS3Filesystem() {
  if (cachedDefaultS3Filesystem) {
    return cachedDefaultS3Filesystem
  }

  const s3Config = requireS3Config()
  const s3Prefix = getDefaultPrefix()

  cachedDefaultS3Filesystem = new PatchedS3Filesystem({
    bucket: s3Config.bucket,
    region: s3Config.region,
    endpoint: s3Config.endpoint,
    accessKeyId: s3Config.accessKeyId,
    secretAccessKey: s3Config.secretAccessKey,
    prefix: s3Prefix || undefined,
  })

  return cachedDefaultS3Filesystem
}

export function getDefaultS3Workspace() {
  if (cachedDefaultS3Workspace) {
    return cachedDefaultS3Workspace
  }

  cachedDefaultS3Workspace = new Workspace({
    filesystem: getDefaultS3Filesystem(),
  })

  return cachedDefaultS3Workspace
}

/** Creates a project-scoped S3 filesystem and workspace for a given prefix */
export function createProjectWorkspace(prefix: string) {
  const s3Config = requireS3Config()

  const filesystem = new PatchedS3Filesystem({
    bucket: s3Config.bucket,
    region: s3Config.region,
    endpoint: s3Config.endpoint,
    accessKeyId: s3Config.accessKeyId,
    secretAccessKey: s3Config.secretAccessKey,
    prefix,
  })
  return {
    filesystem,
    workspace: new Workspace({ filesystem }),
  }
}
