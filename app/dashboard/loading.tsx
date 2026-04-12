function ProjectTileSkeleton() {
  return (
    <div className="fluid-skeleton flex h-[88px] items-center rounded-2xl border border-white/6 bg-[#181d21]/60">
      <div className="ml-5 h-10 w-10 rounded-lg bg-white/5" />
      <div className="ml-4 space-y-2">
        <div className="h-4 w-48 rounded bg-white/6" />
        <div className="h-3 w-28 rounded bg-white/4" />
      </div>
      <div className="ml-auto mr-5 h-12 w-32 rounded-xl bg-white/[0.035]" />
    </div>
  )
}

export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-8 px-1 py-2">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-20 rounded-full bg-[#01aa99]/25" />
            <div className="h-11 w-72 rounded bg-white/8" />
            <div className="h-4 w-80 rounded bg-white/6" />
          </div>
          <div className="h-10 w-28 rounded-lg border border-white/8 bg-[#181d21]/80" />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="h-12 flex-1 rounded-xl border border-white/8 bg-[#14181b]/90 sm:max-w-md" />
          <div className="h-12 w-36 rounded-xl border border-[#01aa99]/35 bg-[#0e5f58]/40" />
        </div>
      </section>

      <div className="h-px origin-left bg-gradient-to-r from-[#01aa99]/40 via-[#01aa99]/15 to-transparent" />

      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <ProjectTileSkeleton key={`dashboard-loading-${index}`} />
        ))}
      </div>
    </div>
  )
}
