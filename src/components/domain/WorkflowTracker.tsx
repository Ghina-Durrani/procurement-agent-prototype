import { Bot, Check, Cog, type LucideIcon, Scale, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ActorKind, ProcurementRequest, Stage } from '@/sim/types'

export const STAGES: { stage: Stage; label: string; kind: ActorKind; owner: string }[] = [
  { stage: 'REQUEST', label: 'Request', kind: 'HUMAN', owner: 'Employee' },
  { stage: 'EXTRACTION', label: 'Extraction', kind: 'AGENT', owner: 'Requirement Extraction Agent' },
  { stage: 'POLICY_INTAKE', label: 'Policy check', kind: 'POLICY', owner: 'Policy Engine (intake)' },
  { stage: 'APPROVAL', label: 'Approval', kind: 'HUMAN', owner: 'Approver' },
  { stage: 'SOURCING', label: 'Sourcing', kind: 'AGENT', owner: 'Supplier Sourcing Agent' },
  { stage: 'RFQ', label: 'RFQ', kind: 'AGENT', owner: 'RFQ Generation Agent' },
  { stage: 'QUOTATIONS', label: 'Quotations', kind: 'AGENT', owner: 'Quotation Processing Agent' },
  { stage: 'EVALUATION', label: 'Evaluation', kind: 'AGENT', owner: 'Supplier Evaluation Agent' },
  { stage: 'FINANCE', label: 'Finance', kind: 'AGENT', owner: 'Finance Agent' },
  { stage: 'POLICY_PRE_PO', label: 'Final policy', kind: 'POLICY', owner: 'Policy Engine (pre-PO)' },
  { stage: 'PURCHASE_ORDER', label: 'Purchase order', kind: 'AGENT', owner: 'Purchase Order Agent' },
]

export const ACTOR_STYLE: Record<ActorKind, { label: string; Icon: LucideIcon; className: string }> = {
  AGENT: { label: 'AI agent', Icon: Bot, className: 'bg-accent text-accent-foreground' },
  POLICY: { label: 'Policy Engine (code)', Icon: Scale, className: 'bg-brand-deep text-white' },
  HUMAN: { label: 'Human', Icon: User, className: 'bg-outcome-review-bg text-outcome-review' },
  SYSTEM: { label: 'Orchestrator', Icon: Cog, className: 'bg-secondary text-secondary-foreground' },
}

export function ActorChip({ kind, className }: { kind: ActorKind; className?: string }) {
  const { label, Icon, className: tone } = ACTOR_STYLE[kind]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium', tone, className)}>
      <Icon aria-hidden className="size-3" />
      {label}
    </span>
  )
}

type State = 'done' | 'current' | 'failed' | 'todo' | 'skipped'

export function taskStage(r: ProcurementRequest): Stage | null {
  const t = r.task
  if (!t) return null
  if (t.kind === 'CLARIFY') return 'EXTRACTION'
  if (t.kind === 'VERIFY_QUOTE') return 'QUOTATIONS'
  if (t.kind === 'ISSUE_PO') return 'PURCHASE_ORDER'
  if (r.next === 'PO') return t.role === 'FINANCE_APPROVER' ? 'FINANCE' : 'POLICY_PRE_PO'
  return 'APPROVAL'
}

function stageState(r: ProcurementRequest, stage: Stage, index: number): State {
  const has = r.steps.some((s) => s.stage === stage)
  const lastIdx = Math.max(...r.steps.map((s) => STAGES.findIndex((x) => x.stage === s.stage)))
  const ended = r.status === 'BLOCKED' || r.status === 'REJECTED' || r.status === 'WITHDRAWN'
  const current = taskStage(r)
  if (current === stage) return 'current'
  if (ended && index === lastIdx) return 'failed'
  if (stage === 'APPROVAL' && !has && index < lastIdx) return 'skipped'
  if (has) return 'done'
  return ended ? 'skipped' : 'todo'
}

/** The whole procurement journey, so the audience always sees where a request is. */
export function WorkflowTracker({ request }: { request: ProcurementRequest }) {
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
      {STAGES.map((s, i) => {
        const st = stageState(request, s.stage, i)
        const { Icon } = ACTOR_STYLE[s.kind]
        return (
          <li
            key={s.stage}
            title={s.owner}
            className={cn(
              'flex flex-col gap-1.5 rounded-xl border p-2.5 text-xs transition-colors',
              st === 'done' && 'border-outcome-continue/30 bg-outcome-continue-bg/50',
              st === 'current' && 'border-outcome-review bg-outcome-review-bg ring-2 ring-outcome-review/30',
              st === 'failed' && 'border-outcome-block/40 bg-outcome-block-bg',
              (st === 'todo' || st === 'skipped') && 'bg-card text-muted-foreground',
            )}
          >
            <span className="flex items-center justify-between">
              <Icon aria-hidden className="size-4" />
              {st === 'done' && <Check aria-label="done" className="size-4 text-outcome-continue" />}
              {st === 'failed' && <X aria-label="stopped" className="size-4 text-outcome-block" />}
              {st === 'current' && <span className="size-2 animate-pulse rounded-full bg-outcome-review" />}
            </span>
            <span className="font-semibold leading-tight text-foreground">{s.label}</span>
            <span className="leading-tight">
              {st === 'skipped' ? 'Not needed' : st === 'current' ? 'Waiting' : st === 'failed' ? 'Stopped' : ACTOR_STYLE[s.kind].label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
