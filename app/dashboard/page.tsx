"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Plus, Trash2 } from "lucide-react"
import {
  gsap,
  hoverLiftEnter,
  hoverLiftLeave,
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

type Project = {
  id: string
  name: string
  createdAt: string
}

function formatProjectMeta(createdAt: string) {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return "Sin fecha"

  return `Creado ${date.toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })}`
}

export default function DashboardPage() {
  const router = useRouter()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null)

  const gridRef = useRef<HTMLElement>(null)
  const headerSectionRef = useRef<HTMLElement>(null)
  const createFormRef = useRef<HTMLFormElement>(null)
  const animatedRef = useRef(false)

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

  // ── GSAP page entrance timeline ──
  useEffect(() => {
    if (loading || animatedRef.current) return
    animatedRef.current = true

    const tl = gsap.timeline()

    // Header section entrance
    const header = headerSectionRef.current
    if (header) {
      tl.from(header, { y: -20, opacity: 0, duration: 0.4, ease: "power2.out" })
    }

    // Create form entrance
    const form = createFormRef.current
    if (form) {
      tl.from(
        form,
        { y: 10, opacity: 0, duration: 0.3, ease: "power2.out" },
        "-=0.2"
      )
    }

    // Project cards stagger entrance
    const grid = gridRef.current
    if (grid && projects.length > 0) {
      const cards = Array.from(
        grid.querySelectorAll<HTMLElement>("[data-project-card]")
      )
      if (cards.length > 0) {
        tl.from(
          cards,
          {
            y: 30,
            opacity: 0,
            scale: 0.94,
            stagger: 0.06,
            duration: 0.5,
            ease: "back.out(1.6)",
          },
          "-=0.15"
        )
      }
    }
  }, [loading, projects.length])

  // ── GSAP animate newly created card ──
  const animateNewCard = useCallback((projectId: string) => {
    const grid = gridRef.current
    if (!grid) return
    // Use requestAnimationFrame to wait for React to render the new card
    requestAnimationFrame(() => {
      const card = grid.querySelector<HTMLElement>(
        `[data-project-id="${CSS.escape(projectId)}"]`
      )
      if (!card) return
      gsap.from(card, {
        scale: 0.8,
        opacity: 0,
        y: 30,
        ease: "back.out(1.7)",
        duration: 0.45,
      })
    })
  }, [])

  useEffect(() => {
    let cancelled = false

    fetch("/api/projects")
      .then(async (res) => {
        if (!res.ok) return [] as Project[]
        return (await res.json()) as Project[]
      })
      .then((fetchedProjects) => {
        if (!cancelled) {
          setProjects(fetchedProjects)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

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
      setProjects((prev) => [project, ...prev])
      animateNewCard(project.id)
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
          scale: 0.85,
          opacity: 0,
          y: -20,
          duration: 0.3,
          ease: "power2.in",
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

    setProjects((prev) => prev.filter((project) => project.id !== projectId))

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
      setProjects((prev) => {
        const next = [...prev]
        const insertAt = Math.min(Math.max(removedIndex, 0), next.length)
        next.splice(insertAt, 0, removedProject)
        return next
      })
    }

    removeFromSet(setDeletingIds, projectId)
  }

  function requestDeleteProject(e: React.MouseEvent, project: Project) {
    e.stopPropagation()
    if (deletingIds.has(project.id)) return
    setProjectToDelete(project)
  }

  async function handleConfirmDelete() {
    if (!projectToDelete) return

    const target = projectToDelete
    setProjectToDelete(null)
    await deleteProject(target.id)
  }

  return (
    <div className="space-y-6 px-1">
      <section ref={headerSectionRef}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold tracking-[0.28em] text-[#748289]">
              PROYECTOS
            </p>
            <h1 className="text-2xl font-semibold text-[#edf4f6] sm:text-3xl">
              Dashboard de proyectos
            </h1>
            <p className="max-w-xl text-sm text-[#8e9ca2] sm:text-[15px]">
              Crea nuevos espacios y gestionalos desde esta vista principal.
            </p>
          </div>

          <span className="inline-flex items-center rounded-xl border border-white/12 bg-black/20 px-3 py-2 text-xs font-medium text-[#c7d4d9]">
            {projects.length} proyectos
          </span>
        </div>

        <form
          ref={createFormRef}
          onSubmit={handleCreate}
          className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <Input
            placeholder="Nombre del nuevo proyecto..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="h-11 max-w-full rounded-xl border-white/10 bg-[#111519]/92 px-4 text-sm text-[#d8e5ea] placeholder:text-[#6f7c82] focus-visible:border-[#01aa99]/70 focus-visible:ring-[#01aa99]/25 sm:max-w-sm"
          />
          <Button
            type="submit"
            disabled={creating || !newName.trim()}
            className="btn-teal-glow h-11 rounded-xl border border-[#01aa99]/65 bg-gradient-to-b from-[#14c9b7] to-[#018f80] px-5 text-[11px] font-semibold tracking-[0.2em] text-[#042321] shadow-[0_0_24px_rgba(1,170,153,0.28)] hover:from-[#20d3c2] hover:to-[#019988]"
          >
            <Plus className="size-4" />
            CREAR
          </Button>
        </form>
      </section>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={`loading-${idx}`}
              className="aspect-square animate-pulse rounded-3xl border border-white/10 bg-white/5"
            />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-black/18 p-8 text-sm text-[#8b999f]">
          No hay proyectos creados. Crea el primero desde el formulario
          superior.
        </div>
      ) : (
        <section
          ref={gridRef}
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        >
          {projects.map((project) => {
            const isDeleting = deletingIds.has(project.id)

            return (
              <article
                key={project.id}
                data-project-card="true"
                data-project-id={project.id}
                className="group relative flex aspect-square cursor-pointer flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#1e2529] shadow-[0_18px_36px_rgba(0,0,0,0.34)]"
                onClick={() => router.push(`/dashboard/${project.id}`)}
                onMouseEnter={(e) =>
                  hoverLiftEnter(e.currentTarget, {
                    y: -6,
                    scale: 1.02,
                    shadow: "0 22px 42px rgba(0,0,0,0.4)",
                  })
                }
                onMouseLeave={(e) => hoverLiftLeave(e.currentTarget)}
              >
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={(e) => requestDeleteProject(e, project)}
                  className="absolute top-3 right-3 z-20 grid size-8 place-items-center rounded-full border border-white/15 bg-black/35 text-[#cdd6da] opacity-0 transition-all group-hover:opacity-100 hover:bg-[#3b1f22] hover:text-[#f0a2aa] disabled:cursor-not-allowed disabled:opacity-100"
                >
                  <Trash2 className="size-4" />
                </button>

                <div className="relative flex h-[60%] items-center justify-center bg-[#2a3034]">
                  <div className="relative h-[6.05rem] w-[8.9rem]">
                    <div className="absolute top-0 left-2 h-7 w-[4.95rem] rounded-t-[0.95rem] rounded-br-[0.85rem] bg-[#01887a]" />
                    <div className="absolute top-[0.35rem] left-[1.1rem] h-2 w-[4.1rem] rounded-full bg-[#01887a]" />
                    <div className="absolute inset-x-0 top-4 h-[4.55rem] rounded-[1.08rem] bg-[#01887a]" />
                    <div className="absolute inset-x-0 top-[1.05rem] h-[5.05rem] rounded-[1.08rem] border border-[#028e80] bg-[#01aa99]" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-center border-t border-white/6 bg-[#1a2125] px-5">
                  <p className="truncate text-[1.5rem] leading-tight font-medium text-[#dce7eb] sm:text-[1.66rem]">
                    {project.name}
                  </p>
                  <p className="mt-1 text-[1rem] text-[#839198] sm:text-[1.1rem]">
                    {formatProjectMeta(project.createdAt)}
                  </p>
                </div>
              </article>
            )
          })}
        </section>
      )}

      <AlertDialog
        open={Boolean(projectToDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setProjectToDelete(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar proyecto</AlertDialogTitle>
            <AlertDialogDescription>
              {projectToDelete
                ? `Esta accion eliminara "${projectToDelete.name}" de forma permanente.`
                : "Esta accion eliminara el proyecto de forma permanente."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={Boolean(
                projectToDelete && deletingIds.has(projectToDelete.id)
              )}
              className="rounded-lg border-white/15 bg-[#171c1f] text-[#c8d4d9] hover:bg-[#1e2529]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={Boolean(
                projectToDelete && deletingIds.has(projectToDelete.id)
              )}
              className="rounded-lg border border-[#bf4653]/70 bg-[#ab3948] text-[#ffe8eb] hover:bg-[#c14756]"
            >
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
