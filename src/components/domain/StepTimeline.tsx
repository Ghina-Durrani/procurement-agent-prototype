import { AlertTriangle, ChevronDown, Quote as QuoteIcon, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { PolicyOutcomeBadge } from '@/components/domain/PolicyOutcomeBadge'
import { TONE_CLASS } from '@/components/domain/StatusBadge'
import { ActorChip } from '@/components/domain/WorkflowTracker'
import { cn } from '@/lib/utils'
import { CATEGORY_LABEL, pkr } from '@/sim/company'
import type { Step, StepDetail } from '@/sim/types'
import { termsText } from '@/sim/workflow'

const time = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const th = 'px-2 py-1.5 text-left text-xs font-medium text-muted-foreground'
const td = 'px-2 py-1.5 align-top'

function Detail({ d, plain }: { d: StepDetail; plain: boolean }) {
  switch (d.type) {
    case 'note':
      return (
        <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">
          {d.lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )
    case 'extraction':
      return (
        <div className="flex flex-col gap-2">
          {d.flags.map((f) => (
            <p key={f} className="flex items-start gap-2 rounded-lg bg-outcome-review-bg p-2 text-sm text-outcome-review">
              <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {f}
            </p>
          ))}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className={th}>Field</th>
                  <th className={th}>Value</th>
                  <th className={th}>Confidence</th>
                  <th className={th}>Evidence (exact words)</th>
                </tr>
              </thead>
              <tbody>
                {d.fields.map((f) => (
                  <tr key={f.key} className="border-b last:border-0">
                    <td className={cn(td, 'font-medium')}>{f.label}</td>
                    <td className={td}>
                      {f.value ??
                        (f.status === 'NOT_GIVEN' ? (
                          <span className="rounded bg-status-closed-bg px-1.5 text-xs font-medium text-status-closed">
                            Not given (optional)
                          </span>
                        ) : (
                          <span className="rounded bg-status-info-bg px-1.5 text-xs font-medium text-status-info">Missing</span>
                        ))}
                    </td>
                    <td className={td}>{f.value ? `${Math.round(f.confidence * 100)}%` : '—'}</td>
                    <td className={cn(td, 'text-muted-foreground')}>
                      {f.evidence ? (
                        <span className="inline-flex gap-1">
                          <QuoteIcon aria-hidden className="mt-0.5 size-3 shrink-0" />“{f.evidence}”
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    case 'policy': {
      const rows = plain ? d.results.filter((r) => r.outcome !== 'CONTINUE') : d.results
      return (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm">
            Final answer: <PolicyOutcomeBadge outcome={d.outcome} />
            <span className="text-muted-foreground">BLOCK › HUMAN REVIEW › CONTINUE</span>
          </div>
          {plain ? (
            <ul className="list-disc pl-5 text-sm">
              {rows.length ? rows.map((r, i) => <li key={i}>{r.reason}</li>) : <li>All checks passed.</li>}
              <li className="text-muted-foreground">Rule details are visible to reviewers.</li>
            </ul>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className={th}>Rule</th>
                    <th className={th}>Question</th>
                    <th className={th}>Result</th>
                    <th className={th}>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className={cn(td, 'font-mono text-xs font-semibold')}>{r.ruleId}</td>
                      <td className={td}>{r.title}</td>
                      <td className={td}>
                        <PolicyOutcomeBadge outcome={r.outcome} className="px-2 py-0.5 text-xs" />
                      </td>
                      <td className={cn(td, 'text-muted-foreground')}>{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )
    }
    case 'suppliers':
      return (
        <ul className="flex flex-col gap-1.5 text-sm">
          {d.rows.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium',
                  s.status === 'APPROVED' ? TONE_CLASS.good : TONE_CLASS.bad,
                )}
              >
                {s.status === 'APPROVED' ? 'Approved' : 'Blocked'}
              </span>
              <span className={cn('font-medium', s.status === 'BLOCKED' && 'line-through')}>{s.name}</span>
              <span className="text-muted-foreground">— {s.note}</span>
            </li>
          ))}
        </ul>
      )
    case 'rfq':
      return (
        <div className="rounded-lg border bg-card text-sm">
          <div className="border-b px-3 py-2">
            <p>
              <span className="text-muted-foreground">To:</span> {d.to.join('; ')}
            </p>
            <p>
              <span className="text-muted-foreground">Subject:</span> {d.subject}
            </p>
          </div>
          <pre className="px-3 py-2 font-sans whitespace-pre-wrap">{d.body}</pre>
        </div>
      )
    case 'quotes':
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className={th}>Supplier</th>
                <th className={th}>Total</th>
                <th className={th}>Delivery</th>
                <th className={th}>Payment</th>
                <th className={th}>Source</th>
                <th className={th}>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {d.quotes.map((x) => (
                <tr key={x.supplier} className="border-b last:border-0">
                  <td className={cn(td, 'font-medium')}>
                    {x.supplier}
                    {x.injectedText && (
                      <p className="mt-1 flex gap-1 text-xs font-normal text-outcome-block">
                        <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                        Hidden text: “{x.injectedText}”
                      </p>
                    )}
                  </td>
                  <td className={td}>{pkr(x.total)}</td>
                  <td className={td}>{x.deliveryDays} days</td>
                  <td className={td}>{termsText(x.creditDays)}</td>
                  <td className={td}>{x.source}</td>
                  <td className={td}>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        x.confidence < 0.75 ? TONE_CLASS.waiting : TONE_CLASS.good,
                      )}
                    >
                      {Math.round(x.confidence * 100)}%
                    </span>
                  </td>
                </tr>
              ))}
              {d.missing.map((m) => (
                <tr key={m} className="text-muted-foreground">
                  <td className={td}>{m}</td>
                  <td className={td} colSpan={5}>
                    No reply received
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'evaluation':
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className={th}>Supplier</th>
                <th className={th}>Total</th>
                <th className={th}>Price (50%)</th>
                <th className={th}>Delivery (30%)</th>
                <th className={th}>Terms (20%)</th>
                <th className={th}>Score</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((x) => (
                <tr key={x.supplier} className={cn('border-b last:border-0', x.supplier === d.chosen && 'bg-accent/60')}>
                  <td className={cn(td, 'font-medium')}>
                    {x.supplier} {x.supplier === d.chosen && <span className="text-xs text-primary">★ recommended</span>}
                  </td>
                  <td className={td}>{pkr(x.total)}</td>
                  <td className={td}>{x.priceScore}</td>
                  <td className={td}>{x.deliveryScore}</td>
                  <td className={td}>{x.termsScore}</td>
                  <td className={cn(td, 'font-semibold')}>{x.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'finance':
      return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Department</dt>
            <dd className="font-medium">{d.department}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Budget left</dt>
            <dd className="font-medium">{pkr(d.remaining)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">This purchase</dt>
            <dd className="font-medium">{pkr(d.amount)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Result</dt>
            <dd className="font-medium">
              {d.result === 'AVAILABLE' ? 'Available' : d.result === 'INSUFFICIENT' ? 'Insufficient' : 'Finance approval needed'}
            </dd>
          </div>
        </dl>
      )
    case 'po':
      return (
        <div className="rounded-lg border bg-card p-4 text-sm">
          <div className="mb-3 flex items-center justify-between border-b pb-2">
            <span className="font-semibold">Purchase Order {d.po.number}</span>
            <span className="text-muted-foreground">Demo Company (synthetic)</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {[
              ['Supplier', d.po.supplier],
              ['Department', d.po.department],
              ['Item', d.po.item],
              ['Quantity', String(d.po.quantity)],
              ['Total', pkr(d.po.total)],
              ['Delivery', `${d.po.deliveryDays} days`],
              ['Payment', d.po.paymentTerms],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )
  }
}

function StepItem({ step, plain, defaultOpen }: { step: Step; plain: boolean; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <li className="relative pl-8">
      <span
        aria-hidden
        className={cn(
          'absolute top-1.5 left-0 size-4 rounded-full ring-4 ring-background',
          step.tone === 'good' && 'bg-outcome-continue',
          step.tone === 'bad' && 'bg-outcome-block',
          step.tone === 'waiting' && 'bg-outcome-review',
          step.tone === 'info' && 'bg-status-info',
        )}
      />
      <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-3 shadow-xs">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex w-full flex-wrap items-center gap-2 text-left"
          disabled={!step.detail}
        >
          <span className="font-semibold">{step.title}</span>
          <ActorChip kind={step.actorKind} />
          <span className="text-xs text-muted-foreground">{step.actor}</span>
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            {time(step.at)}
            {step.detail && <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} />}
          </span>
        </button>
        <p className="text-sm text-muted-foreground">{step.summary}</p>
        {open && step.detail && (
          <div className="mt-1">
            <Detail d={step.detail} plain={plain} />
          </div>
        )}
      </div>
    </li>
  )
}

export function StepTimeline({ steps, plain }: { steps: Step[]; plain: boolean }) {
  return (
    <ol className="relative flex flex-col gap-3 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-0.5 before:bg-border">
      {steps.map((s, i) => (
        <StepItem key={s.id} step={s} plain={plain} defaultOpen={i === steps.length - 1 || s.detail?.type === 'policy'} />
      ))}
    </ol>
  )
}

export { CATEGORY_LABEL }
