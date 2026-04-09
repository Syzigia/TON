"use client"

import { Aperture, ArrowLeft, ChevronRight, ImagePlus } from "lucide-react"
import Link from "next/link"

import { ProjectSurfaceNav } from "@/components/dashboard/project-surface-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatFileDate } from "@/lib/format-utils"
import type { PhotoStudioDocumentSummary } from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioHomeProps = {
  projectId: string
  projectName: string
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  documents: PhotoStudioDocumentSummary[]
  onCreateBlank: () => void
  onCreateFromSource: (sourcePath: string) => void
  onLoadDocument: (documentId: string) => void
}

export function PhotoStudioHome({
  projectId,
  projectName,
  assetQuery,
  onAssetQueryChange,
  imageAssets,
  documents,
  onCreateBlank,
  onCreateFromSource,
  onLoadDocument,
}: PhotoStudioHomeProps) {
  return (
    <div className="min-h-screen bg-[#0b0f13] text-[#e7edf2]">
      <div className="mx-auto flex min-h-screen max-w-[1720px] flex-col px-5 py-5">
        <header className="flex h-16 items-center justify-between rounded-[28px] border border-white/10 bg-[#11171c] px-5 shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          <div className="flex items-center gap-3">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl border-white/10 bg-white/5 text-[#eaf4f7] hover:bg-white/8 hover:text-white"
            >
              <Link href={`/dashboard/${projectId}`}>
                <ArrowLeft className="size-4" />
                Workspace
              </Link>
            </Button>
            <div>
              <div className="text-[11px] font-semibold tracking-[0.18em] text-[#7f919b] uppercase">
                Studio
              </div>
              <div className="text-sm font-medium text-[#f5fafc]">
                {projectName}
              </div>
            </div>
          </div>
          <ProjectSurfaceNav projectId={projectId} variant="dark" />
        </header>

        <main className="mt-6 flex flex-1 flex-col">
          <section className="rounded-[30px] border border-white/8 bg-[#12181d] p-6 shadow-[0_22px_50px_rgba(0,0,0,0.3)]">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-6">
              <div className="max-w-3xl">
                <div className="text-[11px] font-semibold tracking-[0.22em] text-[#7d919a] uppercase">
                  Light Table
                </div>
                <h1 className="mt-3 text-4xl font-semibold tracking-[-0.05em] text-[#f4f8fb]">
                  Browse project canvases, reopen any composition, or start a fresh one.
                </h1>
                <p className="mt-3 text-sm text-[#8fa2ab]">
                  Studio stores editable canvases in project storage and sends final exports back to the visible workspace.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl border-[#149487]/35 bg-[#10302e] text-[#bcf6ee] hover:bg-[#143936] hover:text-[#e6fffb]"
                  onClick={onCreateBlank}
                >
                  <Aperture className="size-4" />
                  New Blank Canvas
                </Button>
                {imageAssets[0] ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl border-white/10 bg-white/5 text-[#d9e5ea] hover:bg-white/8 hover:text-white"
                    onClick={() => onCreateFromSource(imageAssets[0].path)}
                  >
                    <ImagePlus className="size-4" />
                    Start From Latest Image
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <section className="rounded-[24px] border border-white/8 bg-[#0f1519] p-4 shadow-[0_16px_34px_rgba(0,0,0,0.24)]">
                <div className="mb-4 text-[11px] font-semibold tracking-[0.2em] text-[#80919b] uppercase">
                  Project Canvases
                </div>
                <div className="mb-3 text-xs text-[#8699a2]">
                  {documents.length} saved canvas{documents.length === 1 ? "" : "es"}
                </div>
                <ScrollArea className="h-[420px] pr-2">
                  <div className="space-y-2">
                    {documents.length ? (
                      documents.map((document) => (
                        <button
                          key={document.id}
                          type="button"
                          onClick={() => onLoadDocument(document.id)}
                          className="flex w-full items-center justify-between rounded-2xl border border-white/8 bg-[#141b20] px-4 py-3 text-left transition hover:border-[#1ab6a8]/35 hover:bg-[#182126]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[#f0f6fa]">
                              {document.name}
                            </div>
                            <div className="truncate text-[11px] uppercase tracking-[0.12em] text-[#7f929c]">
                              {document.canvas.width} x {document.canvas.height}
                            </div>
                            <div className="mt-1 truncate text-[11px] text-[#6fd2c6]">
                              {document.pageCount} page{document.pageCount === 1 ? "" : "s"}
                            </div>
                            <div className="mt-1 truncate text-[11px] text-[#8ba0a9]">
                              Updated {formatFileDate(document.updatedAt)}
                            </div>
                          </div>
                          <ChevronRight className="size-4 text-[#6fd2c6]" />
                        </button>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed border-white/10 bg-[#12191e] px-4 py-10 text-sm text-[#80939c]">
                        No saved canvases yet.
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </section>

              <section className="rounded-[24px] border border-white/8 bg-[#0f1519] p-4 shadow-[0_16px_34px_rgba(0,0,0,0.24)]">
                <div className="mb-4 text-[11px] font-semibold tracking-[0.2em] text-[#80919b] uppercase">
                  Workspace Images
                </div>
                <Input
                  value={assetQuery}
                  onChange={(event) => onAssetQueryChange(event.target.value)}
                  placeholder="Filter by name or path"
                  className="h-11 rounded-xl border-white/10 bg-[#131a1f] text-[#eef5f8] placeholder:text-[#6f828b]"
                />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {imageAssets.slice(0, 8).map((file) => (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => onCreateFromSource(file.path)}
                      className="flex items-center gap-3 rounded-2xl border border-white/8 bg-[#141b20] px-3 py-3 text-left transition hover:border-[#1ab6a8]/35 hover:bg-[#182126]"
                    >
                      <div className="flex size-10 items-center justify-center rounded-xl bg-[#10302d] text-[#6fe2d5]">
                        <Aperture className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[#f0f6fa]">
                          {file.name}
                        </div>
                        <div className="truncate text-[11px] text-[#81959e]">
                          {file.path}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
