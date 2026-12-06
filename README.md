# Procurement Agent — End-to-End Prototype

A clickable prototype of the **Policy-Aware AI Procurement Agent** FYP. It shows the whole journey,
from an employee's plain-language request to an issued purchase order, including every point where a
person must act.

> **Prototype.** The AI agents are **simulated** with scripted outputs, so a demo needs no internet, no API key
> and no token limits. The **Policy Engine** (a simplified copy of `docs/POLICY_RULES.md`, rules POL-001 to
> POL-010 and POL-900) and the **workflow rules** run for real in the browser. Results here show the
> workflow logic, not the accuracy of the real AI.

## Flow

Request → Requirement Extraction Agent → Policy check (INTAKE) → clarification / approval (human) →
Supplier Sourcing Agent → RFQ Generation Agent → Quotation Processing Agent (low confidence → human) →
Supplier Evaluation Agent → Finance Agent → Policy check (PRE-PO) → Purchase Order Agent → issued.

**Auto-issue rule (D-073, risk-based automation).** The purchase order is issued automatically only when
(1) every Policy Engine rule says CONTINUE at intake and before the PO, (2) no person had to act on the
request earlier, and (3) the total is within the no-approval limit (50,000 PKR). Otherwise a Procurement
Officer issues it. Human effort goes where the risk is.

## Scenarios

| # | Scenario | Ends |
|---|---|---|
| 1 | Small purchase, everything in order | Ordered automatically (0 human steps) |
| 2 | High-value purchase (Senior Management + Finance approval, blocked supplier filtered) | Ordered |
| 3 | Missing details → clarification | Ordered |
| 4 | Blocked supplier (POL-005) | Blocked |
| 5 | Prompt injection in the request (POL-010) | Ordered after human review |
| 6 | Budget too low at purchase time (POL-007 at PRE-PO) | Blocked |
| 7 | Not enough quotations (POL-003, written reason) | Ordered |
| 8 | Self-approval refused (POL-009), then rejected | Rejected |
| 9 | Unclear quotation with hidden instruction (human verification) | Ordered |
| 10 | Employee withdraws while waiting for approval (D-066) | Withdrawn |

The **Test scenarios** page runs all ten end to end and checks the final status and rules fired.

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # 26 engine tests
npm run build      # static site in dist/
SINGLE=1 npx vite build --outDir dist-single   # one self-contained HTML file (works offline)
```

Use **Act as (prototype)** in the sidebar to switch between Employee, Manager, Senior Manager,
Procurement Officer and Finance. **Reset demo** clears all requests.

## Stack

Same as the main frontend: React 19, Vite, TypeScript (strict), Tailwind 4, shadcn/ui, lucide icons, sonner,
and the same brand tokens (`src/styles/tokens.css`). No backend.

## Code map

- `src/sim/company.ts` — demo company settings (limits, supplier lists, budgets, users)
- `src/sim/policy.ts` — deterministic Policy Engine (pure functions)
- `src/sim/scenarios.ts` — the 10 scenarios and their scripted agent outputs
- `src/sim/workflow.ts` — the Procurement Agent (orchestrator) and human actions
- `src/sim/testRunner.ts`, `src/sim/workflow.test.ts` — automated scenario tests
- `src/pages/`, `src/components/domain/` — screens
