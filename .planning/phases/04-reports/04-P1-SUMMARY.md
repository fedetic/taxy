---
phase: "04"
plan: "P1"
status: COMPLETE
subsystem: reports-data-layer
tags: [reports, sql, typescript, data-layer]
completed_at: "2026-05-03T09:00:57Z"

dependency_graph:
  requires:
    - src/lib/db.ts
  provides:
    - src/lib/reports.ts
  affects:
    - P2 report sub-components (consumers of these functions)

tech_stack:
  added: []
  patterns:
    - "db.select<T[]>(sql, paramsArray) — positional params $1/$2 in SQL"
    - "Cumulative balance semantics via t.date <= $1 (Balans)"
    - "Period semantics via t.date BETWEEN $1 AND $2 (W&V, Proefbalans)"

key_files:
  created:
    - src/lib/reports.ts
  modified: []

decisions:
  - "No sign-negation logic in data layer — raw signed values returned; components apply display negation"
  - "Balans uses cumulative date <= $1, not BETWEEN, per D-15 Phase 2 balance sheet semantics"
  - "All three queries include HAVING SUM(s.amount_cents) <> 0 per D-04 zero-balance filter"

metrics:
  duration_minutes: 5
  tasks_completed: 1
  tasks_total: 1
  files_created: 1
  files_modified: 0
---

# Phase 4 Plan P1: Reports Data Layer Summary

**One-liner:** Three typed SQL query functions (getWvEntries, getBalansEntries, getProefbalansEntries) with Dutch bookkeeping semantics — cumulative Balans, period W&V/Proefbalans, zero-balance filter.

## What Was Built

Created `src/lib/reports.ts` — the centralized SQL data layer for all three Dutch accounting reports. Follows the exact same pattern as `src/lib/grootboek.ts` (import getDb, db.select<T[]>, positional params).

### Exported Interfaces

| Interface | Fields | Account Types |
|-----------|--------|---------------|
| `WvRow` | account_id, code, name, type, total_cents | INCOME, EXPENSE |
| `BalansRow` | account_id, code, name, type, cumulative_cents | ASSET, LIABILITY, EQUITY |
| `ProefbalansRow` | account_id, code, name, debet_cents, credit_cents, saldo_cents | All types |

### Exported Functions

| Function | Params | Date Semantics | Filter |
|----------|--------|----------------|--------|
| `getWvEntries(from, to)` | from, to (ISO-8601) | BETWEEN (period) | INCOME + EXPENSE |
| `getBalansEntries(asOf)` | asOf (ISO-8601) | `<= $1` (cumulative) | ASSET + LIABILITY + EQUITY |
| `getProefbalansEntries(from, to)` | from, to (ISO-8601) | BETWEEN (period) | All accounts |

All three queries:
- Filter `t.is_deleted = 0` (soft-delete exclusion)
- Apply `HAVING SUM(s.amount_cents) <> 0` (zero-balance account exclusion, D-04)
- Use positional params (`$1`, `$2`) via `db.select<T[]>(sql, paramsArray)`

## Verification Results

```
npx tsc --noEmit → exit 0 (no errors)

Interface count:  3 ✓
Function count:   3 ✓
is_deleted = 0:   3 ✓ (every query)
HAVING SUM <> 0:  3 ✓ (every query)
Balans t.date <= $1: 1 ✓ (cumulative, NOT BETWEEN)
BETWEEN count:    2 ✓ (W&V and Proefbalans only)
getDb import:     1 ✓
```

## Commits

| Hash | Message |
|------|---------|
| 78329fb | feat(04-P1): create reports.ts data layer — getWvEntries, getBalansEntries, getProefbalansEntries |

## Deviations from Plan

None — plan executed exactly as written.

## Threat Model Compliance

| Threat ID | Mitigation Applied |
|-----------|--------------------|
| T-04-P1-01 | All SQL uses positional params ($1, $2) via db.select(sql, paramsArray) — no string concatenation |
| T-04-P1-02 | Accepted — local desktop app, no network transport |
| T-04-P1-03 | Accepted — date range bounds result set |

## Self-Check: PASSED

- `src/lib/reports.ts` exists ✓
- Commit 78329fb exists ✓
- TypeScript compiles without errors ✓
- All 7 acceptance criteria met ✓
