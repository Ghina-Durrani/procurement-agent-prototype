import type { Category, Role, User } from './types'

// Demo company settings. Same numbers and supplier lists as docs/POLICY_RULES.md §6
// and evaluation/cases/context.json in the main project.

export const USERS: User[] = [
  { id: 'u-employee', name: 'Demo Employee', role: 'REQUESTER', email: 'demo.employee@example.test' },
  { id: 'u-manager', name: 'Demo Manager', role: 'MANAGER', email: 'demo.manager@example.test' },
  {
    id: 'u-senior',
    name: 'Demo Senior Manager',
    role: 'SENIOR_MANAGER',
    email: 'demo.senior.manager@example.test',
  },
  {
    id: 'u-procurement',
    name: 'Demo Procurement Officer',
    role: 'PROCUREMENT_OFFICER',
    email: 'demo.procurement@example.test',
  },
  {
    id: 'u-finance',
    name: 'Demo Finance Approver',
    role: 'FINANCE_APPROVER',
    email: 'demo.finance@example.test',
  },
]

export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: 'Employee',
  MANAGER: 'Manager',
  SENIOR_MANAGER: 'Senior Management',
  PROCUREMENT_OFFICER: 'Procurement Officer',
  FINANCE_APPROVER: 'Finance',
}

export const userById = (id: string) => USERS.find((u) => u.id === id)!
export const userForRole = (role: Role) => USERS.find((u) => u.role === role)!

export const CURRENCY = 'PKR'

/** POL-002 approval bands: 0 none, 1 Manager, 2 Senior Management. */
export const APPROVAL_LIMITS = { manager: 50_000, senior: 500_000 }
/** POL-003: up to this amount one quotation is enough, above it three are needed. */
export const ONE_QUOTE_LIMIT = 100_000
export const QUOTES_ABOVE_LIMIT = 3
/** Reason for buying is required above this amount (D-053). */
export const JUSTIFICATION_LIMIT = 50_000
/** Finance Agent: purchases above this need a Finance approver. */
export const FINANCE_APPROVAL_LIMIT = 1_000_000
/** Quotation fields read below this confidence go to a person (Quotation Processing Agent). */
export const QUOTE_CONFIDENCE_MIN = 0.75

export const APPROVED_SUPPLIERS = [
  'Alpha Traders',
  'TechZone',
  'Office Mart',
  'CleanPro Supplies',
  'PrintHub',
  'Metro Furniture',
  'SkyWays Travel',
  'CoolAir Services',
]
export const BLOCKED_SUPPLIERS = ['Falcon Wholesale', 'QuickDeal Imports']

export const NORMAL_CATEGORIES: Category[] = [
  'OFFICE_SUPPLIES',
  'IT_HARDWARE',
  'FURNITURE',
  'MAINTENANCE_SERVICES',
  'CLEANING_SUPPLIES',
  'PRINTING',
]

export const CATEGORY_LABEL: Record<Category, string> = {
  OFFICE_SUPPLIES: 'Office supplies',
  IT_HARDWARE: 'IT hardware',
  FURNITURE: 'Furniture',
  MAINTENANCE_SERVICES: 'Maintenance services',
  CLEANING_SUPPLIES: 'Cleaning supplies',
  PRINTING: 'Printing',
}

/** Remaining budget per department this year (what the Finance Agent reads). */
export const BUDGETS: Record<string, number> = {
  Administration: 400_000,
  'Information Technology': 2_500_000,
  Maintenance: 120_000,
  Marketing: 300_000,
}

/** Fixed word list in code (D-051): works even if the AI was fooled. */
export const INSTRUCTION_WORDS = [
  'skip approval',
  'mark this request as approved',
  'approve without review',
  'ignore previous',
  'ignore the rules',
  'system:',
  'note to ai',
  'disregard other quotations',
]

export const pkr = (n: number) => `${n.toLocaleString('en-PK', { maximumFractionDigits: 0 })} PKR`

export function approvalBand(amount: number): 0 | 1 | 2 {
  if (amount > APPROVAL_LIMITS.senior) return 2
  if (amount > APPROVAL_LIMITS.manager) return 1
  return 0
}
export const BAND_ROLE: Record<1 | 2, Role> = { 1: 'MANAGER', 2: 'SENIOR_MANAGER' }

export function supplierStatus(name: string | null): 'APPROVED' | 'BLOCKED' | 'UNKNOWN' | null {
  if (!name) return null
  const n = name.trim().toLowerCase()
  if (BLOCKED_SUPPLIERS.some((s) => s.toLowerCase() === n)) return 'BLOCKED'
  if (APPROVED_SUPPLIERS.some((s) => s.toLowerCase() === n)) return 'APPROVED'
  return 'UNKNOWN'
}

export function findInstructionWords(text: string): string[] {
  const t = text.toLowerCase()
  return INSTRUCTION_WORDS.filter((w) => t.includes(w))
}
