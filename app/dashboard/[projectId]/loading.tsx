export default function ProjectLoading() {
  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="shrink-0 py-3 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="size-9 animate-pulse rounded-lg border border-white/10 bg-black/20" />
            <div className="space-y-2">
              <div className="h-3 w-28 rounded bg-white/6" />
              <div className="h-5 w-48 rounded bg-white/8" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`project-header-loading-${index}`}
                className="h-9 w-28 animate-pulse rounded-lg border border-white/10 bg-black/20"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mb-4 h-14 animate-pulse rounded-2xl border border-white/8 bg-[#14181b]/70" />

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-h-[420px] rounded-[28px] border border-white/8 bg-[#14181b]/72 p-4">
          <div className="mb-4 h-10 w-full animate-pulse rounded-2xl bg-white/6" />
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={`workspace-loading-${index}`}
                className="h-[220px] animate-pulse rounded-[24px] border border-white/6 bg-[#181d21]/70"
              />
            ))}
          </div>
        </div>

        <div className="min-h-[420px] rounded-[28px] border border-white/8 bg-[#14181b]/72 p-4">
          <div className="h-10 w-40 animate-pulse rounded-2xl bg-white/6" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={`chat-loading-${index}`}
                className="h-16 animate-pulse rounded-2xl bg-white/[0.045]"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
