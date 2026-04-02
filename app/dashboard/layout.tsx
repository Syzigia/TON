import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { isWhitelisted } from "@/lib/whitelist"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userId } = await auth()
  if (!userId) redirect("/")
  if (!isWhitelisted(userId)) redirect("/waitlist")

  return <DashboardShell>{children}</DashboardShell>
}
