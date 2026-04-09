"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Aperture, FolderOpen } from "lucide-react"

import { cn } from "@/lib/utils"

type ProjectSurfaceNavProps = {
  projectId: string
  className?: string
  variant?: "light" | "dark"
}

const LINKS = [
  {
    href: (projectId: string) => `/dashboard/${projectId}`,
    label: "Workspace",
    icon: FolderOpen,
    match: (pathname: string, projectId: string) =>
      pathname === `/dashboard/${projectId}`,
  },
  {
    href: (projectId: string) => `/dashboard/${projectId}/studio`,
    label: "Studio",
    icon: Aperture,
    match: (pathname: string, projectId: string) =>
      pathname.startsWith(`/dashboard/${projectId}/studio`) ||
      pathname.startsWith(`/dashboard/${projectId}/photo-studio`),
  },
]

export function ProjectSurfaceNav({
  projectId,
  className,
  variant = "light",
}: ProjectSurfaceNavProps) {
  const pathname = usePathname()

  return (
    <nav
      className={cn(
        "inline-flex items-center overflow-hidden rounded-2xl p-1 shadow-sm",
        variant === "dark"
          ? "border border-white/10 bg-white/5 backdrop-blur-xl"
          : "border border-[#dce5ea] bg-white",
        className
      )}
    >
      {LINKS.map((link) => {
        const Icon = link.icon
        const active = link.match(pathname, projectId)

        return (
          <Link
            key={link.label}
            href={link.href(projectId)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[11px] font-semibold tracking-[0.14em] transition-colors",
              variant === "dark"
                ? active
                  ? "border border-[#19b8aa]/30 bg-[#19b8aa]/16 text-[#dcfffb]"
                  : "border border-transparent text-[#8ba1a8] hover:bg-white/6 hover:text-[#eef9fb]"
                : active
                  ? "border border-[#cfe8e5] bg-[#e8f6f4] text-[#146e68]"
                  : "border border-transparent text-[#70818a] hover:bg-[#f5f8f9] hover:text-[#152028]"
            )}
          >
            <Icon className="size-3.5" />
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
