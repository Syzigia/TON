/**
 * In-memory state shared across chat API routes within the same worker.
 *
 * - activeStreams: AbortControllers keyed by chatId, for cancelling in-flight generations.
 *
 * These maps live in module scope so they survive across requests in the same
 * Next.js worker process. A cold start or worker recycle resets them.
 *
 * Important: approval state is persisted in DB (not memory) to support
 * multi-instance/serverless deployments (e.g. Vercel).
 */

export const activeStreams = new Map<string, AbortController>()
