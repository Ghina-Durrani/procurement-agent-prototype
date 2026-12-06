import { CheckCircle2, Info, Play, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/domain/PageHeader'
import { StatusBadge } from '@/components/domain/StatusBadge'
import { ActorChip } from '@/components/domain/WorkflowTracker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { ROLE_LABEL, userById } from '@/sim/company'
import { SCENARIOS, scenarioById } from '@/sim/scenarios'
import { runAllScenarios, type ScenarioResult } from '@/sim/testRunner'
import type { ActorKind } from '@/sim/types'
import { canAct } from '@/sim/workflow'
import { useStore } from '@/store'
import { RequestTable, requestTitle, useStartScenario } from './shared'

export function NewRequestPage() {
  const start = useStartScenario()
  const [id, setId] = useState(SCENARIOS[0].id)
  const sc = scenarioById(id)
  const [text, setText] = useState(sc.text)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New request" description="Describe what you need in your own words. The Requirement Extraction Agent reads it." />
      <Card>
        <CardContent className="flex flex-col gap-4 pt-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="scenario">Demo template</Label>
            <select
              id="scenario"
              value={id}
              onChange={(e) => {
                setId(e.target.value)
                setText(scenarioById(e.target.value).text)
              }}
              className="h-9 rounded-lg border border-input bg-card px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.number}. {s.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="text">What do you need?</Label>
            <Textarea id="text" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              Prototype: the AI output for each template is scripted, so edits to the text are saved but the extraction follows the
              template. Submitted as {userById(sc.requesterId).name} ({sc.department}).
            </p>
          </div>
          <div>
            <Button onClick={() => start(sc, text)} disabled={!text.trim()}>
              Submit request
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function RequestsPage() {
  const { requests } = useStore()
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Requests" description="Every request in the demo company, newest first." />
      <RequestTable requests={requests} empty="No requests yet. Run a scenario from the dashboard." />
    </div>
  )
}

export function TasksPage() {
  const { requests, user } = useStore()
  const mine = requests.filter((r) => canAct(r, user.id))
  const others = requests.filter((r) => r.task && !canAct(r, user.id))
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My tasks" description={`Steps waiting for ${user.name} (${ROLE_LABEL[user.role]}).`} />
      {mine.length === 0 && (
        <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">Nothing is waiting for you.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {mine.map((r) => (
          <Link key={r.id} to={`/requests/${r.id}`} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{r.task!.title}</span>
              <StatusBadge status={r.status} />
            </div>
            <p className="text-sm">
              {r.id} · {requestTitle(r)}
            </p>
            <p className="text-sm text-muted-foreground">{r.task!.reasons[0] ?? r.task!.description}</p>
          </Link>
        ))}
      </div>
      {others.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Waiting for someone else</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {others.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2">
                <Link to={`/requests/${r.id}`} className="font-medium text-primary hover:underline">
                  {r.id}
                </Link>
                <span>{r.task!.title}</span>
                <span className="text-muted-foreground">
                  → {r.task!.kind === 'CLARIFY' ? 'the requester' : ROLE_LABEL[r.task!.role]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const KINDS: (ActorKind | 'ALL')[] = ['ALL', 'AGENT', 'POLICY', 'HUMAN', 'SYSTEM']

export function AuditPage() {
  const { requests } = useStore()
  const [kind, setKind] = useState<ActorKind | 'ALL'>('ALL')
  const events = useMemo(
    () =>
      requests
        .flatMap((r) => r.steps.map((s) => ({ ...s, requestId: r.id })))
        .filter((s) => kind === 'ALL' || s.actorKind === kind)
        .sort((a, b) => (a.at < b.at ? 1 : -1)),
    [requests, kind],
  )
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audit log"
        description="Append-only record of every agent output, policy decision and human action."
        actions={
          <div className="flex flex-wrap gap-1">
            {KINDS.map((k) => (
              <Button key={k} size="sm" variant={k === kind ? 'default' : 'outline'} onClick={() => setKind(k)}>
                {k === 'ALL' ? 'All' : k === 'AGENT' ? 'AI agents' : k === 'POLICY' ? 'Policy Engine' : k === 'HUMAN' ? 'People' : 'Orchestrator'}
              </Button>
            ))}
          </div>
        }
      />
      {events.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">No events yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Who</th>
                <th className="px-4 py-3 font-medium">Event</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-t align-top">
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                    {new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link to={`/requests/${e.requestId}`} className="font-medium text-primary hover:underline">
                      {e.requestId}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <ActorChip kind={e.actorKind} />
                    <p className="mt-1 text-xs text-muted-foreground">{e.actor}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{e.title}</p>
                    <p className="text-muted-foreground">{e.summary}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function TestsPage() {
  const [results, setResults] = useState<ScenarioResult[] | null>(null)
  const passed = results?.filter((r) => r.passed).length ?? 0
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Test scenarios"
        description={`Runs all ${SCENARIOS.length} scenarios end to end with their scripted human decisions and checks the final status and the rules that fired.`}
        actions={
          <Button onClick={() => setResults(runAllScenarios())}>
            <Play aria-hidden /> {results ? 'Run again' : 'Run all tests'}
          </Button>
        }
      />
      {results && (
        <Card>
          <CardHeader>
            <CardTitle className={cn('flex items-center gap-2', passed === results.length ? 'text-outcome-continue' : 'text-outcome-block')}>
              {passed === results.length ? <CheckCircle2 aria-hidden /> : <XCircle aria-hidden />}
              {passed} of {results.length} scenarios passed
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-2 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Scenario</th>
                  <th className="px-2 py-2 font-medium">Expected</th>
                  <th className="px-2 py-2 font-medium">Actual</th>
                  <th className="px-2 py-2 font-medium">Rules fired</th>
                  <th className="px-2 py-2 font-medium">Human steps</th>
                  <th className="px-2 py-2 font-medium">Refused actions</th>
                  <th className="px-2 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => {
                  const sc = scenarioById(r.scenarioId)
                  return (
                    <tr key={r.scenarioId} className="border-b align-top last:border-0">
                      <td className="px-2 py-2 font-semibold">{sc.number}</td>
                      <td className="px-2 py-2">{sc.title}</td>
                      <td className="px-2 py-2">
                        <StatusBadge status={sc.expected.status} />
                      </td>
                      <td className="px-2 py-2">
                        <StatusBadge status={r.request.status} />
                      </td>
                      <td className="px-2 py-2 font-mono text-xs">{r.actualRules.join(', ') || '—'}</td>
                      <td className="px-2 py-2 tabular-nums">{r.humanSteps}</td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{r.refused.join('; ') || '—'}</td>
                      <td className="px-2 py-2">
                        {r.passed ? (
                          <span className="inline-flex items-center gap-1 font-medium text-outcome-continue">
                            <CheckCircle2 aria-hidden className="size-4" /> Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-outcome-block">
                            <XCircle aria-hidden className="size-4" /> Fail
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              These results come from the prototype's simulated agents. They show the workflow logic, not the accuracy of the real
              AI (that is measured by the System A vs System B evaluation in the main project).
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
