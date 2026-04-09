"use client"

import { Loader2, Plus, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"

type PhotoStudioAiPanelProps = {
  prompt: string
  isGenerating: boolean
  generationError: string | null
  generatedImageUrl: string | null
  onPromptChange: (prompt: string) => void
  onGenerate: () => void
  onAddGeneratedImage: () => void
}

export function PhotoStudioAiPanel({
  prompt,
  isGenerating,
  generationError,
  generatedImageUrl,
  onPromptChange,
  onGenerate,
  onAddGeneratedImage,
}: PhotoStudioAiPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--ps-border)] px-4 py-4">
        <h3 className="text-sm font-medium text-[var(--ps-text)]">AI</h3>
        <p className="mt-1 text-[11px] text-[var(--ps-text-dim)]">
          Generate an image using AI
        </p>
      </div>

      <div className="flex flex-1 flex-col px-4 py-4">
        <textarea
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="An astronaut riding a horse on mars, hd, dramatic lighting"
          disabled={isGenerating}
          rows={4}
          className="w-full resize-none rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-xs text-[var(--ps-text)] placeholder:text-[var(--ps-text-dim)] focus:border-[var(--ps-accent)]/40 focus:outline-none disabled:opacity-50"
        />

        <Button
          type="button"
          disabled={isGenerating || prompt.trim().length < 3}
          onClick={onGenerate}
          className="mt-3 w-full rounded-xl bg-[var(--ps-accent)] text-white hover:bg-[var(--ps-accent)]/90 disabled:opacity-50"
        >
          {isGenerating ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}
          {isGenerating ? "Generating..." : "Generate"}
        </Button>

        {generationError && (
          <p className="mt-3 rounded-lg border border-[var(--ps-danger)]/20 bg-[var(--ps-danger-soft)] px-3 py-2 text-[11px] text-[var(--ps-danger)]">
            {generationError}
          </p>
        )}

        {generatedImageUrl && !isGenerating && (
          <div className="mt-4">
            <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-[var(--ps-text-dim)] uppercase">
              Result
            </p>
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={generatedImageUrl}
                alt="AI generated"
                className="w-full object-cover"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-2 w-full rounded-xl border-white/10 bg-white/5 text-[var(--ps-text)] hover:bg-white/8"
              onClick={onAddGeneratedImage}
            >
              <Plus className="size-4" />
              Add to Canvas
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
