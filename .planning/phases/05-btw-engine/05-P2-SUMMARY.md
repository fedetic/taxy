---
phase: 05-btw-engine
plan: P2
subsystem: btw-ui
tags: [btw, ui, components, tailwind, period-selector, kor-indicator, aangifte-form]
dependency_graph:
  requires:
    - 05-P1-PLAN.md  # btw.ts with BtwRubrieken, getCurrentQuarter, getKorStatus, formatCents
  provides:
    - src/components/btw/PeriodSelector.tsx
    - src/components/btw/KorIndicator.tsx
    - src/components/btw/AangifteForm.tsx
  affects:
    - BtwPage (consumes all three components)
tech_stack:
  added: []
  patterns:
    - Plain Tailwind CSS v4 (no shadcn/ui)
    - Dutch locale UI text throughout
    - formatCents() for all money display
    - window.confirm() guard on destructive actions (D-10)
    - busy-state double-click prevention (T-05-P2-01)
key_files:
  created:
    - src/components/btw/PeriodSelector.tsx
    - src/components/btw/KorIndicator.tsx
    - src/components/btw/AangifteForm.tsx
  modified:
    - src/lib/btw.test.ts  # removed unused getDaysUntilDeadline import (Rule 3)
decisions:
  - "r5c label switches dynamically: 'Te betalen aan Belastingdienst' (positive) vs 'Terug te vragen van Belastingdienst' (negative)"
  - "r5c amount uses Math.abs() always; text-green-700 when negative (terug te vragen)"
  - "PeriodSelector next button disabled when year > cur.year OR (year === cur.year AND quarter >= cur.quarter)"
  - "AangifteForm onLock/onSubmit guarded by window.confirm() before async call (D-10)"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-03T10:50:06Z"
  tasks_completed: 2
  files_created: 3
  files_modified: 1
---

# Phase 5 Plan P2: BTW UI Components Summary

**One-liner:** Three BTW UI components — PeriodSelector (quarter navigation), KorIndicator (KOR-threshold banner), AangifteForm (OB-aangifte table with conditional action buttons) — all using plain Tailwind CSS v4 and Dutch locale text.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | PeriodSelector.tsx en KorIndicator.tsx | `54b8209` | `src/components/btw/PeriodSelector.tsx`, `src/components/btw/KorIndicator.tsx`, `src/lib/btw.test.ts` |
| 2 | AangifteForm.tsx | `e6c3ed8` | `src/components/btw/AangifteForm.tsx` |

## Components Built

### PeriodSelector.tsx
- Quarter navigation with `‹ Q{n} {year} ›` display
- `handlePrev`: wraps Q1→Q4 of previous year
- `handleNext`: wraps Q4→Q1 of next year; **disabled** when `isAtCurrentOrFuture` (D-09 compliance)
- `isAtCurrentOrFuture = year > cur.year || (year === cur.year && quarter >= cur.quarter)`

### KorIndicator.tsx
- `null` when `annualOmzet ≤ 1_800_000` (under €18K)
- Orange banner (`border-orange-200 bg-orange-50`) when `1_800_000 < annualOmzet ≤ 2_000_000` (€18K–€20K, `status='warning'`)
- Red banner (`border-red-200 bg-red-50`) when `annualOmzet > 2_000_000` (over €20K, `status='exceeded'`)
- All amounts via `formatCents()`
- KorIndicator.test.tsx: **3/3 tests GREEN**

### AangifteForm.tsx
- 3-column table: Omschrijving | Grondslag (excl. BTW) | Omzetbelasting
- Section header: "Rubriek 1 — Binnenlandse prestaties" (`bg-gray-100`)
- Rows: 1a (21%), 1b (9%), 1e (0%/vrijgesteld — BTW shows "—" in `text-gray-400`)
- Section header: "Rubriek 5 — Verschuldigde belasting / Voorbelasting" (`bg-gray-100`)
- Rows: 5a (subtotaal), 5b (voorbelasting), 5c (emphasized, `border-t-2 border-gray-300`)
- **r5c dynamic label**: "Te betalen aan Belastingdienst" (positive) / "Terug te vragen van Belastingdienst" (negative)
- **r5c amount**: `Math.abs()` always; `text-green-700` when negative
- Action area: Vergrendelen (draft only), Markeer als Ingediend (final only), italic text (submitted)
- `window.confirm()` guard on both actions (D-10)
- `busy` state prevents double-clicks (T-05-P2-01)

## Verification Results

```
KorIndicator.test.tsx: 3/3 tests PASSED
npm run build: EXIT 0 (no TypeScript errors)
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Removed unused import from btw.test.ts**
- **Found during:** Task 1 build verification
- **Issue:** `getDaysUntilDeadline` was imported but never used in `src/lib/btw.test.ts`, causing TypeScript error TS6133 which failed the build (`noUnusedLocals` was enabled)
- **Fix:** Removed the unused import from the import list in `btw.test.ts`
- **Files modified:** `src/lib/btw.test.ts`
- **Commit:** `54b8209`

## Known Stubs

None — all rubrieken values are passed via props from the parent BtwPage component (which fetches from DB via btw.ts DB functions).

## Threat Surface Scan

No new network endpoints, auth paths, or file access patterns introduced. Components are pure UI — data flows in via props, actions go out via callbacks. Threat model items T-05-P2-01 and T-05-P2-02 are fully mitigated as specified.

## Self-Check: PASSED

- `src/components/btw/PeriodSelector.tsx` — FOUND ✓
- `src/components/btw/KorIndicator.tsx` — FOUND ✓
- `src/components/btw/AangifteForm.tsx` — FOUND ✓
- Commit `54b8209` — FOUND ✓
- Commit `e6c3ed8` — FOUND ✓
- KorIndicator.test.tsx: 3/3 GREEN ✓
- npm run build: EXIT 0 ✓
