import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { UserButton } from "@clerk/nextjs"
import Image from "next/image"
import Link from "next/link"
import { isWhitelisted } from "@/lib/whitelist"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userId } = await auth()
  if (!userId) redirect("/")
  if (!isWhitelisted(userId)) redirect("/waitlist")

  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-[#121516] text-[#d8dee0]">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(1400px_480px_at_52%_-120px,rgba(0,169,152,0.15),transparent_70%),radial-gradient(700px_380px_at_85%_100%,rgba(0,169,152,0.1),transparent_75%),linear-gradient(180deg,#1e2124_0%,#14181b_42%,#101214_100%)]" />
      <header className="sticky top-0 z-30 shrink-0 border-b border-white/10 bg-[#24272a]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1800px] items-center justify-between px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="group flex items-center gap-3 rounded-lg border border-transparent px-1 py-0.5 transition-colors hover:border-white/10"
          >
            <Image
              src="/TON_Logoinvertido.svg"
              alt="TON"
              width={150}
              height={40}
              className="h-[40px] w-auto opacity-95"
              priority
            />
            <span className="text-[10px] font-semibold tracking-[0.32em] text-[#93a0a6]">
              BY SYZYGY
            </span>
          </Link>

          <div className="rounded-xl border border-white/12 bg-black/25 p-1">
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto flex min-h-0 w-full max-w-[1800px] flex-1 flex-col overflow-hidden px-3 py-4 sm:px-6 sm:py-6">
        {children}
      </main>
    </div>
  )
}
