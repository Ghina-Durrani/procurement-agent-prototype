import { ArrowLeft, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '@/components/domain/PageHeader'
import { StatusBadge } from '@/components/domain/StatusBadge'
import { StepTimeline } from '@/components/domain/StepTimeline'
import { TaskPanel } from '@/components/domain/TaskPanel'
import { WithdrawPanel } from '@/components/domain/WithdrawPanel'
import { ACTOR_STYLE, STAGES, WorkflowTracker } from '@/components/domain/WorkflowTracker'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { pkr, userById } from '@/sim/company'
import { scenarioById } from '@/sim/scenarios'
import { canWithdraw } from '@/sim/workflow'
import { useStore } from '@/store'
import { requestTitle } from './shared'

const REVEAL_MS = 550

/** How many steps of each request were already shown (survives page changes). */
const SEEN = new Map<string, number>()

export function RequestDetailPage() {
  const { id = '' } = useParams()
  return <RequestDetail key={id} id={id} />
}

function RequestDetail({ id }: { id: string }) {
  const { requests, user } = useStore()
  const r = requests.find((x) => x.id === id)
  const total = r?.steps.length ?? 0
  // Reveal new steps one by one, so the audience sees each agent work in turn.
  const [shown, setShown] = useState(() => SEEN.get(id) ?? 1)

  useEffect(() => {
    SEEN.set(id, Math.min(shown, total))
    if (shown >= total) return
    const t = setTimeout(() => setShown((s) => s + 1), REVEAL_MS)
    return () => clearTimeout(t)
  }, [id, shown, total])

  if (!r)
    return (
      <div className="flex flex-col gap-3">
        <p>Request not found.</p>
        <Link to="/requests" className="underline">
          Back to requests
        </Link>
      </div>
    )

  const working = shown < total
  const visible = { ...r, steps: r.steps.slice(0, shown), task: working ? null : r.task }
  const sc = scenarioById(r.scenarioId)
  const plain = user.role === 'REQUESTER'
  const current = working ? r.steps[shown] : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={
          <Link to="/requests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft aria-hidden className="size-4" /> Back to requests
          </Link>
        }
        title={`${r.id} · ${requestTitle(r)}`}
        description={`Scenario ${sc.number}: ${sc.title} — raised by ${userById(r.requesterId).name}, ${r.department}`}
        actions={working ? <StatusBadge status="RECEIVED" /> : <StatusBadge status={r.status} className="text-base" />}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workflow</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <WorkflowTracker request={visible} />
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {(['AGENT', 'POLICY', 'HUMAN'] as const).map((k) => {
              const { Icon, label } = ACTOR_STYLE[k]
              return (
                <span key={k} className="inline-flex items-center gap-1">
                  <Icon aria-hidden className="size-3.5" /> {label}
                </span>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {working && current && (
        <div className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm shadow-sm" role="status">
          <Loader2 aria-hidden className="size-4 animate-spin text-primary" />
          <span>
            <strong>{current.actor}</strong> is working ({STAGES.find((s) => s.stage === current.stage)?.label})…
          </span>
        </div>
      )}

      {!working && r.task && <TaskPanel key={`${r.id}-${r.steps.length}-${user.id}`} request={r} />}

      {!working && canWithdraw(r, user.id) && <WithdrawPanel key={`w-${r.id}-${r.steps.length}`} request={r} />}

      {!working && !r.task && ['ORDERED', 'BLOCKED', 'REJECTED', 'WITHDRAWN'].includes(r.status) && (
        <div
          className={
            r.status === 'ORDERED'
              ? 'rounded-xl border border-outcome-continue/30 bg-outcome-continue-bg p-4 text-sm text-outcome-continue'
              : r.status === 'WITHDRAWN'
                ? 'rounded-xl border bg-status-closed-bg p-4 text-sm text-status-closed'
                : 'rounded-xl border border-outcome-block/30 bg-outcome-block-bg p-4 text-sm text-outcome-block'
          }
        >
          <p className="font-semibold">
            {r.status === 'ORDERED'
              ? `Completed: ${r.po?.number} issued to ${r.po?.supplier} for ${pkr(r.po!.total)}.`
              : r.status === 'BLOCKED'
                ? 'Stopped by the Policy Engine. No purchase order can be created.'
                : r.status === 'WITHDRAWN'
                  ? 'Withdrawn by the requester. The request is closed; its history is kept.'
                  : 'Rejected by an approver. The request is closed.'}
          </p>
          <p className="mt-1 opacity-90">{r.steps.filter((s) => s.tone === 'bad' || s.title.startsWith('Purchase order issued')).at(-1)?.summary}</p>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Step by step</h2>
        <StepTimeline steps={visible.steps} plain={plain} />
      </section>
    </div>
  )
}
