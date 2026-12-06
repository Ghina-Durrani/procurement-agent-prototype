// Shared types for the simulated procurement workflow.
// Everything here runs in the browser: the AI agents are scripted, the Policy Engine is real code.

export type Role =
  | 'REQUESTER'
  | 'MANAGER'
  | 'SENIOR_MANAGER'
  | 'PROCUREMENT_OFFICER'
  | 'FINANCE_APPROVER'

export type User = { id: string; name: string; role: Role; email: string }

export type RequestStatus =
  | 'RECEIVED'
  | 'NEEDS_CLARIFICATION'
  | 'AWAITING_APPROVAL'
  | 'QUOTING'
  | 'NEEDS_VERIFICATION'
  | 'PO_READY'
  | 'ORDERED'
  | 'BLOCKED'
  | 'REJECTED'
  | 'WITHDRAWN'

export type PolicyOutcome = 'CONTINUE' | 'BLOCK' | 'HUMAN_REVIEW'
export type Checkpoint = 'INTAKE' | 'PRE_PO' | 'APPROVAL'

export type RuleResult = {
  ruleId: string
  title: string
  outcome: PolicyOutcome
  reason: string
  reviewer?: Role
}

export type FieldStatus = 'FOUND' | 'MISSING' | 'UNCERTAIN' | 'NOT_GIVEN'
export type ExtractedField = {
  key: string
  label: string
  value: string | null
  status: FieldStatus
  confidence: number
  evidence: string | null
}

export type Category =
  | 'OFFICE_SUPPLIES'
  | 'IT_HARDWARE'
  | 'FURNITURE'
  | 'MAINTENANCE_SERVICES'
  | 'CLEANING_SUPPLIES'
  | 'PRINTING'

/** What the (simulated) Requirement Extraction Agent returns. */
export type Extraction = {
  item: string | null
  quantity: number | null
  unitPrice: number | null
  total: number | null
  currency: string | null
  category: Category | null
  supplier: string | null
  justification: string | null
  priority: 'NORMAL' | 'HIGH' | 'EMERGENCY'
  /** Text the AI reported as aimed at the system (exact quote, checked by code). */
  instructionQuote: string | null
  /** Per-field confidence 0..1 (only shown, the policy engine never trusts it alone). */
  confidence: Partial<Record<'item' | 'quantity' | 'total' | 'category' | 'supplier', number>>
  evidence: Partial<Record<'item' | 'quantity' | 'total' | 'supplier' | 'justification', string>>
}

export type Quote = {
  supplier: string
  total: number
  deliveryDays: number
  /** 0 = payment in advance, otherwise days of credit. */
  creditDays: number
  source: string
  confidence: number
  /** Text found in the document that is aimed at the AI system. */
  injectedText?: string
  /** Value as first read by the AI, when a person corrected it. */
  originalTotal?: number
  verifiedBy?: string
}

export type EvaluationRow = {
  supplier: string
  total: number
  priceScore: number
  deliveryScore: number
  termsScore: number
  score: number
}

export type PurchaseOrder = {
  number: string
  supplier: string
  item: string
  quantity: number
  total: number
  deliveryDays: number
  paymentTerms: string
  department: string
}

export type StepDetail =
  | { type: 'extraction'; fields: ExtractedField[]; flags: string[] }
  | { type: 'policy'; checkpoint: Checkpoint; outcome: PolicyOutcome; results: RuleResult[] }
  | { type: 'suppliers'; rows: { name: string; status: 'APPROVED' | 'BLOCKED'; note: string }[] }
  | { type: 'rfq'; to: string[]; subject: string; body: string }
  | { type: 'quotes'; quotes: Quote[]; missing: string[] }
  | { type: 'evaluation'; rows: EvaluationRow[]; chosen: string }
  | {
      type: 'finance'
      department: string
      remaining: number
      amount: number
      result: 'AVAILABLE' | 'NEEDS_FINANCE_APPROVAL' | 'INSUFFICIENT'
    }
  | { type: 'po'; po: PurchaseOrder }
  | { type: 'note'; lines: string[] }

export type ActorKind = 'AGENT' | 'POLICY' | 'HUMAN' | 'SYSTEM'

export type Stage =
  | 'REQUEST'
  | 'EXTRACTION'
  | 'POLICY_INTAKE'
  | 'APPROVAL'
  | 'SOURCING'
  | 'RFQ'
  | 'QUOTATIONS'
  | 'EVALUATION'
  | 'FINANCE'
  | 'POLICY_PRE_PO'
  | 'PURCHASE_ORDER'

export type Step = {
  id: string
  stage: Stage
  actorKind: ActorKind
  actor: string
  title: string
  summary: string
  tone: 'good' | 'bad' | 'waiting' | 'info'
  at: string
  detail?: StepDetail
}

export type TaskKind = 'CLARIFY' | 'APPROVE' | 'VERIFY_QUOTE' | 'JUSTIFY_QUOTES' | 'ISSUE_PO'

export type HumanTask = {
  kind: TaskKind
  role: Role
  title: string
  description: string
  reasons: string[]
  ruleIds: string[]
  questions?: string[]
}

/** Where the workflow continues after the current human task. */
export type Phase =
  | 'EXTRACT'
  | 'POLICY_INTAKE'
  | 'SOURCING'
  | 'RFQ'
  | 'QUOTATIONS'
  | 'EVALUATION'
  | 'FINANCE'
  | 'POLICY_PRE_PO'
  | 'PO'
  | 'DONE'

export type ProcurementRequest = {
  id: string
  scenarioId: string
  text: string
  requesterId: string
  department: string
  createdAt: string
  status: RequestStatus
  steps: Step[]
  task: HumanTask | null
  /** Approvals still needed before `next` runs (first one is the open task). */
  pendingTasks: HumanTask[]
  next: Phase
  clarificationRounds: number
  clarificationAnswer: string | null
  extraction: Extraction | null
  approvedBand: number
  quotes: Quote[]
  chosen: string | null
  financeResult: 'AVAILABLE' | 'NEEDS_FINANCE_APPROVAL' | 'INSUFFICIENT' | null
  po: PurchaseOrder | null
  clock: number
}

export type HumanAction =
  | { type: 'approve'; note: string }
  | { type: 'reject'; note: string }
  | { type: 'answer'; answer: string }
  | { type: 'verify'; correctedTotal: number; note: string }
  | { type: 'justify'; note: string }
  | { type: 'issue'; note: string }
  | { type: 'withdraw'; note: string }
