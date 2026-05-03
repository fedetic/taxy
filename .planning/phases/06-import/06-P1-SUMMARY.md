---
phase: 06-import
plan: P1
subsystem: import
tags: [import, csv, parsing, btw-mapping, double-entry, sqlite]

dependency_graph:
  requires:
    - 06-P0  # papaparse installed, RED test stubs created
    - src/lib/format.ts  # parseDutchAmountToCents
    - src/lib/db.ts      # getDb()
    - src/lib/accounts.ts  # Account interface
    - src/lib/fiscalYears.ts  # FiscalYear interface
  provides:
    - src/lib/import.ts  # complete import data layer
  affects:
    - src/lib/import.test.ts  # stale @ts-expect-error removed

tech_stack:
  added: []
  patterns:
    - "Three-section module structure: Interfaces → Pure functions → DB functions (pattern: btw.ts)"
    - "Single outer BEGIN/COMMIT in importTransactions — never nesting inside createJournalEntry"
    - "D-15 sign convention: positive = debit, negative = credit"
    - "Parameterised SQL inserts (zero string interpolation) — T-06-P1-01"

key_files:
  created:
    - src/lib/import.ts
  modified:
    - src/lib/import.test.ts  # removed stale @ts-expect-error directive

decisions:
  - "mapBtwCode maps all historical variants to their modern Taxy equivalent regardless of date parameter (LAAG_VERK → LAAG_VERK_9, HOOG_VERK → HOOG_VERK_21, etc.)"
  - "Memoriaal sign: positive Bedrag → DR Tegenrekening / CR Rekening (rekeningSign = -1)"
  - "Opening balance detection: Soort === Memoriaal AND /beginsaldo|openingsbalans/i matches Boekstuk+Factuur"
  - "btw_code = null on all imported splits (no BTW column in export; inferred via account.btw_code COALESCE in Phase 5 SQL)"
  - "EbRow uses confirmed column names from Wave 0: Nr, Datum, Soort, Bedrag, Rekening, Tegenrekening, Factuur, Boekstuk"

metrics:
  duration: "~10 minutes"
  completed: "2026-05-03"
  tasks_completed: 1
  files_created: 1
  files_modified: 1
  tests_passing: 16
---

# Phase 6 Plan 1: Import Data Layer — src/lib/import.ts

**One-liner:** TAB-delimited e-boekhouden CSV parser with 7-Soort double-entry templates, historical BTW remapping, opening balance detection, and a single-transaction bulk DB commit function.

## What Was Built

`src/lib/import.ts` — the complete data layer for the Phase 6 import feature, implementing the 3-section structure (Interfaces → Pure functions → DB functions) from `btw.ts`.

### Exported Symbols

| Symbol | Type | Purpose |
|--------|------|---------|
| `EbRow` | Interface | Raw papaparse row matching confirmed CSV columns (Nr, Datum, Soort, Bedrag, Rekening, Tegenrekening, Factuur, Boekstuk) |
| `EBoekhoudenRow` | Type alias | Backward-compat alias for EbRow |
| `MutatieSoort` | Union type | 7 abbreviated Soort values confirmed from real export |
| `ImportedEntry` | Interface | Mapped journal entry for preview (not yet in DB) |
| `SplitInput` | Interface | Single split (mirrors transactions.ts SplitInput) |
| `ParseResult` | Interface | { entries, skippedRows, duplicateCount } |
| `ImportResult` | Interface | { imported, skipped } |
| `parseDutchDate` | Pure function | DD-MM-YYYY → YYYY-MM-DD with Dutch error messages |
| `mapBtwCode` | Pure function | Historical BTW code remapping (9 cases covered) |
| `isOpeningBalance` | Pure function | Memoriaal + beginsaldo/openingsbalans keyword detection |
| `parseEBoekhoudenCsv` | Pure function | Full CSV parser with account resolution + dedup + fiscal year lookup |
| `importTransactions` | DB function | Single BEGIN/COMMIT bulk insert with import_batches audit trail |

### Double-Entry Templates (all 7 Soort values)

| Soort | DR | CR |
|-------|----|----|
| `Fact verst` | Rekening (AR) | Tegenrekening (omzet) |
| `Fact ontv` | Tegenrekening (kosten) | Rekening (AP) |
| `Factbet ontv` | Rekening (bank) | Tegenrekening (AR) |
| `Factbet verst` | Tegenrekening (AP) | Rekening (bank) |
| `Geld ontv` | Rekening (bank) | Tegenrekening (source) |
| `Geld uitg` | Tegenrekening (target) | Rekening (bank) |
| `Memoriaal` | Tegenrekening (pos. Bedrag) | Rekening (pos. Bedrag) |

## Test Results

```
✓ src/lib/import.test.ts (16 tests) 3ms
  ✓ parseDutchDate (3)
  ✓ mapBtwCode (9)
  ✓ isOpeningBalance (4)

Test Files  1 passed (1)
Tests  16 passed (16)
```

## Commits

| Hash | Message |
|------|---------|
| `6c188e2` | feat(06-P1): implement import.ts — pure functions + DB commit layer |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed stale @ts-expect-error directive from import.test.ts**
- **Found during:** Full build verification (`npm run build` / `tsc --noEmit`)
- **Issue:** `import.test.ts` line 6 had `// @ts-expect-error — import.ts created in P1`. Once `import.ts` existed, TypeScript reported TS2578 ("Unused '@ts-expect-error' directive"), causing tsc to exit with code 2.
- **Fix:** Removed the `@ts-expect-error` comment — the import now resolves correctly.
- **Files modified:** `src/lib/import.test.ts`
- **Commit:** `6c188e2` (bundled with implementation)

## Known Stubs

None — all exports are fully implemented. `parseEBoekhoudenCsv` and `importTransactions` are complete (not stubbed); their integration with the UI is covered in P2.

## Threat Surface Scan

No new network endpoints, auth paths, or file access patterns introduced beyond what the plan's threat model covers. All SQL values use positional parameters ($1, $2, ...) with zero string interpolation.

## Self-Check

**Status: PASSED**

- ✅ `src/lib/import.ts` exists
- ✅ `src/lib/import.test.ts` exists (modified)
- ✅ Commit `6c188e2` exists in git log
- ✅ 16/16 tests GREEN
- ✅ `tsc --noEmit` exits 0 (no TypeScript errors)
