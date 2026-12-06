import { ArrowRight, type LucideIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/domain/StatusBadge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CATEGORY_LABEL, pkr, userById } from '@/sim/company'
import { type Scenario } from '@/sim/scenarios'
import type { ProcurementRequest } from '@/sim/types'
import { useStore } from '@/store'

export function StatTile({ title, value, Icon, tone }: { title: string; value: number; Icon: LucideIcon; tone: string }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border bg-card p-5 shadow-sm">
      <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', tone)}>
        <Icon aria-hidden className="size-6" />
      </span>
      <div>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        <p className="text-sm text-muted-foreground">{title}</p>
      </div>
    </div>
  )
}

export const requestTitle = (r: ProcurementRequest) =>
  r.extraction?.item ? `${r.extraction.quantity ?? ''} ${r.extraction.item}`.trim() : r.text.slice(0, 60)

export function RequestTable({ requests, empty }: { requests: ProcurementRequest[]; empty: string }) {
  if (!requests.length)
    return <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-muted/60">
          <tr className="text-left text-xs text-muted-foreground">
            <th className="px-4 py-3 font-medium">Request</th>
            <th className="px-4 py-3 font-medium">Item</th>
            <th className="hidden px-4 py-3 font-medium md:table-cell">Requester</th>
            <th className="hidden px-4 py-3 font-medium sm:table-cell">Amount</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id} className="border-t transition-colors hover:bg-accent/50">
              <td className="px-4 py-3">
                <Link to={`/requests/${r.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                  {r.id}
                </Link>
                <p className="text-xs text-muted-foreground">Scenario {r.scenarioId}</p>
              </td>
              <td className="px-4 py-3">
                {requestTitle(r)}
                {r.extraction?.category && (
                  <p className="text-xs text-muted-foreground">{CATEGORY_LABEL[r.extraction.category]}</p>
                )}
              </td>
              <td className="hidden px-4 py-3 md:table-cell">{userById(r.requesterId).name}</td>
              <td className="hidden px-4 py-3 tabular-nums sm:table-cell">
                {r.po ? pkr(r.po.total) : r.extraction?.total ? pkr(r.extraction.total) : '—'}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={r.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Starts a scenario as its requester and opens the request. */
export function useStartScenario() {
  const { submit, setUserId } = useStore()
  const navigate = useNavigate()
  return (sc: Scenario, text?: string) => {
    const r = submit(sc.id, text)
    setUserId(sc.requesterId)
    navigate(`/requests/${r.id}`)
  }
}

export function ScenarioCard({ sc }: { sc: Scenario }) {
  const start = useStartScenario()
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-sm font-semibold text-primary">
          {sc.number}
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{sc.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{sc.summary}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sc.shows.map((t) => (
          <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
            {t}
          </span>
        ))}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-muted-foreground">
          Expected: <StatusBadge status={sc.expected.status} className="px-2 text-xs" />
        </span>
        <Button size="sm" onClick={() => start(sc)}>
          Run <ArrowRight aria-hidden />
        </Button>
      </div>
    </div>
  )
}
