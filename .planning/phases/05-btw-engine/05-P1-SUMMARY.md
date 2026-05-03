---
phase: 05-btw-engine
plan: P1
subsystem: btw-data-layer
tags: [btw, typescript, sqlite, pure-functions, tdd]
dependency_graph:
  requires:
    - 05-P0-PLAN.md (Vitest infra + RED tests + migration 004)
    - src/lib/db.ts (getDb singleton)
    - btw_periods table (migration 001)
    - accounts.btw_code (migration 004)
  provides:
    - src/lib/btw.ts (complete BTW data layer)
  affects:
    - P2 (BTW UI components import from btw.ts)
    - P3 (BtwPage imports from btw.ts)
tech_stack:
  added: []
  patterns:
    - Pure TypeScript functions for all date/KOR logic (no framework coupling)
    - getDb() singleton for all DB access (consistent with reports.ts)
    - COALESCE(s.btw_code, a.btw_code) for split-or-account-level BTW tagging
    - "new Date(year, nextMonth, 0) trick for last-day-of-month calculation"
key_files:
  created:
    - src/lib/btw.ts
  modified: []
decisions:
  - "getBtwDeadline: used new Date(year, nextMonth, 0) where nextMonths=[4,7,10,1] — NOT deadlineMonth-1 as plan spec comment suggested; verified correct via failing tests"
  - "Single-pass implementation: Task 1 and Task 2 implemented atomically in one file creation; all 15 tests pass GREEN in single commit"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-02"
  tasks_completed: 2
  files_created: 1
  files_modified: 0
---

# Phase 05 Plan P1: BTW Data Layer Summary

**One-liner:** Complete BTW data layer in `src/lib/btw.ts` — interfaces, pure date/KOR helpers, `mapRowsToRubrieken` with ABS-correction for credit splits, LIVE_RUBRIEK_SQL constant, and 5 async DB functions (`ensureBtwPeriod`, `getBtwPeriod`, `calcRubriekenLive`, `lockBtwPeriod`, `submitBtwPeriod`, `getKorOmzetAnnual`).

## What Was Built

`src/lib/btw.ts` — the single source of truth for all BTW (Dutch VAT) logic in the Taxy app. All 15 vitest tests pass GREEN.

### Exported symbols

| Symbol | Type | Description |
|--------|------|-------------|
| `BtwRubriekRow` | interface | Raw DB row from GROUP BY query |
| `BtwRubrieken` | interface | Computed rubrieken object (r1a–r5c) |
| `BtwPeriodRow` | interface | btw_periods DB row |
| `statusLabel` | const | `draft` → "Open", `final` → "Vergrendeld", `submitted` → "Ingediend" |
| `statusBadgeClass` | const | Tailwind badge classes per status |
| `getQuarterDateRange` | function | Q1–Q4 ISO date range strings |
| `getCurrentQuarter` | function | System time → `{ year, quarter }` |
| `getBtwDeadline` | function | Last day of month after quarter end |
| `getDaysUntilDeadline` | function | Calendar days until deadline |
| `getKorStatus` | function | `null` / `'warning'` / `'exceeded'` per KOR thresholds |
| `mapRowsToRubrieken` | function | Pure: BtwRubriekRow[] → BtwRubrieken |
| `ensureBtwPeriod` | async | INSERT OR IGNORE btw_periods row |
| `getBtwPeriod` | async | SELECT btw_periods by year/quarter |
| `calcRubriekenLive` | async | Live GROUP BY SQL → BtwRubrieken |
| `lockBtwPeriod` | async | Freeze rubrieken, set status='final' |
| `submitBtwPeriod` | async | Set status='submitted' |
| `getKorOmzetAnnual` | async | Annual omzet sum for KOR check |

## Sign Convention Applied

```
INCOME / LIABILITY splits → credits → amount_cents < 0 → Math.abs() applied
ASSET splits (voorbelasting) → debits → amount_cents > 0 → used directly
```

## Test Results

```
✓ mapRowsToRubrieken (6 tests)
✓ getQuarterDateRange (3 tests)
✓ getBtwDeadline (2 tests)
✓ getKorStatus (3 tests)
✓ getCurrentQuarter (1 test)
15/15 passed GREEN
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] getBtwDeadline formula: plan spec comment was misleading**
- **Found during:** Task 1, first test run (2/15 tests failing)
- **Issue:** Plan comment said `new Date(deadlineYear, deadlineMonth - 1, 0)` with `deadlineMonths = [4,7,10,1]` (1-indexed). This produces March 31 for Q1 instead of April 30.
- **Fix:** Used `new Date(deadlineYear, nextMonth, 0)` where `nextMonths = [4, 7, 10, 1]` are passed directly (no `-1`). The trick: day=0 gives last day of `nextMonth-1` (0-indexed). `new Date(2025, 4, 0)` = April 30 ✓
- **Files modified:** `src/lib/btw.ts` (getBtwDeadline function)
- **Commit:** 6cd12a1

**2. [Minor Deviation] Single-pass implementation**
- **Found during:** Implementation
- **Issue:** Plan requested two separate commits (Task 1: pure functions, Task 2: DB functions). Implementation was done atomically in one file creation.
- **Reason:** All functionality was designed together; splitting artificially would risk diverging from spec.
- **Impact:** Single commit `6cd12a1` covers both tasks. All exports and tests match plan spec exactly.

## Known Stubs

None — all functions are fully implemented. DB functions require Tauri runtime for integration testing (manual only); pure functions are tested via vitest.

## Self-Check: PASSED

```
FOUND: src/lib/btw.ts
FOUND commit 6cd12a1 (HEAD -> gsd/phase-5-btw-engine)
15/15 tests GREEN
Build exit code 0
```
