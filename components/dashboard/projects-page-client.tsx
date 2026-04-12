"use client"

import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ArrowRight,
  FileText,
  Film,
  FolderPlus,
  Music,
  Plus,
  Trash2,
} from "lucide-react"
import { buildProjectImageUrl } from "@/lib/project-image-url"
import { ProgressiveImage } from "@/components/ui/progressive-image"
import { useOnboarding } from "@/components/onboarding/onboarding-provider"
import {
  gsap,
  hoverLiftEnter,
  hoverLiftLeave,
  prefersReducedMotion,
} from "@/hooks/use-gsap-dashboard"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { ProjectFileKind } from "@/types/workspace"

type Project = {
  id: string
  name: string
  createdAt: string
}

/** Preview data resolved for a project tile */
type ProjectPreview = {
  url: string
  kind: ProjectFileKind
  name: string
}

type ProjectPreviewResponse = {
  previews?: Array<{
    projectId: string
    preview: {
      path: string
      name: string
      kind: ProjectFileKind
      modifiedAt: string | null
    } | null
  }>
}

type ProjectsPageClientProps = {
  initialProjects?: Project[]
  initialPreviews?: ProjectPreviewResponse["previews"]
}

function buildPreviewMap(
  previewRows: ProjectPreviewResponse["previews"] | undefined
): Map<string, ProjectPreview | null> {
  const next = new Map<string, ProjectPreview | null>()

  for (const row of previewRows ?? []) {
    if (!row.preview) {
      next.set(row.projectId, null)
      continue
    }

    if (row.preview.kind === "image") {
      next.set(row.projectId, {
        url: buildProjectImageUrl(row.projectId, row.preview.path, {
          width: 560,
          quality: 66,
          version: row.preview.modifiedAt,
        }),
        kind: row.preview.kind,
        name: row.preview.name,
      })
      continue
    }

    next.set(row.projectId, {
      url: "",
      kind: row.preview.kind,
      name: row.preview.name,
    })
  }

  return next
}

function formatProjectMeta(createdAt: string) {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return "No date"

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

/** Zero-pad index for the editorial row number */
function padIndex(i: number) {
  return String(i + 1).padStart(2, "0")
}

/** Icon for non-image file kinds */
function FileKindIcon({ kind }: { kind: ProjectFileKind }) {
  const cls = "size-8 text-[#01aa99]/30"
  switch (kind) {
    case "video":
      return <Film className={cls} />
    case "audio":
      return <Music className={cls} />
    case "pdf":
      return <FileText className={cls} />
    default:
      return <FileText className={cls} />
  }
}

export default function ProjectsPageClient({
  initialProjects,
  initialPreviews,
}: ProjectsPageClientProps) {
  const router = useRouter()
  const onboarding = useOnboarding()
  const hasInitialProjects = Array.isArray(initialProjects)
  const [projects, setProjects] = useState<Project[]>(
    () => initialProjects ?? []
  )
  const [loading, setLoading] = useState(!hasInitialProjects)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null)

  // Preview thumbnails: projectId -> preview data (or null if no files)
  const [previews, setPreviews] = useState<Map<string, ProjectPreview | null>>(
    () => buildPreviewMap(initialPreviews)
  )

  const gridRef = useRef<HTMLElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const createFormRef = useRef<HTMLFormElement>(null)
  const dividerRef = useRef<HTMLDivElement>(null)
  const animatedRef = useRef(false)
  const prefetchedProjectIdsRef = useRef<Set<string>>(new Set())
  const didAttachRefreshListenersRef = useRef(false)

  function addToSet(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) {
    setter((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }

  function removeFromSet(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) {
    setter((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  // ── Fetch preview thumbnails for all projects ──
  const fetchPreviews = useCallback(async (projectList: Project[]) => {
    if (projectList.length === 0) return

    const res = await fetch("/api/projects/previews", { cache: "no-store" })
    if (!res.ok) return

    const data = (await res.json()) as ProjectPreviewResponse
    const previewRows = Array.isArray(data.previews) ? data.previews : []
    const newPreviews = buildPreviewMap(previewRows)

    for (const project of projectList) {
      if (!newPreviews.has(project.id)) {
        newPreviews.set(project.id, null)
      }
    }

    startTransition(() => {
      setPreviews(newPreviews)
    })
  }, [])

  const refreshProjects = useCallback(
    async (options?: { withLoading?: boolean }) => {
      if (options?.withLoading) {
        setLoading(true)
      }

      try {
        const res = await fetch("/api/projects", { cache: "no-store" })
        if (!res.ok) return

        const fetchedProjects = (await res.json()) as Project[]
        startTransition(() => {
          setProjects(fetchedProjects)
        })
        await fetchPreviews(fetchedProjects)
      } finally {
        if (options?.withLoading) {
          setLoading(false)
        }
      }
    },
    [fetchPreviews]
  )

  const primeProjectRoute = useCallback(
    (projectId: string) => {
      if (prefetchedProjectIdsRef.current.has(projectId)) return

      prefetchedProjectIdsRef.current.add(projectId)
      router.prefetch(`/dashboard/${projectId}`)
    },
    [router]
  )

  // ── GSAP page entrance timeline ──
  useEffect(() => {
    if (loading || animatedRef.current) return
    animatedRef.current = true

    if (prefersReducedMotion()) {
      return
    }

    const tl = gsap.timeline()

    // Hero entrance
    const hero = heroRef.current
    if (hero) {
      const label = hero.querySelector<HTMLElement>("[data-hero-label]")
      const heading = hero.querySelector<HTMLElement>("[data-hero-heading]")
      const sub = hero.querySelector<HTMLElement>("[data-hero-sub]")
      const badge = hero.querySelector<HTMLElement>("[data-hero-badge]")

      if (label) {
        tl.from(label, {
          y: -10,
          opacity: 0,
          duration: 0.35,
          ease: "power2.out",
        })
      }
      if (heading) {
        tl.from(
          heading,
          { y: -16, opacity: 0, duration: 0.5, ease: "power3.out" },
          "-=0.2"
        )
      }
      if (sub) {
        tl.from(
          sub,
          { y: 8, opacity: 0, duration: 0.4, ease: "power2.out" },
          "-=0.3"
        )
      }
      if (badge) {
        tl.from(
          badge,
          { scale: 0.85, opacity: 0, duration: 0.35, ease: "back.out(2)" },
          "-=0.2"
        )
      }
    }

    // Create form entrance
    const form = createFormRef.current
    if (form) {
      tl.from(
        form,
        { y: 12, opacity: 0, duration: 0.35, ease: "power2.out" },
        "-=0.15"
      )
    }

    // Divider line wipe-in
    const divider = dividerRef.current
    if (divider) {
      tl.from(
        divider,
        { scaleX: 0, duration: 0.5, ease: "power2.inOut" },
        "-=0.2"
      )
    }

    // Project tiles stagger entrance
    const grid = gridRef.current
    if (grid && projects.length > 0) {
      const tiles = Array.from(
        grid.querySelectorAll<HTMLElement>("[data-project-card]")
      )
      if (tiles.length > 0) {
        tl.from(
          tiles,
          {
            x: 40,
            opacity: 0,
            stagger: 0.07,
            duration: 0.5,
            ease: "power3.out",
          },
          "-=0.25"
        )
      }
    }
  }, [loading, projects.length])

  // ── GSAP animate newly created card ──
  const animateNewCard = useCallback((projectId: string) => {
    const grid = gridRef.current
    if (!grid) return
    requestAnimationFrame(() => {
      const card = grid.querySelector<HTMLElement>(
        `[data-project-id="${CSS.escape(projectId)}"]`
      )
      if (!card) return
      gsap.from(card, {
        x: 60,
        opacity: 0,
        scale: 0.96,
        ease: "back.out(1.4)",
        duration: 0.5,
      })
    })
  }, [])

  // ── Fetch projects ──
  useEffect(() => {
    if (
      projects.length > 0 &&
      onboarding.active &&
      onboarding.stepName === "create-project"
    ) {
      onboarding.complete()
    }
  }, [projects.length, onboarding])

  useEffect(() => {
    let cancelled = false
    if (hasInitialProjects) {
      return () => {
        cancelled = true
      }
    }

    void refreshProjects({ withLoading: !hasInitialProjects }).catch(() => {
      if (!cancelled && !hasInitialProjects) {
        setLoading(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [hasInitialProjects, refreshProjects])

  useEffect(() => {
    const handleRefresh = () => {
      if (!didAttachRefreshListenersRef.current) {
        return
      }

      void refreshProjects()
    }

    const readyTimer = window.setTimeout(() => {
      didAttachRefreshListenersRef.current = true
    }, 0)

    window.addEventListener("focus", handleRefresh)
    window.addEventListener("pageshow", handleRefresh)

    return () => {
      window.clearTimeout(readyTimer)
      window.removeEventListener("focus", handleRefresh)
      window.removeEventListener("pageshow", handleRefresh)
    }
  }, [refreshProjects])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    setCreating(true)

    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    })

    if (res.ok) {
      const project = (await res.json()) as Project
      setNewName("")
      startTransition(() => {
        setProjects((prev) => [project, ...prev])
        setPreviews((prev) => {
          const next = new Map(prev)
          next.set(project.id, null)
          return next
        })
      })
      animateNewCard(project.id)
      primeProjectRoute(project.id)

      // Onboarding: advance to upload step and navigate into the project
      if (onboarding.active && onboarding.stepName === "create-project") {
        onboarding.nextStep()
        router.push(`/dashboard/${project.id}`)
      }
    }

    setCreating(false)
  }

  async function deleteProject(projectId: string) {
    if (deletingIds.has(projectId)) return

    addToSet(setDeletingIds, projectId)

    // ── GSAP delete animation ──
    const grid = gridRef.current
    const card = grid?.querySelector<HTMLElement>(
      `[data-project-id="${CSS.escape(projectId)}"]`
    )
    if (card) {
      await new Promise<void>((resolve) => {
        gsap.to(card, {
          x: -40,
          scale: 0.92,
          opacity: 0,
          duration: 0.35,
          ease: "power3.in",
          onComplete: resolve,
        })
      })
    }

    const snapshot = projects
    const removedIndex = snapshot.findIndex(
      (project) => project.id === projectId
    )
    const removedProject =
      removedIndex >= 0 ? (snapshot[removedIndex] as Project) : null

    startTransition(() => {
      setProjects((prev) => prev.filter((project) => project.id !== projectId))
      setPreviews((prev) => {
        const next = new Map(prev)
        next.delete(projectId)
        return next
      })
    })

    let shouldRestore = false
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
      })
      shouldRestore = !res.ok
    } catch {
      shouldRestore = true
    }

    if (shouldRestore && removedProject) {
      startTransition(() => {
        setProjects((prev) => {
          const next = [...prev]
          const insertAt = Math.min(Math.max(removedIndex, 0), next.length)
          next.splice(insertAt, 0, removedProject)
          return next
        })
      })
    }

    removeFromSet(setDeletingIds, projectId)
  }

  function requestDeleteProject(e: React.MouseEvent, project: Project) {
    e.stopPropagation()
    e.preventDefault()
    if (deletingIds.has(project.id)) return
    setProjectToDelete(project)
  }

  async function handleConfirmDelete() {
    if (!projectToDelete) return

    const target = projectToDelete
    setProjectToDelete(null)
    await deleteProject(target.id)
  }

  // ─────────────────────────────────────────────────────────────────
  // JSX
  // ─────────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-8 px-1 py-2">
      {/* ── Hero Section ── */}
      <section ref={heroRef} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p
              data-hero-label
              className="text-[10px] font-semibold tracking-[0.3em] text-[#01aa99] uppercase"
            >
              DASHBOARD
            </p>
            <h1
              data-hero-heading
              className="text-[2rem] leading-tight font-light tracking-tight text-[#edf4f6] sm:text-[2.5rem]"
            >
              Your Projects
            </h1>
            <p
              data-hero-sub
              className="max-w-lg text-[13px] leading-relaxed text-[#6f7c82]"
            >
              Create, manage and open workspaces from this view.
            </p>
          </div>

          <span
            data-hero-badge
            className="inline-flex items-center gap-2 rounded-lg border border-white/8 bg-[#181d21]/80 px-3.5 py-2 text-xs text-[#8e9ca2]"
          >
            <span className="font-mono text-sm font-medium text-[#01aa99]">
              {projects.length}
            </span>
            {projects.length === 1 ? "project" : "projects"}
          </span>
        </div>

        {/* ── Create Form ── */}
        <form
          ref={createFormRef}
          onSubmit={handleCreate}
          data-onboarding="create-project"
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1 sm:max-w-md">
            <Input
              placeholder="New project name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-12 rounded-xl border-white/8 bg-[#14181b]/90 pr-4 pl-4 text-sm text-[#d8e5ea] placeholder:text-[#4c5660] focus-visible:border-[#01aa99]/50 focus-visible:ring-[#01aa99]/20"
            />
          </div>
          <Button
            type="submit"
            disabled={creating || !newName.trim()}
            className="btn-teal-glow h-12 rounded-xl border border-[#01aa99]/50 bg-gradient-to-b from-[#14c9b7] to-[#018f80] px-6 text-[11px] font-semibold tracking-[0.22em] text-[#042321] shadow-[0_0_20px_rgba(1,170,153,0.2)] transition-all hover:from-[#20d3c2] hover:to-[#019988] disabled:opacity-40"
          >
            <Plus className="mr-1.5 size-4" />
            CREATE
          </Button>
        </form>
      </section>

      {/* ── Divider ── */}
      <div
        ref={dividerRef}
        className="h-px origin-left bg-gradient-to-r from-[#01aa99]/40 via-[#01aa99]/15 to-transparent"
      />

      {/* ── Content ── */}
      {loading ? (
        /* ── Loading Skeletons ── */
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={`skel-${idx}`}
              className="fluid-skeleton flex h-[88px] items-center rounded-2xl border border-white/6 bg-[#181d21]/60"
            >
              <div className="ml-5 h-10 w-10 rounded-lg bg-white/5" />
              <div className="ml-4 space-y-2">
                <div className="h-4 w-48 rounded bg-white/6" />
                <div className="h-3 w-28 rounded bg-white/4" />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        /* ── Empty State ── */
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#14181b]/50 px-8 py-20">
          <div className="mb-4 grid size-14 place-items-center rounded-2xl border border-white/8 bg-[#1a2024]">
            <FolderPlus className="size-6 text-[#01aa99]/60" />
          </div>
          <p className="text-sm font-medium text-[#8e9ca2]">No projects yet</p>
          <p className="mt-1 text-xs text-[#5a666d]">
            Create your first workspace using the form above.
          </p>
        </div>
      ) : (
        /* ── Project Tiles ── */
        <section ref={gridRef} className="grid gap-3 lg:grid-cols-2">
          {projects.map((project, idx) => {
            const isDeleting = deletingIds.has(project.id)
            const preview = previews.get(project.id)
            const hasImagePreview =
              preview != null && preview.kind === "image" && preview.url !== ""
            const hasNonImageFile = preview != null && preview.kind !== "image"

            return (
              <article
                key={project.id}
                data-project-card="true"
                data-project-id={project.id}
                className="group relative flex h-[88px] cursor-pointer items-stretch overflow-hidden rounded-2xl border border-white/[0.07] bg-[#181d21] shadow-[0_2px_20px_rgba(0,0,0,0.25)]"
                onMouseEnter={(e) =>
                  hoverLiftEnter(e.currentTarget, {
                    y: -3,
                    scale: 1.008,
                    shadow: "0 8px 32px rgba(0,0,0,0.4)",
                  })
                }
                onMouseLeave={(e) =>
                  hoverLiftLeave(e.currentTarget, {
                    shadow: "0 2px 20px rgba(0,0,0,0.25)",
                  })
                }
              >
                <Link
                  href={`/dashboard/${project.id}`}
                  prefetch={false}
                  aria-label={`Open ${project.name}`}
                  className="absolute inset-0 z-[2]"
                  onMouseEnter={() => primeProjectRoute(project.id)}
                  onFocus={() => primeProjectRoute(project.id)}
                />

                {/* Teal accent bar */}
                <div className="relative z-[1] w-[3px] shrink-0 bg-[#01aa99]/40 transition-colors duration-300 group-hover:bg-[#01aa99]" />

                {/* Row number */}
                <div className="relative z-[1] flex w-14 shrink-0 items-center justify-center">
                  <span className="font-mono text-[13px] font-medium text-[#3a444a] transition-colors duration-200 group-hover:text-[#01aa99]/60">
                    {padIndex(idx)}
                  </span>
                </div>

                {/* Content */}
                <div className="relative z-[1] flex min-w-0 flex-1 items-center py-5 pr-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] leading-snug font-medium text-[#d8e5ea] transition-colors duration-200 group-hover:text-[#edf4f6]">
                      {project.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tracking-wide text-[#535e64]">
                      {formatProjectMeta(project.createdAt)}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="relative z-10 ml-4 flex shrink-0 items-center gap-2">
                    {/* Delete button — hover-reveal */}
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={(e) => requestDeleteProject(e, project)}
                      className="grid size-8 place-items-center rounded-lg border border-transparent text-[#535e64] opacity-0 transition-all duration-200 group-hover:opacity-100 hover:border-white/10 hover:bg-[#3b1f22]/60 hover:text-[#f0a2aa] disabled:cursor-not-allowed disabled:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>

                    {/* Arrow — hover-reveal */}
                    <div className="grid size-8 translate-x-[-4px] place-items-center rounded-lg text-[#3a444a] opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-[#01aa99]/70 group-hover:opacity-100">
                      <ArrowRight className="size-4" />
                    </div>
                  </div>
                </div>

                {/* ── Preview thumbnail (right half) ── */}
                {hasImagePreview && (
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-[45%]">
                    {/* Gradient overlay: dark on left, transparent on right */}
                    <div className="absolute inset-0 z-[1] bg-gradient-to-r from-[#181d21] via-[#181d21]/85 to-[#181d21]/20" />
                    <ProgressiveImage
                      src={preview.url}
                      placeholderSrc={`${preview.url}&w=32&q=40`}
                      alt=""
                      loading={idx < 4 ? "eager" : "lazy"}
                      fetchPriority={idx < 2 ? "high" : "auto"}
                      decoding="async"
                      imageClassName="object-cover opacity-60 transition-[opacity,transform] duration-300 group-hover:opacity-80"
                    />
                  </div>
                )}

                {hasNonImageFile && !hasImagePreview && (
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex w-[45%] items-center justify-end pr-16">
                    {/* Subtle gradient for non-image previews too */}
                    <div className="absolute inset-0 z-[1] bg-gradient-to-r from-[#181d21] via-[#181d21]/95 to-[#181d21]/70" />
                    <div className="relative z-[2] flex flex-col items-center gap-1">
                      <FileKindIcon kind={preview.kind} />
                      <span className="max-w-[100px] truncate font-mono text-[9px] tracking-wider text-[#3a444a]">
                        {preview.name}
                      </span>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </section>
      )}

      {/* ── Delete Confirmation Dialog ── */}
      <AlertDialog
        open={Boolean(projectToDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setProjectToDelete(null)
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl border-white/10 bg-[#1a1f23] shadow-[0_24px_64px_rgba(0,0,0,0.5)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#edf4f6]">
              Delete project
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[#6f7c82]">
              {projectToDelete
                ? `This will permanently delete "${projectToDelete.name}" and all its contents.`
                : "This action will permanently delete the project."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={Boolean(
                projectToDelete && deletingIds.has(projectToDelete.id)
              )}
              className="rounded-lg border-white/10 bg-[#14181b] text-[#c8d4d9] hover:bg-[#1e2529]"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={Boolean(
                projectToDelete && deletingIds.has(projectToDelete.id)
              )}
              className="rounded-lg border border-[#bf4653]/60 bg-[#ab3948] text-[#ffe8eb] hover:bg-[#c14756]"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
