import { Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/domain/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { scenarioById } from '@/sim/scenarios'
import type { ProcurementRequest } from '@/sim/types'
import { useStore } from '@/store'

/** D-066: the requester can withdraw their own request until a purchase order exists. */
export function WithdrawPanel({ request }: { request: ProcurementRequest }) {
  const { act } = useStore()
  const scripted = scenarioById(request.scenarioId).script.find((s) => s.action.type === 'withdraw')?.action
  const [note, setNote] = useState(scripted && 'note' in scripted ? scripted.note : '')
  const [open, setOpen] = useState(false)

  function confirm() {
    const err = act(request.id, { type: 'withdraw', note })
    setOpen(false)
    if (err) toast.error(err)
    else toast.success('Request withdrawn. Nothing was deleted.')
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div>
        <p className="flex items-center gap-2 font-semibold">
          <Undo2 aria-hidden className="size-4 text-muted-foreground" />
          No longer need this?
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          You can withdraw your request until a purchase order is created. Any open approval or question is cancelled, and
          the full history is kept.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="withdraw-note">Reason (optional)</Label>
        <Textarea id="withdraw-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Withdraw request
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Withdraw this request?"
        description="The request will close and cannot be reopened. Reviewers will no longer see it in their queue."
        confirmLabel="Withdraw"
        destructive
        onConfirm={confirm}
      />
    </div>
  )
}
