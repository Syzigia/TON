import assert from "node:assert/strict"
import test from "node:test"

import { scanWorkspaceFiles } from "./workspace-scan"

test("scanWorkspaceFiles hides hidden entries and Photo Studio internals", async () => {
  const filesystem = {
    async readdir(directoryPath = "") {
      if (!directoryPath) {
        return [
          { name: ".studio", type: "directory" },
          { name: ".gitkeep", type: "file", size: 1 },
          { name: "logos", type: "directory" },
          { name: "brief.txt", type: "file", size: 40 },
        ]
      }

      if (directoryPath === "logos") {
        return [{ name: "atlas.svg", type: "file", size: 120 }]
      }

      return []
    },
    async stat(filePath: string) {
      return {
        size: filePath.endsWith(".svg") ? 120 : 40,
        mimeType: filePath.endsWith(".svg") ? "image/svg+xml" : "text/plain",
        modifiedAt: "2026-04-10T00:00:00.000Z",
      }
    },
  } as any

  const files = await scanWorkspaceFiles(filesystem)

  assert.deepEqual(
    files.map((file) => file.path).sort(),
    ["brief.txt", "logos/atlas.svg"]
  )
})
