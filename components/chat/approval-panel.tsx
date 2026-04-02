"use client"

import { useEffect, useRef } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { gsap } from "@/hooks/use-gsap-dashboard"

type PendingApproval = {
  id: string
  chatId: string
  runId: string
  toolCallId: string
  toolName: string
  riskLevel: string
  policyAction: string
  status: string
  createdAt: string
  expiresAt: string
}

type ApprovalPanelProps = {
  open: boolean
  loading: boolean
  approvals: PendingApproval[]
  onOpenChange: (open: boolean) => void
  onRefresh: () => Promise<void>
  onDecision: (
    approval: PendingApproval,
    decision: "approve" | "decline"
  ) => Promise<void>
}

const riskColor: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  low: "secondary",
  moderate: "outline",
  high: "destructive",
  critical: "destructive",
}

export function ApprovalPanel({
  open,
  loading,
  approvals,
  onOpenChange,
  onRefresh,
  onDecision,
}: ApprovalPanelProps) {
  const listRef = useRef<HTMLDivElement>(null)

  // Stagger-in approval cards when dialog opens
  useEffect(() => {
    if (!open || loading || approvals.length === 0) return
    const container = listRef.current
    if (!container) return

    const cards = Array.from(
      container.querySelectorAll<HTMLElement>("[data-approval-card]")
    )
    if (cards.length === 0) return

    gsap.from(cards, {
      y: 20,
      opacity: 0,
      scale: 0.96,
      stagger: 0.06,
      duration: 0.35,
      ease: "back.out(1.4)",
      overwrite: true,
    })
  }, [open, loading, approvals.length])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tool Approvals</DialogTitle>
        </DialogHeader>

        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Pending actions that require your confirmation.
          </p>
          <Button variant="outline" size="sm" onClick={() => void onRefresh()}>
            Refresh
          </Button>
        </div>

        <div
          ref={listRef}
          className="max-h-[58vh] space-y-3 overflow-y-auto pr-1"
        >
          {loading && approvals.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-xs text-muted-foreground">
                Loading approvals...
              </CardContent>
            </Card>
          ) : approvals.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-xs text-muted-foreground">
                No pending approvals right now.
              </CardContent>
            </Card>
          ) : (
            approvals.map((approval) => (
              <Card key={approval.id} data-approval-card="true">
                <CardHeader>
                  <CardTitle className="text-sm">
                    {approval.toolName || "Unknown tool"}
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    run: {approval.runId} · toolCall: {approval.toolCallId}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge variant={riskColor[approval.riskLevel] || "outline"}>
                      risk: {approval.riskLevel}
                    </Badge>
                    <Badge variant="outline">
                      policy: {approval.policyAction}
                    </Badge>
                    <Badge variant="outline">status: {approval.status}</Badge>
                    <span className="text-muted-foreground">
                      expires: {approval.expiresAt}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => void onDecision(approval, "approve")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void onDecision(approval, "decline")}
                    >
                      Decline
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
