"use client"

import { ImagePlus, Search } from "lucide-react"

import { ProgressiveImage } from "@/components/ui/progressive-image"
import { Input } from "@/components/ui/input"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioWorkspacePanelProps = {
  projectId: string
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  onAddImage: (file: ProjectFileWithUrls) => void
}

function shortenPath(path: string) {
  const parts = path.split("/")
  return parts.length > 2 ? parts.slice(-2).join("/") : path
}

export function PhotoStudioWorkspacePanel({
  projectId,
  assetQuery,
  onAssetQueryChange,
  imageAssets,
  onAddImage,
}: PhotoStudioWorkspacePanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-[var(--ps-border)] px-5 py-4">
        <div className="text-xs font-semibold tracking-[0.22em] text-[var(--ps-text-dim)] uppercase">
          Project Assets
        </div>
        <p className="mt-2 text-sm text-[var(--ps-text-muted)]">
          Pull source images directly from the current project bucket.
        </p>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ps-text-dim)]" />
          <Input
            value={assetQuery}
            onChange={(event) => onAssetQueryChange(event.target.value)}
            placeholder="Search images in this project"
            className="h-11 rounded-2xl border-white/10 bg-black/20 pl-9 text-[var(--ps-text)] shadow-none placeholder:text-[var(--ps-text-dim)]"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="grid gap-3 p-4">
          {imageAssets.map((file) => (
            <button
              key={file.path}
              type="button"
              onClick={() => onAddImage(file)}
              className="overflow-hidden rounded-[24px] border border-white/8 bg-[var(--ps-panel-strong)] text-left transition hover:border-[var(--ps-border-strong)] hover:bg-[#162125]"
            >
              <div className="relative">
                <ProgressiveImage
                  src={buildProjectImageUrl(projectId, file.path, {
                    width: 720,
                    quality: 68,
                    version: file.modifiedAt,
                  })}
                  placeholderSrc={
                    file.imageBlurDataUrl ??
                    buildProjectImageUrl(projectId, file.path, {
                      width: 32,
                      quality: 42,
                      version: file.modifiedAt,
                    })
                  }
                  alt={file.name}
                  containerStyle={{ aspectRatio: "16 / 10" }}
                  imageClassName="object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_20%,rgba(0,0,0,0.44)_100%)]" />
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ps-accent-soft)] text-[var(--ps-accent)]">
                  <ImagePlus className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[var(--ps-text)]">
                    {file.name}
                  </div>
                  <div className="truncate text-xs text-[var(--ps-text-muted)]">
                    {shortenPath(file.path)}
                  </div>
                  {file.imageWidth && file.imageHeight ? (
                    <div className="mt-1 text-[10px] tracking-[0.14em] text-[var(--ps-text-dim)] uppercase">
                      {file.imageWidth} x {file.imageHeight}
                    </div>
                  ) : null}
                </div>
              </div>
            </button>
          ))}
          {!imageAssets.length ? (
            <div className="rounded-[24px] border border-dashed border-white/10 bg-black/10 px-4 py-10 text-sm text-[var(--ps-text-muted)]">
              No images match this search.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
