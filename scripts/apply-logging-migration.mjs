import { createClient } from "@libsql/client"
import { readFileSync } from "fs"
import { join, dirname } from "path"
import { fileURLToPath } from "url"

const __dirname = dirname(fileURLToPath(import.meta.url))

const databaseUrl = process.env.DATABASE_URL
const databaseToken = process.env.DATABASE_TOKEN

if (!databaseUrl) {
  console.error("DATABASE_URL is required")
  process.exit(1)
}

const client = createClient({
  url: databaseUrl,
  authToken: databaseToken,
})

const migrationFile = join(__dirname, "..", "drizzle", "0002_happy_freak.sql")
const sql = readFileSync(migrationFile, "utf-8")

const statements = sql
  .split("--> statement-breakpoint")
  .map((s) => s.trim())
  .filter((s) => s.length > 0)

async function run() {
  console.log(`Applying ${statements.length} statements...`)

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i]
    try {
      await client.execute(stmt)
      console.log(`  [${i + 1}/${statements.length}] OK`)
    } catch (err) {
      console.error(`  [${i + 1}/${statements.length}] ERROR:`, err.message)
      console.error("  Statement:", stmt.substring(0, 100))
    }
  }

  console.log("Done!")
}

run().catch(console.error)
