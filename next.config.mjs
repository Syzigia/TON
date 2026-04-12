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
  ],
}

export default nextConfig
