import { ArrowRightLeft, CheckCircle2, ShieldAlert, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/domain/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ROLE_LABEL, USERS, pkr, userById } from '@/sim/company'
import { QUOTE_CONFIDENCE_MIN } from '@/sim/company'
import { scenarioById } from '@/sim/scenarios'
import type { HumanAction, ProcurementRequest } from '@/sim/types'
import { canAct } from '@/sim/workflow'
import { useStore } from '@/store'

/** The suggested scripted decision for this task, so the demo can be clicked through quickly. */
function suggestion(r: ProcurementRequest): HumanAction | undefined {
  const sc = scenarioById(r.scenarioId)
  const kind = r.task?.kind
  const want =
    kind === 'CLARIFY' ? 'answer' : kind === 'VERIFY_QUOTE' ? 'verify' : kind === 'JUSTIFY_QUOTES' ? 'justify' : kind === 'ISSUE_PO' ? 'issue' : null
  if (want) return sc.script.find((s) => s.action.type === want)?.action
  return sc.script.find((s) => (s.action.type === 'approve' || s.action.type === 'reject') && userById(s.actAs).id !== r.requesterId && canAct(r, s.actAs))?.action
}

export function TaskPanel({ request }: { request: ProcurementRequest }) {
  const { user, setUserId, act } = useStore()
  const task = request.task!
  const hint = suggestion(request)
  const [note, setNote] = useState(hint && 'note' in hint ? hint.note : '')
  const [answer, setAnswer] = useState(hint?.type === 'answer' ? hint.answer : '')
  const unsure = request.quotes.find((x) => x.confidence < QUOTE_CONFIDENCE_MIN || x.injectedText)
  const [total, setTotal] = useState(hint?.type === 'verify' ? String(hint.correctedTotal) : unsure ? String(unsure.total) : '')
  const [confirm, setConfirm] = useState<null | 'approve' | 'reject' | 'issue'>(null)

  const mayAct = canAct(request, user.id)
  // A manager on their own request may try (POL-009 then refuses); an employee never sees approve.
  const isOwn = user.id === request.requesterId && task.kind !== 'CLARIFY' && user.role !== 'REQUESTER'
  const actor =
    task.kind === 'CLARIFY'
      ? userById(request.requesterId)
      : (USERS.find((u) => u.role === task.role && u.id !== request.requesterId) ??
        USERS.find((u) => u.role === 'SENIOR_MANAGER')!)

  function send(action: HumanAction, ok: string) {
    const err = act(request.id, action)
    setConfirm(null)
    if (err) toast.error(err)
    else toast.success(ok)
  }

  return (
    <Card className="border-outcome-review/50 bg-outcome-review-bg/40 ring-1 ring-outcome-review/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <UserCheck aria-hidden className="size-5 text-outcome-review" />
          {task.title}
        </CardTitle>
        <CardDescription>
          Waiting for: <span className="font-medium text-foreground">{task.kind === 'CLARIFY' ? 'the requester' : ROLE_LABEL[task.role]}</span>
          {' · '}
          {task.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {task.reasons.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-sm">
            {task.reasons.map((x) => (
              <li key={x} className="flex gap-2">
                <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-outcome-review" />
                <span>
                  {x}
                  {task.ruleIds.length > 0 && user.role !== 'REQUESTER' && (
                    <span className="ml-1 font-mono text-xs text-muted-foreground">({task.ruleIds.join(', ')})</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {!mayAct && !isOwn && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
            <span>
              You are signed in as <strong>{user.name}</strong>. Only {task.kind === 'CLARIFY' ? 'the requester' : ROLE_LABEL[task.role]} can do this step.
            </span>
            <Button size="sm" variant="outline" onClick={() => setUserId(actor.id)}>
              <ArrowRightLeft aria-hidden /> Switch to {actor.name}
            </Button>
          </div>
        )}

        {(mayAct || isOwn) && task.kind === 'CLARIFY' && (
          <div className="flex flex-col gap-2">
            <ul className="list-disc pl-5 text-sm">
              {task.questions?.map((q) => <li key={q}>{q}</li>)}
            </ul>
            <Label htmlFor="answer">Your answer</Label>
            <Textarea id="answer" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3} />
            <div>
              <Button disabled={!answer.trim()} onClick={() => send({ type: 'answer', answer }, 'Answer sent. The request is read again.')}>
                Send answer
              </Button>
            </div>
          </div>
        )}

        {(mayAct || isOwn) && task.kind === 'VERIFY_QUOTE' && unsure && (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border bg-card p-3 text-sm">
              <p className="font-medium">{unsure.supplier} — {unsure.source}</p>
              <p className="text-muted-foreground">
                AI read the total as {pkr(unsure.total)} ({Math.round(unsure.confidence * 100)}% confident). Delivery {unsure.deliveryDays} days.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="total">Correct total (PKR) from the original document</Label>
                <Input id="total" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="vnote">Note</Label>
                <Input id="vnote" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            <div>
              <Button disabled={!total} onClick={() => send({ type: 'verify', correctedTotal: Number(total), note }, 'Quotation verified.')}>
                <CheckCircle2 aria-hidden /> Confirm values
              </Button>
            </div>
          </div>
        )}

        {(mayAct || isOwn) && (task.kind === 'APPROVE' || task.kind === 'JUSTIFY_QUOTES') && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="note">{task.kind === 'JUSTIFY_QUOTES' ? 'Reason for continuing (required)' : 'Note for the audit trail'}</Label>
            <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={task.kind === 'JUSTIFY_QUOTES' && !note.trim()} onClick={() => setConfirm('approve')}>
                {task.kind === 'JUSTIFY_QUOTES' ? 'Continue with reason' : 'Approve'}
              </Button>
              <Button variant="destructive" onClick={() => setConfirm('reject')}>
                Reject
              </Button>
            </div>
          </div>
        )}

        {(mayAct || isOwn) && task.kind === 'ISSUE_PO' && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setConfirm('issue')}>Issue purchase order</Button>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'reject' ? 'Reject this request?' : confirm === 'issue' ? 'Issue the purchase order?' : 'Approve this step?'}
        description={
          confirm === 'reject'
            ? 'The request will close and the employee will see your note.'
            : confirm === 'issue'
              ? `${request.po?.number} will be sent to ${request.po?.supplier}.`
              : 'The Policy Engine checks your approval before it counts.'
        }
        confirmLabel={confirm === 'reject' ? 'Reject' : confirm === 'issue' ? 'Issue order' : 'Approve'}
        destructive={confirm === 'reject'}
        onConfirm={() =>
          confirm === 'reject'
            ? send({ type: 'reject', note }, 'Request rejected.')
            : confirm === 'issue'
              ? send({ type: 'issue', note: 'Issued.' }, 'Purchase order issued.')
              : send(
                  task.kind === 'JUSTIFY_QUOTES' ? { type: 'justify', note } : { type: 'approve', note },
                  'Approved. The workflow continues.',
                )
        }
      />
    </Card>
  )
}
