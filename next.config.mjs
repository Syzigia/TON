import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@fortawesome/free-solid-svg-icons",
    ],
  },
  turbopack: {
    root: __dirname,
  },
  serverExternalPackages: [
    "@napi-rs/canvas",
    "sharp",
    "pdfjs-dist",
    "pdfkit",
    "fontkit",
    // Mastra packages use native bindings, ESM-only exports, and OpenTelemetry
    // internals that webpack can't bundle correctly in production builds.
    // Mark them all as external so Node.js resolves them at runtime instead.
    "@mastra/core",
    "@mastra/memory",
    "@mastra/libsql",
    "@mastra/ai-sdk",
    "@mastra/s3",
    "@mastra/observability",
    // LibSQL client uses native WASM/napi bindings
    "@libsql/client",
  ],
}

export default nextConfig
