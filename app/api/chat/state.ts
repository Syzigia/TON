/**
 * In-memory state shared across chat API routes within the same worker.
 *
 * - activeStreams:     AbortControllers keyed by chatId, for cancelling in-flight generations.
 * - pendingApprovals:  Suspended execution context keyed by chatId, for resuming after tool approval.
 *
 * These maps live in module scope so they survive across requests in the same
 * Next.js worker process. A cold start or worker recycle resets them, which is
 * acceptable: abort becomes a no-op, and pending approvals expire (the client
 * can simply re-send the message).
 */

export const activeStreams = new Map<string, AbortController>()

export interface PendingApproval {
  runId: string
  agentId: string
  /** The same options (memory, requestContext, etc.) passed to the original stream. */
  options: Record<string, unknown>
  requireApproval: boolean
}

export const pendingApprovals = new Map<string, PendingApproval>()
