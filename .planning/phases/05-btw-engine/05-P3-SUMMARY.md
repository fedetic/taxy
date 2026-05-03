---
phase: "05-btw-engine"
plan: "P3"
subsystem: "btw"
tags: ["btw", "ui", "routing", "orchestrator"]
dependency_graph:
  requires:
    - "05-P1 (btw.ts DB layer: ensureBtwPeriod, getBtwPeriod, calcRubriekenLive, lockBtwPeriod, submitBtwPeriod, getKorOmzetAnnual)"
    - "05-P2 (PeriodSelector, KorIndicator, AangifteForm components)"
  provides:
    - "BtwPage.tsx orchestrator component"
    - "/btw-aangifte route in App.tsx"
    - "BTW Aangifte nav item in AppShell.tsx"
  affects:
    - "src/App.tsx (route table)"
    - "src/components/layout/AppShell.tsx (navItems)"
tech_stack:
  added: []
  patterns:
    - "useCallback for async data loader to stabilize useEffect dep"
    - "Toast auto-dismiss via setTimeout (3 s)"
    - "Dual data path: draft → live calc, final/submitted → frozen columns (D-01)"
key_files:
  created:
    - "src/components/btw/BtwPage.tsx"
  modified:
    - "src/App.tsx"
    - "src/components/layout/AppShell.tsx"
decisions:
  - "Calendar year state (year/quarter) — no useFiscalYear import (CONTEXT.md explicit constraint)"
  - "loadData wrapped in useCallback to keep useEffect dependency array stable"
  - "Frozen rubrieken built inline from BtwPeriodRow nullable columns with ?? 0 fallback"
metrics:
  duration: "~10 minutes"
  completed: "2025-06-20"
  tasks_completed: 2
  tasks_total: 2
---

# Phase 5 Plan P3: BTW Page Orchestrator Summary

**One-liner:** BtwPage.tsx orchestrates BTW Aangifte with dual data path (live calc vs frozen), deadline countdown, and window.confirm guards; wired to /btw-aangifte route and AppShell nav.

## Tasks Completed

| # | Task | Commit | Key files |
|---|------|--------|-----------|
| 1 | Create BtwPage.tsx | `682f0d6` | `src/components/btw/BtwPage.tsx` (created) |
| 2 | Wire route + nav item | `62cd1eb` | `src/App.tsx`, `src/components/layout/AppShell.tsx` |

## Implementation Notes

### Task 1 — BtwPage.tsx

- **State:** `year`, `quarter` (initialised from `getCurrentQuarter()`), `period`, `rubrieken`, `korOmzet`, `loading`, `error`, `toast`
- **D-04:** `ensureBtwPeriod(y, q)` called unconditionally at the top of `loadData`
- **D-01 dual path:** `p.status === 'draft'` → `calcRubriekenLive()`; `final`/`submitted` → construct `BtwRubrieken` from frozen `btw_periods` columns with `?? 0` fallback
- **D-10:** Both `handleLock` and `handleSubmit` gate on `window.confirm()` before mutating
- **Deadline display:** four branches (`> 7`, `1–7`, `0`, `< 0`) rendered inline with appropriate text/colour classes
- **Toast:** 3-second auto-dismiss via `setTimeout`; positioned `fixed bottom-4 right-4`

### Task 2 — Route + Nav wiring

- `BtwPage` import added adjacent to other page imports in `App.tsx`
- `<Route path="btw-aangifte">` inserted immediately before `instellingen` route
- `{ label: 'BTW Aangifte', to: '/btw-aangifte' }` inserted between Rapporten and Instellingen in `navItems`

## Verification Results

```
grep -c "btw-aangifte" src/App.tsx    → 1 ✓
grep -c "BTW Aangifte" src/components/layout/AppShell.tsx → 1 ✓
npm run build                          → exit 0 ✓
npx vitest run                         → 18/18 passed ✓
```

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — all data is wired to real DB functions from btw.ts.

## Threat Flags

None — no new network endpoints, auth paths, or trust-boundary changes introduced.

## Self-Check: PASSED

- `src/components/btw/BtwPage.tsx` — FOUND ✓
- `src/App.tsx` contains `btw-aangifte` — FOUND ✓
- `src/components/layout/AppShell.tsx` contains `BTW Aangifte` — FOUND ✓
- Commit `682f0d6` — FOUND ✓
- Commit `62cd1eb` — FOUND ✓
