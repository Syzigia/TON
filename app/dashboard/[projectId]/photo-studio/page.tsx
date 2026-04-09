import { redirect } from "next/navigation"

type PhotoStudioPageProps = {
  params: Promise<{ projectId: string }>
  searchParams: Promise<{ doc?: string; source?: string }>
}

export default async function PhotoStudioPage({
  params,
  searchParams,
}: PhotoStudioPageProps) {
  const [{ projectId }, { doc, source }] = await Promise.all([
    params,
    searchParams,
  ])
  const nextSearchParams = new URLSearchParams()

  if (typeof doc === "string") {
    nextSearchParams.set("doc", doc)
  }

  if (typeof source === "string") {
    nextSearchParams.set("source", source)
  }

  const search = nextSearchParams.toString()
  const destination = search
    ? `/dashboard/${projectId}/studio/editor?${search}`
    : `/dashboard/${projectId}/studio`

  redirect(destination)
}
