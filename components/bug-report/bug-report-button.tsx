"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import { createPortal } from "react-dom"
import type { UIMessage } from "ai"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  Bug,
  X,
  Send,
  ChevronDown,
  ChevronUp,
  Loader2,
  Wrench,
  FileText,
  AlertTriangle,
  MessageSquare,
  CheckCircle2,
} from "lucide-react"

type BugCategory = "ui" | "agent" | "upload" | "performance" | "other"
type BugSeverity = "low" | "medium" | "high" | "critical"

type ProjectFileSimple = {
  path: string
  name: string
  kind: string
}

type BugReportButtonProps = {
  projectId: string
  chatId?: string | null
  messages?: UIMessage[]
  selectedFiles?: ProjectFileSimple[]
  variant?: "floating" | "inline"
}

const CATEGORIES: { value: BugCategory; label: string }[] = [
  { value: "ui", label: "Interfaz / UI" },
  { value: "agent", label: "IA / Agente" },
  { value: "upload", label: "Subir archivos" },
  { value: "performance", label: "Rendimiento" },
  { value: "other", label: "Otro" },
]

const SEVERITIES: { value: BugSeverity; label: string; color: string }[] = [
  { value: "low", label: "Baja", color: "text-[#6a7a80]" },
  { value: "medium", label: "Media", color: "text-[#d4a843]" },
  { value: "high", label: "Alta", color: "text-[#e07a4a]" },
  { value: "critical", label: "Cr\u00edtica", color: "text-[#e05555]" },
]

export function BugReportButton({
  projectId,
  chatId,
  messages = [],
  selectedFiles = [],
  variant = "floating",
}: BugReportButtonProps) {
  const [open, setOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState<BugCategory>("other")
  const [severity, setSeverity] = useState<BugSeverity>("medium")
  const [showContext, setShowContext] = useState(false)
  const [panelStyle, setPanelStyle] = useState<CSSProperties | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const updatePanelPosition = useCallback(() => {
    if (variant !== "inline" || !buttonRef.current) return

    const rect = buttonRef.current.getBoundingClientRect()
    const panelWidth = Math.min(420, window.innerWidth - 32)
    const left = Math.min(
      Math.max(16, rect.right - panelWidth),
      window.innerWidth - panelWidth - 16
    )

    setPanelStyle({
      left,
      bottom: Math.max(16, window.innerHeight - rect.top + 10),
      width: panelWidth,
    })
  }, [variant])

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    window.addEventListener("mousedown", handler)
    return () => window.removeEventListener("mousedown", handler)
  }, [open])

  useEffect(() => {
    if (!open || variant !== "inline") return

    updatePanelPosition()

    const handleViewportChange = () => updatePanelPosition()
    window.addEventListener("resize", handleViewportChange)
    window.addEventListener("scroll", handleViewportChange, true)

    return () => {
      window.removeEventListener("resize", handleViewportChange)
      window.removeEventListener("scroll", handleViewportChange, true)
    }
  }, [open, updatePanelPosition, variant])

  const handleSubmit = useCallback(async () => {
    if (!description.trim() || submitting) return
    setSubmitting(true)

    try {
      const chatMessages = messages.map((m) => ({
        role: m.role,
        content:
          m.parts
            ?.filter(
              (p): p is Extract<typeof p, { type: "text" }> => p.type === "text"
            )
            .map((p) => p.text)
            .join("\n") ?? "",
      }))

      const res = await fetch("/api/bug-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          chatId: chatId || undefined,
          description: description.trim(),
          category,
          severity,
          messages: chatMessages,
          selectedFiles,
          userAgent: navigator.userAgent,
          currentUrl: window.location.href,
        }),
      })

      if (res.ok) {
        setSubmitted(true)
        setTimeout(() => {
          setOpen(false)
          setSubmitted(false)
          setDescription("")
          setCategory("other")
          setSeverity("medium")
        }, 2000)
      }
    } finally {
      setSubmitting(false)
    }
  }, [
    description,
    submitting,
    projectId,
    chatId,
    category,
    severity,
    messages,
    selectedFiles,
  ])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          variant === "floating"
            ? "fixed top-[4.5rem] right-4 z-[9990] grid size-10 place-items-center rounded-full border transition-all duration-200 sm:right-6"
            : "grid size-9 shrink-0 place-items-center rounded-xl border transition-all duration-200",
          open
            ? "border-[#e07a4a]/50 bg-[#2b1a0c] text-[#e07a4a] shadow-[0_0_20px_rgba(224,122,74,0.3)]"
            : "border-white/12 bg-[#1a1f23]/90 text-[#6a7a80] shadow-lg backdrop-blur-md hover:border-white/20 hover:text-[#9aacb2]"
        )}
        aria-label="Report a bug"
        title="Reportar un problema"
      >
        {open ? <X className="size-4" /> : <Bug className="size-4" />}
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={variant === "inline" ? panelStyle ?? undefined : undefined}
            className={cn(
              "fixed z-[9991] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#1a1f23]/95 shadow-[0_16px_64px_rgba(0,0,0,0.5),0_0_32px_rgba(224,122,74,0.06)] backdrop-blur-xl",
              variant === "floating" && "top-[7.25rem] right-4 w-[420px] sm:right-6",
              variant === "inline" && "w-[420px]"
            )}
          >
            <div className="border-b border-white/8 px-5 pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Bug className="size-4 text-[#e07a4a]" />
                <h3 className="text-sm font-semibold text-[#e8f1f4]">
                  Reportar un problema
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#6a7a80]">
                Describe qu&eacute; sali&oacute; mal. Incluiremos contexto
                autom&aacute;tico.
              </p>
            </div>

            {submitted ? (
              <div className="flex flex-col items-center gap-2 px-5 py-8">
                <CheckCircle2 className="size-8 text-[#01aa99]" />
                <p className="text-sm font-medium text-[#e8f1f4]">
                  &iexcl;Reporte enviado!
                </p>
                <p className="text-xs text-[#6a7a80]">
                  Gracias por ayudarnos a mejorar.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 px-5 py-4">
                <Textarea
                  placeholder="Descripci&oacute;n del problema..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  className="min-h-[80px] resize-none border-white/10 bg-black/30 text-xs text-[#dbe8ed] placeholder:text-[#4a5f66] focus-visible:border-[#e07a4a]/50"
                />

                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] text-[#728088]">
                      CATEGOR&Iacute;A
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat.value}
                          type="button"
                          onClick={() => setCategory(cat.value)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[10px] font-medium transition-all",
                            category === cat.value
                              ? "border-[#e07a4a]/50 bg-[#2b1a0c] text-[#e07a4a]"
                              : "border-white/10 bg-black/20 text-[#6a7a80] hover:border-white/20 hover:text-[#9aacb2]"
                          )}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] text-[#728088]">
                    SEVERIDAD
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {SEVERITIES.map((sev) => (
                      <button
                        key={sev.value}
                        type="button"
                        onClick={() => setSeverity(sev.value)}
                        className={cn(
                          "rounded-md border px-2 py-1 text-[10px] font-medium transition-all",
                          severity === sev.value
                            ? `border-white/20 bg-black/30 ${sev.color}`
                            : "border-white/10 bg-black/20 text-[#6a7a80] hover:border-white/20"
                        )}
                      >
                        {sev.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowContext(!showContext)}
                  className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#728088] transition-colors hover:text-[#9aacb2]"
                >
                  {showContext ? (
                    <ChevronUp className="size-3" />
                  ) : (
                    <ChevronDown className="size-3" />
                  )}
                  CONTEXTO AUTOM&Aacute;TICO
                </button>

                {showContext && (
                  <div className="space-y-2 rounded-lg border border-white/8 bg-black/25 p-3">
                    <div className="flex items-center gap-1.5 text-[10px] text-[#9aacb2]">
                      <MessageSquare className="size-3" />
                      <span>Mensajes del chat: {messages.length}</span>
                    </div>
                    {selectedFiles.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[10px] text-[#9aacb2]">
                        <FileText className="size-3" />
                        <span>
                          Archivos seleccionados:{" "}
                          {selectedFiles.map((f) => f.name).join(", ")}
                        </span>
                      </div>
                    )}
                    {chatId && (
                      <div className="flex items-center gap-1.5 text-[10px] text-[#9aacb2]">
                        <Wrench className="size-3" />
                        <span>Chat ID: {chatId.slice(0, 8)}&hellip;</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 text-[10px] text-[#9aacb2]">
                      <AlertTriangle className="size-3" />
                      <span>
                        Tools y errores se capturan autom&aacute;ticamente
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpen(false)}
                    className="text-[#6a7a80]"
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={!description.trim() || submitting}
                    onClick={() => void handleSubmit()}
                    className="border border-[#e07a4a]/50 bg-gradient-to-b from-[#f4a06b] to-[#c46b3a] text-[10px] font-semibold tracking-[0.16em] text-[#1a0c04] shadow-[0_0_16px_rgba(224,122,74,0.25)] hover:from-[#ffb07b] hover:to-[#d47b4a] disabled:opacity-40"
                  >
                    {submitting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Send className="size-3.5" />
                    )}
                    {submitting ? "ENVIANDO" : "ENVIAR REPORTE"}
                  </Button>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  )
}
