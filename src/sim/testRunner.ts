import { SCENARIOS } from './scenarios'
import type { ProcurementRequest } from './types'
import { act, createRequest, firedRules, humanSteps } from './workflow'

export type ScenarioResult = {
  scenarioId: string
  request: ProcurementRequest
  expectedStatus: string
  actualStatus: string
  expectedRules: string[]
  actualRules: string[]
  humanSteps: number
  refused: string[]
  passed: boolean
}

/** Runs every scenario end to end with its scripted human decisions. */
export function runAllScenarios(): ScenarioResult[] {
  return SCENARIOS.map((sc, i) => {
    let r = createRequest(`PR-${9001 + i}`, sc.id)
    const refused: string[] = []
    for (const step of sc.script) {
      const res = act(r, step.actAs, step.action)
      if (res.error) refused.push(res.error)
      r = res.request
    }
    const actualRules = firedRules(r)
    const rulesOk = sc.expected.rules.every((id) => actualRules.includes(id))
    return {
      scenarioId: sc.id,
      request: r,
      expectedStatus: sc.expected.status,
      actualStatus: r.status,
      expectedRules: sc.expected.rules,
      actualRules,
      humanSteps: humanSteps(r),
      refused,
      passed: r.status === sc.expected.status && rulesOk && !r.task,
    }
  })
}
