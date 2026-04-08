import { createClient } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"

const databaseUrl = process.env.DATABASE_URL
const databaseToken = process.env.DATABASE_TOKEN

if (!databaseUrl) {
  throw new Error("DATABASE_URL environment variable is required")
}

const client = createClient({
  url: databaseUrl,
  authToken: databaseToken,
})

export const db = drizzle(client)
