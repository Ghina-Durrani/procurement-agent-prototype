import { ArrowRight, Bot, ClipboardCheck, OctagonX, PackageCheck, Plus, Scale, Timer, User } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { SCENARIOS } from '@/sim/scenarios'
import { canAct } from '@/sim/workflow'
import { useStore } from '@/store'
import { RequestTable, ScenarioCard, StatTile } from './shared'

export function DashboardPage() {
  const { user, requests } = useStore()
  const mine = requests.filter((r) => canAct(r, user.id))
  const count = (f: (s: string) => boolean) => requests.filter((r) => f(r.status)).length

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-primary to-brand-deep p-6 text-primary-foreground shadow-md md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Policy-Aware AI Procurement Agent</h1>
            <p className="text-sm text-primary-foreground/85 md:text-base">
              From a plain-language purchase request to an issued purchase order. AI agents do the reading and drafting,
              a deterministic Policy Engine decides what is allowed, and people approve what matters.
            </p>
          </div>
          <Button asChild variant="secondary" className="shadow-sm">
            <Link to="/requests/new">
              <Plus aria-hidden /> New request
            </Link>
          </Button>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-xs">
          {[
            [Bot, '7 AI agents (simulated)'],
            [Scale, 'Policy Engine: POL-001 … POL-010, POL-900'],
            [User, 'Human approval & verification'],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Bot
            return (
              <span key={label as string} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <I aria-hidden className="size-3.5" /> {label as string}
              </span>
            )
          })}
        </div>
      </section>

      {mine.length > 0 && (
        <Link
          to="/tasks"
          className="flex items-center justify-between gap-3 rounded-xl border border-status-info/30 bg-status-info-bg p-4 font-medium text-status-info shadow-sm"
        >
          <span className="flex items-center gap-2">
            <ClipboardCheck aria-hidden className="size-5" />
            {mine.length} request{mine.length > 1 ? 's are' : ' is'} waiting for you
          </span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile title="All requests" value={requests.length} Icon={ClipboardCheck} tone="bg-accent text-primary" />
        <StatTile
          title="Waiting for a person"
          value={count((s) => ['NEEDS_CLARIFICATION', 'AWAITING_APPROVAL', 'NEEDS_VERIFICATION', 'PO_READY'].includes(s))}
          Icon={Timer}
          tone="bg-outcome-review-bg text-outcome-review"
        />
        <StatTile title="Ordered" value={count((s) => s === 'ORDERED')} Icon={PackageCheck} tone="bg-outcome-continue-bg text-outcome-continue" />
        <StatTile
          title="Closed without order"
          value={count((s) => s === 'BLOCKED' || s === 'REJECTED' || s === 'WITHDRAWN')}
          Icon={OctagonX}
          tone="bg-outcome-block-bg text-outcome-block"
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Demo scenarios</h2>
            <p className="text-sm text-muted-foreground">Each one submits a request as its employee and runs the workflow.</p>
          </div>
          <Link to="/tests" className="text-sm underline">
            Run all as automated tests
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {SCENARIOS.map((sc) => (
            <ScenarioCard key={sc.id} sc={sc} />
          ))}
        </div>
      </section>

      {requests.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Latest requests</h2>
            <Link to="/requests" className="text-sm underline">
              View all
            </Link>
          </div>
          <RequestTable requests={requests.slice(0, 5)} empty="" />
        </section>
      )}
    </div>
  )
}
