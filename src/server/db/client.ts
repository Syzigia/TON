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

function getConvexDeployKey() {
  const deployKey =
    process.env.CONVEX_DEPLOY_KEY?.trim() ||
    process.env.CONVEX_ADMIN_KEY?.trim()

  if (!deployKey) {
    throw new Error(
      "CONVEX_DEPLOY_KEY environment variable is required for server-side Convex access (legacy: CONVEX_ADMIN_KEY)"
    )
  }

  return deployKey
}

function createConvexClient() {
  const client = new ConvexHttpClient(getConvexDeploymentUrl(), {
    logger: false,
  })
  ;(
    client as ConvexHttpClient & { setAdminAuth: (token: string) => void }
  ).setAdminAuth(getConvexDeployKey())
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
