import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { isWhitelisted } from "@/lib/whitelist"

const isProtectedRoute = createRouteMatcher(["/api/(.*)"])

export const proxy = clerkMiddleware(async (auth, req) => {
  if (
    req.nextUrl.pathname === "/" &&
    (req.method === "GET" || req.method === "HEAD")
  ) {
    const { userId } = await auth()
    if (userId) {
      const destination = isWhitelisted(userId) ? "/dashboard" : "/waitlist"
      return NextResponse.redirect(new URL(destination, req.url))
    }
  }

  if (isProtectedRoute(req)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!api|trpc|_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/api/(.*)",
    "/trpc/(.*)",
  ],
}
