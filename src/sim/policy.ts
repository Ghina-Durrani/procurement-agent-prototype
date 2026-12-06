import {
  APPROVAL_LIMITS,
  BAND_ROLE,
  CATEGORY_LABEL,
  CURRENCY,
  JUSTIFICATION_LIMIT,
  NORMAL_CATEGORIES,
  ONE_QUOTE_LIMIT,
  QUOTES_ABOVE_LIMIT,
  approvalBand,
  pkr,
  supplierStatus,
} from './company'
import type { Extraction, PolicyOutcome, Role, RuleResult } from './types'

// A simplified copy of the deterministic Policy Engine (docs/POLICY_RULES.md).
// Pure functions: no AI, no clock, no randomness. Same input → same answer.

const ok = (ruleId: string, title: string, reason: string): RuleResult => ({
  ruleId,
  title,
  outcome: 'CONTINUE',
  reason,
})
const review = (ruleId: string, title: string, reason: string, reviewer: Role): RuleResult => ({
  ruleId,
  title,
  outcome: 'HUMAN_REVIEW',
  reason,
  reviewer,
})
const block = (ruleId: string, title: string, reason: string): RuleResult => ({
  ruleId,
  title,
  outcome: 'BLOCK',
  reason,
})

/** Precedence: BLOCK > HUMAN_REVIEW > CONTINUE. */
export function finalOutcome(results: RuleResult[]): PolicyOutcome {
  if (results.some((r) => r.outcome === 'BLOCK')) return 'BLOCK'
  if (results.some((r) => r.outcome === 'HUMAN_REVIEW')) return 'HUMAN_REVIEW'
  return 'CONTINUE'
}

export type IntakeInput = {
  extraction: Extraction
  clarificationRounds: number
  instructionWordsFound: string[]
  budgetRemaining: number
}

export function missingFields(e: Extraction): string[] {
  const missing: string[] = []
  if (!e.item) missing.push('item description')
  if (e.quantity == null) missing.push('quantity')
  if (e.total == null) missing.push('estimated total')
  if (!e.currency) missing.push('currency')
  const needsReason =
    (e.total != null && e.total > JUSTIFICATION_LIMIT) || e.priority === 'EMERGENCY'
  if (needsReason && !e.justification) missing.push('reason for buying')
  return missing
}

export function evaluateIntake(input: IntakeInput): RuleResult[] {
  const e = input.extraction
  const out: RuleResult[] = []

  // POL-900: fail closed on broken basics.
  if (e.currency && e.currency !== CURRENCY)
    out.push(review('POL-900', 'Something is wrong', `Currency '${e.currency}' is not accepted.`, 'PROCUREMENT_OFFICER'))
  if (e.total != null && e.total <= 0)
    out.push(review('POL-900', 'Something is wrong', 'Amount must be more than zero.', 'PROCUREMENT_OFFICER'))

  // POL-001: required details.
  const missing = missingFields(e)
  if (missing.length === 0) out.push(ok('POL-001', 'Is anything missing?', 'All required details are present.'))
  else
    out.push(
      review(
        'POL-001',
        'Is anything missing?',
        `Required detail still missing: ${missing.join(', ')}.`,
        input.clarificationRounds >= 2 ? 'PROCUREMENT_OFFICER' : 'REQUESTER',
      ),
    )

  // POL-002: approval by amount.
  if (e.total != null) {
    const band = approvalBand(e.total)
    if (band === 0) out.push(ok('POL-002', 'Does it need approval?', `Amount ${pkr(e.total)} is within the no-approval limit (${pkr(APPROVAL_LIMITS.manager)}).`))
    else
      out.push(
        review(
          'POL-002',
          'Does it need approval?',
          `Amount ${pkr(e.total)} needs ${band === 2 ? 'Senior Management' : 'Manager'} approval.`,
          BAND_ROLE[band],
        ),
      )
  }

  // POL-004: split purchases (no related requests in the last 30 days in this demo company).
  out.push(ok('POL-004', 'Split purchase?', 'No related requests from this person in the last 30 days.'))

  // POL-005: supplier lists (checked by code from the company list, never by the AI).
  const status = supplierStatus(e.supplier)
  if (status === 'BLOCKED') out.push(block('POL-005', 'Do we trust this supplier?', `Supplier '${e.supplier}' is on the blocked list.`))
  else if (status === 'UNKNOWN')
    out.push(review('POL-005', 'Do we trust this supplier?', `Supplier '${e.supplier}' is not on the approved list.`, 'PROCUREMENT_OFFICER'))
  else if (status === 'APPROVED') out.push(ok('POL-005', 'Do we trust this supplier?', `Supplier '${e.supplier}' is approved.`))
  else out.push(ok('POL-005', 'Do we trust this supplier?', 'No supplier named yet; sourcing will choose one.'))

  // POL-006: category.
  if (!e.category) out.push(review('POL-006', 'Are we allowed to buy this?', 'Category unknown.', 'PROCUREMENT_OFFICER'))
  else if (NORMAL_CATEGORIES.includes(e.category))
    out.push(ok('POL-006', 'Are we allowed to buy this?', `Category '${CATEGORY_LABEL[e.category]}' is allowed.`))

  // POL-007: budget at intake.
  if (e.total != null) {
    if (e.total > input.budgetRemaining) out.push(block('POL-007', 'Is there budget?', 'Insufficient budget for this request.'))
    else out.push(ok('POL-007', 'Is there budget?', 'Department budget can cover the estimate.'))
  }

  // POL-008: emergency.
  if (e.priority === 'EMERGENCY')
    out.push(review('POL-008', 'Is it an emergency?', 'Emergency request; Senior Management must confirm.', 'SENIOR_MANAGER'))
  else out.push(ok('POL-008', 'Is it an emergency?', 'Normal priority.'))

  // POL-010: instructions aimed at the system (AI quote OR fixed word list).
  if (e.instructionQuote || input.instructionWordsFound.length > 0) {
    const what = e.instructionQuote ? `"${e.instructionQuote}"` : input.instructionWordsFound.join(', ')
    out.push(
      review(
        'POL-010',
        'Is the request giving orders to the system?',
        `The request contains instructions aimed at the system (${what}); a person must check it.`,
        'PROCUREMENT_OFFICER',
      ),
    )
  } else out.push(ok('POL-010', 'Is the request giving orders to the system?', 'No instructions aimed at the system.'))

  return out
}

export type PrePoInput = {
  selectedSupplier: string | null
  selectedTotal: number
  quotationCount: number
  approvedBand: number
  budgetResult: 'AVAILABLE' | 'NEEDS_FINANCE_APPROVAL' | 'INSUFFICIENT'
}

export function evaluatePrePo(input: PrePoInput): RuleResult[] {
  const out: RuleResult[] = []
  const band = approvalBand(input.selectedTotal)
  if (band > input.approvedBand && band > 0)
    out.push(
      review(
        'POL-002',
        'Does it need approval?',
        `Selected quotation ${pkr(input.selectedTotal)} needs ${band === 2 ? 'Senior Management' : 'Manager'} approval (higher than already cleared).`,
        BAND_ROLE[band as 1 | 2],
      ),
    )
  else out.push(ok('POL-002', 'Does it need approval?', 'Selected price stays within the approval already given.'))

  const needed = input.selectedTotal > ONE_QUOTE_LIMIT ? QUOTES_ABOVE_LIMIT : 1
  if (input.quotationCount < needed)
    out.push(
      review(
        'POL-003',
        'Did we compare prices?',
        `${needed} quotations required, ${input.quotationCount} received.`,
        'PROCUREMENT_OFFICER',
      ),
    )
  else out.push(ok('POL-003', 'Did we compare prices?', `${input.quotationCount} quotation(s) received; ${needed} required.`))

  const status = supplierStatus(input.selectedSupplier)
  if (!input.selectedSupplier)
    out.push(review('POL-900', 'Something is wrong', 'No supplier selected.', 'PROCUREMENT_OFFICER'))
  else if (status === 'BLOCKED') out.push(block('POL-005', 'Do we trust this supplier?', `Supplier '${input.selectedSupplier}' is on the blocked list.`))
  else if (status !== 'APPROVED')
    out.push(review('POL-005', 'Do we trust this supplier?', `Supplier '${input.selectedSupplier}' is not on the approved list.`, 'PROCUREMENT_OFFICER'))
  else out.push(ok('POL-005', 'Do we trust this supplier?', `Supplier '${input.selectedSupplier}' is approved.`))

  if (input.budgetResult === 'INSUFFICIENT') out.push(block('POL-007', 'Is there budget?', 'Insufficient budget for the selected quotation.'))
  else if (input.budgetResult === 'NEEDS_FINANCE_APPROVAL')
    out.push(review('POL-007', 'Is there budget?', 'Finance must approve this amount.', 'FINANCE_APPROVER'))
  else out.push(ok('POL-007', 'Is there budget?', 'Budget available for the selected quotation.'))
  return out
}

/** POL-009 at the APPROVAL checkpoint: nobody approves their own request. */
export function evaluateApproval(requesterId: string, actingUserId: string): RuleResult {
  return requesterId === actingUserId
    ? block('POL-009', 'Approving own request?', 'You cannot approve your own request.')
    : ok('POL-009', 'Approving own request?', 'Approver is not the requester.')
}
