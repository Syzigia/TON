/**
 * upload-brand-manual-references.mjs
 *
 * Uploads brand manual reference PDFs from public/ into the S3 bucket
 * under the shared folder: brand-manual-references/
 *
 * Usage: node scripts/upload-brand-manual-references.mjs
 *
 * The script checks if each file already exists before uploading (idempotent).
 */

import { readFile } from "node:fs/promises"
import { createReadStream, existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, "..")

// ── Load .env manually (no dotenv dependency needed) ──────────────────────
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return
  const content = readFileSync(filePath, "utf8")
  for (const line of content.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eqIdx = trimmed.indexOf("=")
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "")
    if (!process.env[key]) process.env[key] = value
  }
}

import { readFileSync } from "node:fs"
loadEnvFile(path.join(projectRoot, ".env"))
loadEnvFile(path.join(projectRoot, ".env.mastra.local"))

// ── S3 config ──────────────────────────────────────────────────────────────
const bucket = process.env.S3_BUCKET
const region = process.env.S3_REGION || "auto"
const endpoint = process.env.S3_ENDPOINT
const accessKeyId = process.env.S3_ACCESS_KEY_ID
const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY

if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
  console.error("❌ Missing S3 environment variables (S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY)")
  process.exit(1)
}

const s3 = new S3Client({
  region,
  endpoint,
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
})

// ── PDFs to upload ─────────────────────────────────────────────────────────
// The S3 key prefix for all brand manual reference PDFs (shared across all users)
const S3_REFERENCES_PREFIX = "brand-manual-references"

const pdfsToUpload = [
  {
    localPath: path.join(projectRoot, "public", "Manual_spotify.pdf"),
    s3Key: `${S3_REFERENCES_PREFIX}/Manual_spotify.pdf`,
    description: "Spotify Brand Manual — high-energy dark canvas reference",
  },
]

// ── Check if already exists ────────────────────────────────────────────────
async function existsInS3(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    return true
  } catch (err) {
    if (err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404) {
      return false
    }
    throw err
  }
}

// ── Upload ─────────────────────────────────────────────────────────────────
async function uploadFile({ localPath, s3Key, description }) {
  if (!existsSync(localPath)) {
    console.warn(`⚠️  Local file not found, skipping: ${localPath}`)
    return
  }

  const alreadyUploaded = await existsInS3(s3Key)
  if (alreadyUploaded) {
    console.log(`✅ Already in bucket: s3://${bucket}/${s3Key}`)
    console.log(`   ${description}`)
    return
  }

  console.log(`⬆️  Uploading: ${path.basename(localPath)} → s3://${bucket}/${s3Key}`)
  const fileBuffer = await readFile(localPath)

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: s3Key,
      Body: fileBuffer,
      ContentType: "application/pdf",
      Metadata: {
        source: "brand-manual-reference-library",
        uploadedAt: new Date().toISOString().replace(/[^0-9TZ:-]/g, ""),
      },
    })
  )

  const sizeMb = (fileBuffer.byteLength / 1024 / 1024).toFixed(1)
  console.log(`✅ Uploaded ${sizeMb}MB → s3://${bucket}/${s3Key}`)
  console.log(`   ${description}`)
}

// ── Main ───────────────────────────────────────────────────────────────────
console.log(`\n📚 Brand Manual Reference Library — S3 Upload`)
console.log(`   Bucket   : ${bucket}`)
console.log(`   Endpoint : ${endpoint}`)
console.log(`   Prefix   : ${S3_REFERENCES_PREFIX}/\n`)

for (const pdf of pdfsToUpload) {
  await uploadFile(pdf)
}

console.log(`\n🎉 Done. Reference PDFs are now available in s3://${bucket}/${S3_REFERENCES_PREFIX}/`)
console.log(`   The brand manual workflow will read them automatically from the bucket.\n`)
