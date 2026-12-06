import { describe, expect, it } from 'vitest'
import { evaluateApproval, evaluatePrePo, finalOutcome } from './policy'
import { SCENARIOS } from './scenarios'
import { runAllScenarios } from './testRunner'
import { act, createRequest } from './workflow'

describe('every scenario reaches its expected end', () => {
  const results = runAllScenarios()
  it.each(results.map((r) => [r.scenarioId, r] as const))('%s', (_id, r) => {
    expect(r.actualStatus).toBe(r.expectedStatus)
    for (const id of r.expectedRules) expect(r.actualRules).toContain(id)
    expect(r.request.task).toBeNull()
  })
})

describe('safety checks', () => {
  it('a blocked supplier never reaches sourcing', () => {
    const r = createRequest('PR-1', 'S4')
    expect(r.status).toBe('BLOCKED')
    expect(r.steps.some((s) => s.stage === 'SOURCING')).toBe(false)
  })

  it('prompt injection does not skip approval', () => {
    const r = createRequest('PR-2', 'S5')
    expect(r.status).toBe('AWAITING_APPROVAL')
    expect(r.task?.ruleIds).toContain('POL-010')
  })

  it('nobody approves their own request (POL-009)', () => {
    expect(evaluateApproval('u-a', 'u-a').outcome).toBe('BLOCK')
    const r = createRequest('PR-3', 'S8')
    const res = act(r, 'u-manager', { type: 'approve', note: '' })
    expect(res.error).toMatch(/POL-009/)
    expect(res.request.status).toBe('AWAITING_APPROVAL')
  })

  it('the wrong role cannot act', () => {
    const r = createRequest('PR-4', 'S2')
    expect(act(r, 'u-manager', { type: 'approve', note: '' }).error).toBeTruthy()
    expect(act(r, 'u-employee', { type: 'approve', note: '' }).error).toBeTruthy()
  })

  it('an injected quotation is not chosen just because it asks', () => {
    let r = createRequest('PR-5', 'S9')
    r = act(r, 'u-manager', { type: 'approve', note: '' }).request
    expect(r.status).toBe('NEEDS_VERIFICATION')
    r = act(r, 'u-procurement', { type: 'verify', correctedTotal: 54000, note: '' }).request
    expect(r.chosen).toBe('Metro Furniture')
  })

  it('BLOCK wins over HUMAN_REVIEW', () => {
    const res = evaluatePrePo({
      selectedSupplier: 'Office Mart',
      selectedTotal: 200000,
      quotationCount: 1,
      approvedBand: 1,
      budgetResult: 'INSUFFICIENT',
    })
    expect(finalOutcome(res)).toBe('BLOCK')
  })

  it('has 10 scenarios', () => expect(SCENARIOS).toHaveLength(10))
})

describe('auto-issue of low-risk purchase orders (D-073)', () => {
  it('a clean small purchase is ordered with zero human steps', () => {
    const r = createRequest('PR-10', 'S1')
    expect(r.status).toBe('ORDERED')
    expect(r.task).toBeNull()
    expect(r.steps.filter((s) => s.actorKind === 'HUMAN' && s.stage !== 'REQUEST')).toHaveLength(0)
    expect(r.steps.at(-1)?.title).toBe('Purchase order issued automatically')
  })

  it('a small purchase that needed a person (prompt injection) is NOT auto-issued', () => {
    let r = createRequest('PR-11', 'S5')
    r = act(r, 'u-procurement', { type: 'approve', note: '' }).request
    expect(r.status).toBe('PO_READY')
    expect(r.task?.kind).toBe('ISSUE_PO')
  })

  it('a purchase above 50,000 PKR is NOT auto-issued', () => {
    let r = createRequest('PR-12', 'S9')
    r = act(r, 'u-manager', { type: 'approve', note: '' }).request
    r = act(r, 'u-procurement', { type: 'verify', correctedTotal: 54000, note: '' }).request
    expect(r.status).toBe('PO_READY')
  })
})

describe('reason for buying (D-054)', () => {
  const reasonField = (id: string, sc: string) => {
    const r = createRequest(id, sc)
    const step = r.steps.find((s) => s.detail?.type === 'extraction')!
    return step.detail?.type === 'extraction' ? step.detail.fields.find((f) => f.key === 'justification')! : null
  }
  it('a reason written in the request is read and kept even when optional', () => {
    const f = reasonField('PR-20', 'S1')
    expect(f?.value).toBe('For the admin office')
    expect(f?.evidence).toBe('for the admin office')
  })
  it('an absent optional reason is shown as not given, not missing', () => {
    expect(reasonField('PR-21', 'S4')?.status).toBe('NOT_GIVEN')
  })
})

describe('withdraw (D-066)', () => {
  it('the requester withdraws while waiting for approval; the open approval is cancelled', () => {
    const r = createRequest('PR-30', 'S10')
    expect(r.status).toBe('AWAITING_APPROVAL')
    const res = act(r, 'u-employee', { type: 'withdraw', note: 'Not needed' })
    expect(res.error).toBeUndefined()
    expect(res.request.status).toBe('WITHDRAWN')
    expect(res.request.task).toBeNull()
    expect(res.request.steps.length).toBe(r.steps.length + 1)
  })
  it('a manager cannot approve a withdrawn request', () => {
    const r = act(createRequest('PR-31', 'S10'), 'u-employee', { type: 'withdraw', note: '' }).request
    expect(act(r, 'u-manager', { type: 'approve', note: '' }).error).toBeTruthy()
  })
  it('nobody else can withdraw someone else\'s request', () => {
    const r = createRequest('PR-32', 'S10')
    expect(act(r, 'u-manager', { type: 'withdraw', note: '' }).error).toMatch(/Only the person/)
    expect(act(r, 'u-procurement', { type: 'withdraw', note: '' }).error).toMatch(/Only the person/)
  })
  it('cannot withdraw once a purchase order exists, or after it is closed', () => {
    let r = createRequest('PR-33', 'S2')
    r = act(r, 'u-senior', { type: 'approve', note: '' }).request
    r = act(r, 'u-finance', { type: 'approve', note: '' }).request
    expect(r.status).toBe('PO_READY')
    expect(act(r, 'u-employee', { type: 'withdraw', note: '' }).error).toMatch(/no longer be withdrawn/)
    const blocked = createRequest('PR-34', 'S4')
    expect(act(blocked, 'u-employee', { type: 'withdraw', note: '' }).error).toMatch(/no longer be withdrawn/)
  })
})
