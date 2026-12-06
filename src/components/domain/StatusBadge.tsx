import {
  CheckCircle2,
  CircleDot,
  Clock,
  FileText,
  HelpCircle,
  type LucideIcon,
  OctagonX,
  PackageCheck,
  ScanSearch,
  Stamp,
  Undo2,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RequestStatus } from '@/sim/types'

const TONES = {
  good: 'bg-outcome-continue-bg text-outcome-continue',
  bad: 'bg-outcome-block-bg text-outcome-block',
  waiting: 'bg-outcome-review-bg text-outcome-review',
  info: 'bg-status-info-bg text-status-info',
  closed: 'bg-status-closed-bg text-status-closed',
} as const

export const STATUS_TEXT: Record<RequestStatus, { label: string; tone: keyof typeof TONES; Icon: LucideIcon }> = {
  RECEIVED: { label: 'Received', tone: 'info', Icon: CircleDot },
  NEEDS_CLARIFICATION: { label: 'Your answer needed', tone: 'info', Icon: HelpCircle },
  AWAITING_APPROVAL: { label: 'Awaiting approval', tone: 'waiting', Icon: Clock },
  QUOTING: { label: 'Collecting quotations', tone: 'info', Icon: FileText },
  NEEDS_VERIFICATION: { label: 'Needs verification', tone: 'waiting', Icon: ScanSearch },
  PO_READY: { label: 'Order ready to issue', tone: 'waiting', Icon: Stamp },
  ORDERED: { label: 'Ordered', tone: 'good', Icon: PackageCheck },
  BLOCKED: { label: 'Blocked', tone: 'bad', Icon: OctagonX },
  REJECTED: { label: 'Rejected', tone: 'bad', Icon: XCircle },
  WITHDRAWN: { label: 'Withdrawn', tone: 'closed', Icon: Undo2 },
}

export const TONE_CLASS = TONES

/** A request's status in plain words with an icon, so colour is never the only signal. */
export function StatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const { tone, Icon, label } = STATUS_TEXT[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  )
}

export { CheckCircle2 }
