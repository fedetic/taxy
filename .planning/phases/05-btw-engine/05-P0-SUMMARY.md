# Phase 5 P0 Summary — Vitest Infrastructure + Migration 004 + Test Stubs

## What was built
- Vitest installed (devDependency) with vitest.config.ts (node environment, @ alias)
- Migration 004 created: tags income accounts 5000/5010/5100/5110 with btw_code (HOOG_VERK_21/LAAG_VERK_9)
- db.rs updated with version 4 migration entry
- src/lib/btw.test.ts: 14+ RED failing tests for pure functions
- src/components/btw/KorIndicator.test.tsx: 3 RED failing threshold tests

## Status
All tasks complete. Tests are RED (expected — btw.ts not yet created). P1 will make them GREEN.

## Key decisions honored
- D-01: No btw.ts yet — P0 only creates the test infrastructure
- D-05: KOR threshold tests use 1_800_000 (€18K) and 2_000_000 (€20K) cent thresholds
- Migration 004 is idempotent (AND btw_code IS NULL guard)

## Commits

| Hash    | Message |
|---------|---------|
| 59dd9a2 | feat(btw): install Vitest test infrastructure |
| 4b8a4da | feat(btw): add migration 004 — tag income accounts with btw_code |
| fb48f83 | test(btw): add RED test stubs for btw.ts pure functions (P0) |

## Deviations from Plan
None — plan executed exactly as written.

Note: `grep -c "HOOG_VERK_21"` returned 2 (not 1 as annotated in the plan) because the string
appears once in the SQL comment block and once in the UPDATE statement. The file is correct.

## Self-Check: PASSED
- vitest.config.ts: FOUND
- src-tauri/migrations/004_btw_income_account_codes.sql: FOUND
- src-tauri/src/db.rs version 4 entry: FOUND (1 match)
- src/lib/btw.test.ts: FOUND
- src/components/btw/KorIndicator.test.tsx: FOUND
- All 3 commits verified in git log
