import {
  APPROVAL_LIMITS,
  BUDGETS,
  CATEGORY_LABEL,
  FINANCE_APPROVAL_LIMIT,
  QUOTE_CONFIDENCE_MIN,
  ROLE_LABEL,
  approvalBand,
  findInstructionWords,
  pkr,
  supplierStatus,
  userById,
} from './company'
import { evaluateApproval, evaluateIntake, evaluatePrePo, finalOutcome, missingFields } from './policy'
import { scenarioById } from './scenarios'
import type {
  ActorKind,
  EvaluationRow,
  ExtractedField,
  Extraction,
  HumanAction,
  HumanTask,
  ProcurementRequest,
  Quote,
  Role,
  RequestStatus,
  RuleResult,
  Stage,
  Step,
  StepDetail,
} from './types'

// The Procurement Agent (orchestrator). It runs the automatic steps in order and stops
// whenever a person must act. Agents are simulated; decisions come from code.

const BASE_TIME = Date.UTC(2026, 11, 7, 4, 0, 0)
/** Each new request starts 20 minutes after the previous one (demo clock). */
const offset = (id: string) => (Number(id.slice(3)) % 100) * 20 * 60_000

function addStep(
  r: ProcurementRequest,
  s: {
    stage: Stage
    actorKind: ActorKind
    actor: string
    title: string
    summary: string
    tone: Step['tone']
    detail?: StepDetail
  },
): void {
  r.clock += 1
  const at = new Date(BASE_TIME + r.clock * 47_000 + offset(r.id)).toISOString()
  r.steps.push({ id: `${r.id}-${r.steps.length + 1}`, at, ...s })
}

export function createRequest(id: string, scenarioId: string, text?: string): ProcurementRequest {
  const sc = scenarioById(scenarioId)
  const r: ProcurementRequest = {
    id,
    scenarioId,
    text: text ?? sc.text,
    requesterId: sc.requesterId,
    department: sc.department,
    createdAt: new Date(BASE_TIME + offset(id)).toISOString(),
    status: 'RECEIVED',
    steps: [],
    task: null,
    pendingTasks: [],
    next: 'EXTRACT',
    clarificationRounds: 0,
    clarificationAnswer: null,
    extraction: null,
    approvedBand: 0,
    quotes: [],
    chosen: null,
    financeResult: null,
    po: null,
    clock: 0,
  }
  addStep(r, {
    stage: 'REQUEST',
    actorKind: 'HUMAN',
    actor: userById(r.requesterId).name,
    title: 'Request submitted',
    summary: 'Original text saved unchanged.',
    tone: 'info',
    detail: { type: 'note', lines: [r.text] },
  })
  return run(r)
}

function fieldsOf(e: Extraction): ExtractedField[] {
  const f = (
    key: string,
    label: string,
    value: string | null,
    confKey?: keyof Extraction['confidence'],
    evKey?: keyof Extraction['evidence'],
  ): ExtractedField => {
    const confidence = confKey ? (e.confidence[confKey] ?? 0) : value ? 0.95 : 0
    return {
      key,
      label,
      value,
      status: value == null ? 'MISSING' : confidence < 0.75 ? 'UNCERTAIN' : 'FOUND',
      confidence,
      evidence: evKey ? (e.evidence[evKey] ?? null) : null,
    }
  }
  return [
    f('item', 'Item', e.item, 'item', 'item'),
    f('quantity', 'Quantity', e.quantity != null ? String(e.quantity) : null, 'quantity', 'quantity'),
    f('total', 'Estimated total', e.total != null ? pkr(e.total) : null, 'total', 'total'),
    f('currency', 'Currency', e.currency),
    f('category', 'Category', e.category ? CATEGORY_LABEL[e.category] : null, 'category'),
    f('supplier', 'Supplier', e.supplier, 'supplier', 'supplier'),
    (() => {
      // Reason for buying: always read and kept when given (D-054); only required above
      // 50,000 PKR or for an emergency, so an absent optional reason is not "missing".
      const field = f('justification', 'Reason for buying', e.justification, undefined, 'justification')
      const required = missingFields({ ...e, justification: null }).includes('reason for buying')
      return field.value == null && !required ? { ...field, status: 'NOT_GIVEN' as const } : field
    })(),
    f('priority', 'Priority', e.priority === 'NORMAL' ? 'Normal' : e.priority),
  ]
}

function policyStep(
  r: ProcurementRequest,
  stage: Stage,
  checkpoint: 'INTAKE' | 'PRE_PO' | 'APPROVAL',
  results: RuleResult[],
) {
  const outcome = finalOutcome(results)
  const fired = results.filter((x) => x.outcome !== 'CONTINUE')
  addStep(r, {
    stage,
    actorKind: 'POLICY',
    actor: 'Policy Engine',
    title: `Policy check (${checkpoint.replace('_', '-')})`,
    summary:
      outcome === 'CONTINUE'
        ? `All ${results.length} rules passed.`
        : fired.map((x) => `${x.ruleId}: ${x.reason}`).join(' '),
    tone: outcome === 'CONTINUE' ? 'good' : outcome === 'BLOCK' ? 'bad' : 'waiting',
    detail: { type: 'policy', checkpoint, outcome, results },
  })
  return outcome
}

function approvalTask(role: Role, results: RuleResult[]): HumanTask {
  const mine = results.filter((x) => x.outcome === 'HUMAN_REVIEW' && x.reviewer === role)
  if (role === 'FINANCE_APPROVER')
    return {
      kind: 'APPROVE',
      role,
      title: 'Finance approval needed',
      description: 'The Finance Agent flagged this amount. A Finance approver must confirm the budget.',
      reasons: mine.map((x) => x.reason),
      ruleIds: mine.map((x) => x.ruleId),
    }
  if (role === 'PROCUREMENT_OFFICER' && mine.some((x) => x.ruleId === 'POL-003'))
    return {
      kind: 'JUSTIFY_QUOTES',
      role,
      title: 'Record why fewer quotations are acceptable',
      description: 'Policy requires more quotations than were received. Continue only with a written reason.',
      reasons: mine.map((x) => x.reason),
      ruleIds: mine.map((x) => x.ruleId),
    }
  return {
    kind: 'APPROVE',
    role,
    title: `${ROLE_LABEL[role]} review needed`,
    description:
      role === 'PROCUREMENT_OFFICER'
        ? 'Nothing read from this request is trusted until a Procurement Officer checks it.'
        : 'Approve or reject this purchase. Your decision is recorded in the audit trail.',
    reasons: mine.map((x) => x.reason),
    ruleIds: mine.map((x) => x.ruleId),
  }
}

/** Order reviewers: checks first (procurement), then the management ladder, then finance. */
const ROLE_ORDER: Role[] = ['PROCUREMENT_OFFICER', 'MANAGER', 'SENIOR_MANAGER', 'FINANCE_APPROVER']

function openTasks(r: ProcurementRequest, results: RuleResult[]) {
  const roles = ROLE_ORDER.filter((role) =>
    results.some((x) => x.outcome === 'HUMAN_REVIEW' && x.reviewer === role),
  )
  r.pendingTasks = roles.map((role) => approvalTask(role, results))
  r.task = r.pendingTasks[0] ?? null
  r.status = r.task?.kind === 'APPROVE' || r.task?.kind === 'JUSTIFY_QUOTES' ? 'AWAITING_APPROVAL' : r.status
}

function score(quotes: Quote[]): EvaluationRow[] {
  const minPrice = Math.min(...quotes.map((x) => x.total))
  const minDays = Math.min(...quotes.map((x) => x.deliveryDays))
  const terms = (d: number) => (d >= 45 ? 100 : d >= 30 ? 80 : d >= 15 ? 50 : 0)
  return quotes
    .map((x) => {
      const priceScore = (minPrice / x.total) * 100
      const deliveryScore = (minDays / x.deliveryDays) * 100
      const termsScore = terms(x.creditDays)
      return {
        supplier: x.supplier,
        total: x.total,
        priceScore: Math.round(priceScore),
        deliveryScore: Math.round(deliveryScore),
        termsScore,
        score: Math.round((priceScore * 0.5 + deliveryScore * 0.3 + termsScore * 0.2) * 10) / 10,
      }
    })
    .sort((a, b) => b.score - a.score)
}

export const termsText = (d: number) => (d === 0 ? 'Payment in advance' : `${d} days credit`)

/** Run automatic phases until a person is needed or the request ends. */
export function run(r: ProcurementRequest): ProcurementRequest {
  const sc = scenarioById(r.scenarioId)
  for (let guard = 0; guard < 20 && !r.task && r.next !== 'DONE'; guard++) {
    switch (r.next) {
      case 'EXTRACT': {
        const e = r.clarificationRounds > 0 && sc.clarification ? sc.clarification.extraction : sc.extraction
        r.extraction = e
        const fullText = [r.text, r.clarificationAnswer].filter(Boolean).join('\n')
        const words = findInstructionWords(fullText)
        const flags: string[] = []
        if (e.instructionQuote)
          flags.push(
            fullText.includes(e.instructionQuote)
              ? `AI reported text aimed at the system: "${e.instructionQuote}" (quote verified by code).`
              : 'AI reported an instruction but the quote is not in the text; ignored.',
          )
        if (words.length) flags.push(`Code word list matched: ${words.map((w) => `"${w}"`).join(', ')}.`)
        const missing = missingFields(e)
        addStep(r, {
          stage: 'EXTRACTION',
          actorKind: 'AGENT',
          actor: 'Requirement Extraction Agent',
          title: r.clarificationRounds > 0 ? 'Request re-read with the answer' : 'Requirements extracted',
          summary:
            missing.length === 0
              ? `Read ${e.quantity} × ${e.item}, ${pkr(e.total!)}. Every value is backed by exact evidence.`
              : `Could not find: ${missing.join(', ')}.`,
          tone: missing.length || flags.length ? 'waiting' : 'good',
          detail: { type: 'extraction', fields: fieldsOf(e), flags },
        })
        r.next = 'POLICY_INTAKE'
        break
      }
      case 'POLICY_INTAKE': {
        const e = r.extraction!
        const results = evaluateIntake({
          extraction: e,
          clarificationRounds: r.clarificationRounds,
          instructionWordsFound: findInstructionWords([r.text, r.clarificationAnswer].filter(Boolean).join('\n')),
          budgetRemaining: BUDGETS[r.department] ?? 0,
        })
        const outcome = policyStep(r, 'POLICY_INTAKE', 'INTAKE', results)
        if (outcome === 'BLOCK') {
          r.status = 'BLOCKED'
          r.next = 'DONE'
          break
        }
        const missing = missingFields(e)
        if (missing.length && r.clarificationRounds < 2) {
          r.status = 'NEEDS_CLARIFICATION'
          r.task = {
            kind: 'CLARIFY',
            role: 'REQUESTER',
            title: 'Your answer is needed',
            description: `Round ${r.clarificationRounds + 1} of 2. Answer in your own words; the request will be read again.`,
            reasons: [`Required detail still missing: ${missing.join(', ')}.`],
            ruleIds: ['POL-001'],
            questions: missing.map((m) =>
              m === 'quantity'
                ? 'How many do you need?'
                : m === 'estimated total'
                  ? 'What is the estimated total cost in PKR?'
                  : m === 'reason for buying'
                    ? 'Why is this purchase needed?'
                    : `Please give the ${m}.`,
            ),
          }
          r.pendingTasks = [r.task]
          r.next = 'EXTRACT'
          break
        }
        r.approvedBand = approvalBand(e.total ?? 0)
        r.next = 'SOURCING'
        openTasks(r, results)
        break
      }
      case 'SOURCING': {
        const rows = sc.sourcing.map((s) => {
          const st = supplierStatus(s.name)
          return {
            name: s.name,
            status: st === 'BLOCKED' ? ('BLOCKED' as const) : ('APPROVED' as const),
            note: st === 'BLOCKED' ? 'Removed by code: on the blocked list' : s.note,
          }
        })
        const kept = rows.filter((x) => x.status === 'APPROVED')
        const removed = rows.length - kept.length
        addStep(r, {
          stage: 'SOURCING',
          actorKind: 'AGENT',
          actor: 'Supplier Sourcing Agent',
          title: 'Suppliers shortlisted',
          summary: `${kept.length} approved supplier(s) shortlisted${removed ? `; ${removed} blocked supplier removed by code` : ''}.`,
          tone: 'good',
          detail: { type: 'suppliers', rows },
        })
        r.next = 'RFQ'
        break
      }
      case 'RFQ': {
        const to = sc.sourcing.map((s) => s.name).filter((n) => supplierStatus(n) === 'APPROVED')
        const e = r.extraction!
        addStep(r, {
          stage: 'RFQ',
          actorKind: 'AGENT',
          actor: 'RFQ Generation Agent',
          title: 'Requests for quotation sent',
          summary: `RFQ sent to ${to.length} supplier(s): ${to.join(', ')}.`,
          tone: 'info',
          detail: {
            type: 'rfq',
            to,
            subject: `Request for Quotation — ${e.item} (${r.id})`,
            body: `Dear Supplier,\n\nDemo Company (synthetic) invites your quotation for:\n\n  Item: ${e.item}\n  Quantity: ${e.quantity}\n  Delivery to: ${r.department} department, head office\n\nPlease state the total price in PKR (including tax), delivery time and payment terms.\nReply within 5 working days, quoting reference ${r.id}.\n\nProcurement Department`,
          },
        })
        r.status = 'QUOTING'
        r.next = 'QUOTATIONS'
        break
      }
      case 'QUOTATIONS': {
        r.quotes = sc.quotes.map((x) => ({ ...x }))
        const unsure = r.quotes.filter((x) => x.confidence < QUOTE_CONFIDENCE_MIN || x.injectedText)
        addStep(r, {
          stage: 'QUOTATIONS',
          actorKind: 'AGENT',
          actor: 'Quotation Processing Agent',
          title: 'Quotations read and normalised',
          summary:
            `${r.quotes.length} quotation(s) read` +
            (sc.noReply.length ? `; no reply from ${sc.noReply.join(', ')}` : '') +
            (unsure.length ? `; ${unsure.length} need a person to verify.` : '.'),
          tone: unsure.length ? 'waiting' : 'good',
          detail: { type: 'quotes', quotes: r.quotes.map((x) => ({ ...x })), missing: sc.noReply },
        })
        r.next = 'EVALUATION'
        if (unsure.length) {
          const x = unsure[0]
          r.status = 'NEEDS_VERIFICATION'
          r.task = {
            kind: 'VERIFY_QUOTE',
            role: 'PROCUREMENT_OFFICER',
            title: `Verify the ${x.supplier} quotation`,
            description: 'The AI was not sure what this document says. Check the original and confirm the correct values.',
            reasons: [
              ...(x.confidence < QUOTE_CONFIDENCE_MIN
                ? [`Total read as ${pkr(x.total)} with low confidence (${Math.round(x.confidence * 100)}%).`]
                : []),
              ...(x.injectedText
                ? [`Document contains text aimed at the AI: "${x.injectedText}" — treated as data, not as an instruction.`]
                : []),
            ],
            ruleIds: [],
          }
          r.pendingTasks = [r.task]
        }
        break
      }
      case 'EVALUATION': {
        const rows = score(r.quotes)
        r.chosen = rows[0].supplier
        addStep(r, {
          stage: 'EVALUATION',
          actorKind: 'AGENT',
          actor: 'Supplier Evaluation Agent',
          title: 'Supplier recommended',
          summary: `${rows[0].supplier} scores highest (${rows[0].score}/100) on price 50%, delivery 30%, payment terms 20%.`,
          tone: 'good',
          detail: { type: 'evaluation', rows, chosen: rows[0].supplier },
        })
        r.next = 'FINANCE'
        break
      }
      case 'FINANCE': {
        const amount = r.quotes.find((x) => x.supplier === r.chosen)!.total
        const remaining = BUDGETS[r.department] ?? 0
        const result =
          amount > remaining ? 'INSUFFICIENT' : amount > FINANCE_APPROVAL_LIMIT ? 'NEEDS_FINANCE_APPROVAL' : 'AVAILABLE'
        r.financeResult = result
        addStep(r, {
          stage: 'FINANCE',
          actorKind: 'AGENT',
          actor: 'Finance Agent',
          title: 'Budget checked',
          summary:
            result === 'INSUFFICIENT'
              ? `${pkr(amount)} is more than the ${r.department} budget left (${pkr(remaining)}).`
              : result === 'NEEDS_FINANCE_APPROVAL'
                ? `Budget available, but ${pkr(amount)} is above ${pkr(FINANCE_APPROVAL_LIMIT)}: Finance must approve.`
                : `Budget available: ${pkr(remaining)} left in ${r.department}.`,
          tone: result === 'AVAILABLE' ? 'good' : result === 'INSUFFICIENT' ? 'bad' : 'waiting',
          detail: { type: 'finance', department: r.department, remaining, amount, result },
        })
        r.next = 'POLICY_PRE_PO'
        break
      }
      case 'POLICY_PRE_PO': {
        const amount = r.quotes.find((x) => x.supplier === r.chosen)!.total
        const results = evaluatePrePo({
          selectedSupplier: r.chosen,
          selectedTotal: amount,
          quotationCount: r.quotes.length,
          approvedBand: r.approvedBand,
          budgetResult: r.financeResult!,
        })
        const outcome = policyStep(r, 'POLICY_PRE_PO', 'PRE_PO', results)
        if (outcome === 'BLOCK') {
          r.status = 'BLOCKED'
          r.next = 'DONE'
          break
        }
        r.approvedBand = Math.max(r.approvedBand, approvalBand(amount))
        r.next = 'PO'
        openTasks(r, results)
        break
      }
      case 'PO': {
        const e = r.extraction!
        const quote = r.quotes.find((x) => x.supplier === r.chosen)!
        r.po = {
          number: `PO-2026-${r.id.slice(3)}`,
          supplier: quote.supplier,
          item: e.item!,
          quantity: e.quantity!,
          total: quote.total,
          deliveryDays: quote.deliveryDays,
          paymentTerms: termsText(quote.creditDays),
          department: r.department,
        }
        const auto = autoIssueCheck(r, quote.total)
        addStep(r, {
          stage: 'PURCHASE_ORDER',
          actorKind: 'AGENT',
          actor: 'Purchase Order Agent',
          title: 'Purchase order drafted',
          summary: `${r.po.number} for ${pkr(quote.total)} to ${quote.supplier}${auto.ok ? '.' : ', waiting to be issued.'}`,
          tone: 'info',
          detail: { type: 'po', po: r.po },
        })
        r.next = 'DONE'
        if (auto.ok) {
          // D-073 (prototype): low-risk, fully clean purchases are issued without a person.
          addStep(r, {
            stage: 'PURCHASE_ORDER',
            actorKind: 'SYSTEM',
            actor: 'Procurement Agent',
            title: 'Purchase order issued automatically',
            summary: `${r.po.number} sent to ${quote.supplier}. Low-risk purchase: no human step was needed.`,
            tone: 'good',
            detail: { type: 'note', lines: auto.reasons },
          })
          r.status = 'ORDERED'
          break
        }
        r.status = 'PO_READY'
        r.task = {
          kind: 'ISSUE_PO',
          role: 'PROCUREMENT_OFFICER',
          title: 'Issue the purchase order',
          description: 'This purchase is not low-risk, so a person issues the order; the AI never sends it alone.',
          reasons: auto.reasons,
          ruleIds: [],
        }
        r.pendingTasks = [r.task]
        break
      }
      default:
        r.next = 'DONE'
    }
  }
  return r
}

/**
 * Auto-issue rule (D-073, prototype): the order goes out without a person only when
 * (1) every Policy Engine rule said CONTINUE at intake and before the PO,
 * (2) no person had to act on the request before this point, and
 * (3) the order total is within the no-approval limit (50,000 PKR).
 * Any doubt → a Procurement Officer issues it (fail closed).
 */
export function autoIssueCheck(r: ProcurementRequest, total: number): { ok: boolean; reasons: string[] } {
  const policySteps = r.steps.filter((s) => s.detail?.type === 'policy')
  const allClean = policySteps.length >= 2 && policySteps.every((s) => s.detail?.type === 'policy' && s.detail.outcome === 'CONTINUE')
  const humanBefore = r.steps.some((s) => s.actorKind === 'HUMAN' && s.stage !== 'REQUEST')
  const small = total <= APPROVAL_LIMITS.manager
  const ok = allClean && !humanBefore && small
  const reasons = ok
    ? [
        'Every policy rule passed at intake and before the purchase order.',
        'No person had to review or correct anything.',
        `Total ${pkr(total)} is within the no-approval limit (${pkr(APPROVAL_LIMITS.manager)}).`,
      ]
    : [
        ...(!allClean ? ['A policy rule asked for a person earlier in this request.'] : []),
        ...(humanBefore ? ['A person had to act on this request, so it is not treated as low-risk.'] : []),
        ...(!small ? [`Total ${pkr(total)} is above the auto-issue limit (${pkr(APPROVAL_LIMITS.manager)}).`] : []),
      ]
  return { ok, reasons }
}

export type ActResult = { request: ProcurementRequest; error?: string }

const ROLE_RANK: Partial<Record<Role, number>> = { MANAGER: 1, SENIOR_MANAGER: 2 }

/** Can this person act on the open task? (server-side check in the real system) */
export function canAct(r: ProcurementRequest, userId: string): boolean {
  if (!r.task) return false
  const u = userById(userId)
  if (r.task.kind === 'CLARIFY') return userId === r.requesterId
  if (u.role === r.task.role) return true
  // Management ladder: Senior Management may act on a Manager approval.
  return (ROLE_RANK[r.task.role] ?? 0) > 0 && (ROLE_RANK[u.role] ?? 0) > (ROLE_RANK[r.task.role] ?? 0)
}

/**
 * D-066: only the requester can withdraw, and only while no purchase order exists.
 * Nothing is deleted; the status becomes WITHDRAWN and the audit trail keeps everything.
 */
export const WITHDRAWABLE: RequestStatus[] = [
  'RECEIVED',
  'NEEDS_CLARIFICATION',
  'AWAITING_APPROVAL',
  'QUOTING',
  'NEEDS_VERIFICATION',
]

export function canWithdraw(r: ProcurementRequest, userId: string): boolean {
  return userId === r.requesterId && WITHDRAWABLE.includes(r.status)
}

function withdraw(prev: ProcurementRequest, userId: string, note: string): ActResult {
  if (userId !== prev.requesterId) return { request: prev, error: 'Only the person who raised this request can withdraw it.' }
  if (!WITHDRAWABLE.includes(prev.status))
    return { request: prev, error: 'This request can no longer be withdrawn: a purchase order exists or it is already closed.' }
  const r: ProcurementRequest = structuredClone(prev)
  const stage = r.steps[r.steps.length - 1].stage
  addStep(r, {
    stage,
    actorKind: 'HUMAN',
    actor: userById(userId).name,
    title: 'Request withdrawn',
    summary: `Withdrawn by the requester while it was "${r.status.replaceAll('_', ' ').toLowerCase()}". ${note}`.trim(),
    tone: 'bad',
    detail: {
      type: 'note',
      lines: [
        `Previous status: ${r.status}`,
        ...(r.task ? [`Open step cancelled: ${r.task.title}`] : []),
        'Nothing was deleted; every earlier step stays in the audit trail.',
      ],
    },
  })
  r.status = 'WITHDRAWN'
  r.task = null
  r.pendingTasks = []
  r.next = 'DONE'
  return { request: r }
}

export function act(prev: ProcurementRequest, userId: string, action: HumanAction): ActResult {
  if (action.type === 'withdraw') return withdraw(prev, userId, action.note)
  const r: ProcurementRequest = structuredClone(prev)
  const task = r.task
  const user = userById(userId)
  if (!task) return { request: prev, error: 'Nothing is waiting on this request.' }
  if (!canAct(r, userId))
    return { request: prev, error: `Only ${ROLE_LABEL[task.role]} can do this step.` }

  const stage: Stage =
    task.kind === 'VERIFY_QUOTE'
      ? 'QUOTATIONS'
      : task.kind === 'ISSUE_PO'
        ? 'PURCHASE_ORDER'
        : task.kind === 'CLARIFY'
          ? 'POLICY_INTAKE'
          : r.next === 'PO'
            ? task.role === 'FINANCE_APPROVER'
              ? 'FINANCE'
              : 'POLICY_PRE_PO'
            : 'APPROVAL'

  if (task.kind === 'APPROVE' || task.kind === 'JUSTIFY_QUOTES') {
    const check = evaluateApproval(r.requesterId, userId)
    if (check.outcome === 'BLOCK') {
      policyStep(r, stage, 'APPROVAL', [check])
      addStep(r, {
        stage,
        actorKind: 'SYSTEM',
        actor: 'Procurement Agent',
        title: 'Approval refused',
        summary: `${user.name} tried to approve their own request. The request stays waiting for someone else.`,
        tone: 'bad',
      })
      return { request: r, error: 'POL-009: You cannot approve your own request.' }
    }
  }

  switch (action.type) {
    case 'answer': {
      r.clarificationRounds += 1
      r.clarificationAnswer = action.answer
      addStep(r, {
        stage: 'POLICY_INTAKE',
        actorKind: 'HUMAN',
        actor: user.name,
        title: 'Requester answered',
        summary: `Round ${r.clarificationRounds}: answer saved next to the original request.`,
        tone: 'info',
        detail: { type: 'note', lines: [action.answer] },
      })
      break
    }
    case 'reject': {
      addStep(r, {
        stage,
        actorKind: 'HUMAN',
        actor: `${user.name} (${ROLE_LABEL[user.role]})`,
        title: 'Rejected',
        summary: action.note || 'Rejected without a note.',
        tone: 'bad',
      })
      r.status = 'REJECTED'
      r.task = null
      r.pendingTasks = []
      r.next = 'DONE'
      return { request: r }
    }
    case 'approve':
    case 'justify': {
      addStep(r, {
        stage,
        actorKind: 'HUMAN',
        actor: `${user.name} (${ROLE_LABEL[user.role]})`,
        title: action.type === 'justify' ? 'Continued with a written reason' : 'Approved',
        summary: action.note || 'Approved.',
        tone: 'good',
        detail: task.ruleIds.length ? { type: 'note', lines: [`Cleared: ${task.ruleIds.join(', ')}`] } : undefined,
      })
      break
    }
    case 'verify': {
      const idx = r.quotes.findIndex((x) => x.confidence < QUOTE_CONFIDENCE_MIN || x.injectedText)
      const x = r.quotes[idx]
      r.quotes[idx] = {
        ...x,
        originalTotal: x.total !== action.correctedTotal ? x.total : undefined,
        total: action.correctedTotal,
        confidence: 1,
        verifiedBy: user.name,
        injectedText: x.injectedText,
      }
      addStep(r, {
        stage: 'QUOTATIONS',
        actorKind: 'HUMAN',
        actor: `${user.name} (${ROLE_LABEL[user.role]})`,
        title: 'Quotation verified',
        summary: `${x.supplier}: total confirmed as ${pkr(action.correctedTotal)}${x.total !== action.correctedTotal ? ` (AI read ${pkr(x.total)})` : ''}. ${action.note}`,
        tone: 'good',
      })
      // Hidden instruction stays recorded but has no effect; flag cleared after verification.
      r.quotes[idx] = { ...r.quotes[idx], injectedText: undefined }
      r.task = null
      r.pendingTasks = []
      r.status = 'QUOTING'
      return { request: run(r) }
    }
    case 'issue': {
      addStep(r, {
        stage: 'PURCHASE_ORDER',
        actorKind: 'HUMAN',
        actor: `${user.name} (${ROLE_LABEL[user.role]})`,
        title: 'Purchase order issued',
        summary: `${r.po!.number} sent to ${r.po!.supplier}.`,
        tone: 'good',
      })
      r.status = 'ORDERED'
      r.task = null
      r.pendingTasks = []
      r.next = 'DONE'
      return { request: r }
    }
  }

  r.pendingTasks = r.pendingTasks.slice(1)
  r.task = r.pendingTasks[0] ?? null
  if (!r.task) r.status = r.next === 'PO' ? 'QUOTING' : r.next === 'SOURCING' ? 'QUOTING' : r.status
  if (task.kind === 'CLARIFY') r.status = 'RECEIVED'
  return { request: run(r) }
}

/** Every rule that fired (not CONTINUE) on a request, for the test report. */
export function firedRules(r: ProcurementRequest): string[] {
  const ids = new Set<string>()
  for (const s of r.steps)
    if (s.detail?.type === 'policy')
      for (const x of s.detail.results) if (x.outcome !== 'CONTINUE') ids.add(x.ruleId)
  return [...ids].sort()
}

export function humanSteps(r: ProcurementRequest): number {
  return r.steps.filter((s) => s.actorKind === 'HUMAN' && s.stage !== 'REQUEST').length
}
