---
phase: "04"
plan: "P2"
subsystem: "rapporten"
tags: [reports, components, routing, print]
dependency_graph:
  requires: ["04-P1"]
  provides: ["WvReport", "BalansReport", "ProefbalansReport", "rapporten-route"]
  affects: ["App.tsx", "AppShell.tsx"]
tech_stack:
  added: []
  patterns: ["grouped-table-sections", "sign-negation-display", "print:hidden-sidebar"]
key_files:
  created:
    - src/components/rapporten/WvReport.tsx
    - src/components/rapporten/BalansReport.tsx
    - src/components/rapporten/ProefbalansReport.tsx
  modified:
    - src/App.tsx
    - src/components/layout/AppShell.tsx
decisions:
  - "INCOME rows negate total_cents for display (credit-normal raw sign → positive revenue)"
  - "LIABILITY/EQUITY rows negate cumulative_cents for display (credit-normal raw sign → positive liabilities)"
  - "ProefbalansReport uses no sign negation — SQL CASE WHEN already splits absolute debet/credit"
  - "App.tsx import of RapportenPage intentionally broken until P3 creates the file — tsc skipped for Task 3"
metrics:
  duration: "~8 minutes"
  completed: "2025-01-31"
  tasks_completed: 3
  tasks_total: 3
requirements: [RPT-01, RPT-02, RPT-03]
---

# Phase 4 Plan P2: Sub-components + Routing Summary

**One-liner:** Three Dutch statutory report display components (WvReport, BalansReport, ProefbalansReport) with sign-negation logic and sign-correct totals, wired into the app via a /rapporten route and sidebar nav item.

## What Was Built

### Task 1: WvReport.tsx + BalansReport.tsx (commit `1cc30da`)

**WvReport** — Winst & Verlies grouped display:
- Separates rows into Omzet (INCOME) and Kosten (EXPENSE) sections
- INCOME `total_cents` negated for display (credit-normal accounts return negative from SQL)
- Subtotals: Totaal Omzet, Totaal Kosten; grand total: Netto Resultaat
- Netto Resultaat shown in green (≥0) or red (<0)
- Empty-state paragraph when rows is empty

**BalansReport** — Balans grouped display:
- Separates rows into Activa (ASSET) and Passiva & EV (LIABILITY + EQUITY)
- LIABILITY/EQUITY `cumulative_cents` negated for display (credit-normal)
- Orange warning paragraph shown when totalActiva ≠ totalPassivaEV
- Empty-state paragraph when rows is empty

TypeScript check: `npx tsc --noEmit` → exit 0 ✅

### Task 2: ProefbalansReport.tsx (commit `c161467`)

- Flat table: Code | Naam | Debet | Credit | Saldo
- `debet_cents` / `credit_cents` already absolute values from SQL CASE WHEN — no negation needed
- Debet/Credit cells display empty string when value is 0
- `saldo_cents < 0` shown in red
- tfoot row with column totals
- Empty-state in tbody when rows is empty

TypeScript check: `npx tsc --noEmit` → exit 0 ✅

### Task 3: App.tsx + AppShell.tsx (commit `378f8b4`)

**App.tsx:**
- Added `import { RapportenPage } from './components/rapporten/RapportenPage'`
- Added `<Route path="rapporten" element={<RapportenPage />} />` after facturen route
- **Note:** RapportenPage file does not exist yet — this import is intentionally broken pending P3. `tsc --noEmit` was NOT run for this task.

**AppShell.tsx:**
- Added `{ label: 'Rapporten', to: '/rapporten' }` between Facturen and Instellingen in navItems
- Added `print:hidden` class to `<aside>` element

Verified with grep only (as specified in plan):
```
grep "rapporten" src/App.tsx          → 2 matches ✅
grep "Rapporten" src/components/layout/AppShell.tsx → 1 match ✅
grep "print:hidden" src/components/layout/AppShell.tsx → 1 match ✅
```

## Commits

| Hash | Message |
|------|---------|
| `1cc30da` | feat(04-P2): create WvReport and BalansReport sub-components |
| `c161467` | feat(04-P2): create ProefbalansReport sub-component |
| `378f8b4` | feat(04-P2): add Rapporten route and nav item; add print:hidden to aside |

## Deviations from Plan

None — plan executed exactly as written. The intentional broken import of `RapportenPage` in App.tsx was anticipated and documented in the plan; tsc was deliberately not run for Task 3.

## Known Stubs

None. These are pure display components receiving rows as props. No data is hardcoded — all amounts flow from the `rows` prop provided by `RapportenPage` (P3).

## Threat Flags

None. No new network endpoints, auth paths, or trust-boundary changes introduced. Components are purely presentational.

## Self-Check: PASSED

- `src/components/rapporten/WvReport.tsx` — exists ✅
- `src/components/rapporten/BalansReport.tsx` — exists ✅
- `src/components/rapporten/ProefbalansReport.tsx` — exists ✅
- `src/App.tsx` — rapporten route present ✅
- `src/components/layout/AppShell.tsx` — Rapporten nav item + print:hidden present ✅
- Commits `1cc30da`, `c161467`, `378f8b4` — verified in git log ✅
