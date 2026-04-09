"use client"

import { Aperture, ArrowLeft, ChevronRight, ImagePlus, Sparkles } from "lucide-react"
import Link from "next/link"

import { ProjectSurfaceNav } from "@/components/dashboard/project-surface-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type {
  PhotoStudioDocumentSummary,
  PhotoStudioPreset,
} from "@/types/photo-studio"
import type { ProjectFileWithUrls } from "@/types/workspace"

type PhotoStudioHomeProps = {
  projectId: string
  projectName: string
  assetQuery: string
  onAssetQueryChange: (value: string) => void
  imageAssets: ProjectFileWithUrls[]
  documents: PhotoStudioDocumentSummary[]
  projectPresets: PhotoStudioPreset[]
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
  projectPresets,
  onCreateBlank,
  onCreateFromSource,
  onLoadDocument,
}: PhotoStudioHomeProps) {
  return (
    <div className="min-h-screen bg-[#f3f6f9] text-[#152028]">
      <div className="mx-auto flex min-h-screen max-w-[1720px] flex-col px-5 py-5">
        <header className="flex h-16 items-center justify-between rounded-[28px] border border-[#dde5ea] bg-[#fbfcfd] px-5 shadow-sm">
          <div className="flex items-center gap-3">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl border-[#dce5ea] bg-white"
            >
              <Link href={`/dashboard/${projectId}`}>
                <ArrowLeft className="size-4" />
                Workspace
              </Link>
            </Button>
            <div>
              <div className="text-[11px] font-semibold tracking-[0.18em] text-[#7a8b94] uppercase">
                Photo Studio
              </div>
              <div className="text-sm font-medium">{projectName}</div>
            </div>
          </div>
          <ProjectSurfaceNav projectId={projectId} />
        </header>

        <main className="mt-6 grid flex-1 gap-6 xl:grid-cols-[1.25fr_0.75fr]">
          <section className="rounded-[30px] border border-[#dde5ea] bg-[#fbfcfd] p-6 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e6edf1] pb-6">
              <div className="max-w-3xl">
                <div className="text-[11px] font-semibold tracking-[0.22em] text-[#7a8b94] uppercase">
                  Light Table
                </div>
                <h1 className="mt-3 text-4xl font-semibold tracking-[-0.05em] text-[#152028]">
                  Open a workspace image and start composing in a familiar editor surface.
                </h1>
                <p className="mt-3 text-sm text-[#6d8089]">
                  Photo Studio stores editable documents in hidden project storage and sends final exports back to the visible workspace.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl border-[#cfe8e5] bg-[#e8f6f4] text-[#146e68] hover:bg-[#def1ee]"
                  onClick={onCreateBlank}
                >
                  <Aperture className="size-4" />
                  New Blank Canvas
                </Button>
                {imageAssets[0] ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl border-[#dce5ea] bg-white"
                    onClick={() => onCreateFromSource(imageAssets[0].path)}
                  >
                    <ImagePlus className="size-4" />
                    Start From Latest Image
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <section className="rounded-[24px] border border-[#e0e8ed] bg-white p-4 shadow-sm">
                <div className="mb-4 text-[11px] font-semibold tracking-[0.2em] text-[#7a8b94] uppercase">
                  Recent Documents
                </div>
                <div className="space-y-2">
                  {documents.length ? (
                    documents.slice(0, 6).map((document) => (
                      <button
                        key={document.id}
                        type="button"
                        onClick={() => onLoadDocument(document.id)}
                        className="flex w-full items-center justify-between rounded-2xl border border-[#e3eaef] bg-[#fbfcfd] px-4 py-3 text-left transition hover:border-[#d3dee5] hover:bg-white"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[#152028]">
                            {document.name}
                          </div>
                          <div className="truncate text-[11px] uppercase tracking-[0.12em] text-[#7a8b94]">
                            {document.canvas.width} x {document.canvas.height}
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-[#7a8b94]" />
                      </button>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#d8e1e7] bg-[#f9fbfc] px-4 py-10 text-sm text-[#7f9098]">
                      No saved documents yet.
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-[24px] border border-[#e0e8ed] bg-white p-4 shadow-sm">
                <div className="mb-4 text-[11px] font-semibold tracking-[0.2em] text-[#7a8b94] uppercase">
                  Workspace Images
                </div>
                <Input
                  value={assetQuery}
                  onChange={(event) => onAssetQueryChange(event.target.value)}
                  placeholder="Filter by name or path"
                  className="h-11 rounded-xl border-[#dce5ea] bg-[#fbfcfd]"
                />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {imageAssets.slice(0, 8).map((file) => (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => onCreateFromSource(file.path)}
                      className="flex items-center gap-3 rounded-2xl border border-[#e3eaef] bg-[#fbfcfd] px-3 py-3 text-left transition hover:border-[#d3dee5] hover:bg-white"
                    >
                      <div className="flex size-10 items-center justify-center rounded-xl bg-[#ebf7f5] text-[#178b84]">
                        <Aperture className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[#152028]">
                          {file.name}
                        </div>
                        <div className="truncate text-[11px] text-[#73838c]">{file.path}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </section>

          <section className="rounded-[30px] border border-[#dde5ea] bg-[#fbfcfd] p-6 shadow-sm">
            <div className="border-b border-[#e6edf1] pb-4">
              <div className="text-[11px] font-semibold tracking-[0.22em] text-[#7a8b94] uppercase">
                Project Presets
              </div>
              <p className="mt-2 text-sm text-[#6d8089]">
                Saved looks available across documents in this project.
              </p>
            </div>
            <ScrollArea className="mt-4 h-[calc(100vh-240px)]">
              <div className="space-y-2 pr-3">
                {projectPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between rounded-2xl border border-[#e3eaef] bg-white px-4 py-4 shadow-sm"
                  >
                    <div>
                      <div className="text-sm font-medium text-[#152028]">{preset.name}</div>
                      <div className="text-[11px] uppercase tracking-[0.12em] text-[#7a8b94]">
                        {preset.id.startsWith("preset-") ? "Bundled" : "Project"}
                      </div>
                    </div>
                    <div className="flex size-10 items-center justify-center rounded-xl bg-[#ebf7f5] text-[#178b84]">
                      <Sparkles className="size-4" />
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </section>
        </main>
      </div>
    </div>
  )
}
