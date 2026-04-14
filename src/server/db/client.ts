import { ConvexHttpClient } from "convex/browser"
import { anyApi } from "convex/server"

function getConvexDeploymentUrl() {
  const deploymentUrl =
    process.env.CONVEX_URL?.trim() || process.env.NEXT_PUBLIC_CONVEX_URL?.trim()

  if (!deploymentUrl) {
    throw new Error(
      "CONVEX_URL or NEXT_PUBLIC_CONVEX_URL environment variable is required"
    )
  }

  return deploymentUrl
}

function getConvexAdminKey() {
  const adminKey = process.env.CONVEX_ADMIN_KEY?.trim()

  if (!adminKey) {
    throw new Error(
      "CONVEX_ADMIN_KEY environment variable is required for server-side Convex access"
    )
  }

  return adminKey
}

function createConvexClient() {
  const client = new ConvexHttpClient(getConvexDeploymentUrl(), {
    logger: false,
  })
  ;(
    client as ConvexHttpClient & { setAdminAuth: (token: string) => void }
  ).setAdminAuth(getConvexAdminKey())
  return client
}

export const convexApi = anyApi as any

export async function runConvexQuery<TResult>(
  functionReference: unknown,
  args: Record<string, unknown>
) {
  const client = createConvexClient()
  return (await client.query(
    functionReference as never,
    args as never
  )) as TResult
}

export async function runConvexMutation<TResult>(
  functionReference: unknown,
  args: Record<string, unknown>
) {
  const client = createConvexClient()
  return (await client.mutation(functionReference as never, args as never, {
    skipQueue: true,
  })) as TResult
}
