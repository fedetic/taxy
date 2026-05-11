# Phase 09 Plan 01 — Summary

**Plan:** 09-01 Weekend Shift in getBtwDeadline()
**Status:** Complete
**Tests:** 30/30 passing
**Commit:** cf4993f

## What Was Built

Weekend-shift logic added to `getBtwDeadline()` in `src/lib/btw.ts`. When the computed deadline falls on a Saturday or Sunday it now advances to the following Monday.

```typescript
const d = new Date(deadlineYear, nextMonth, 0)
// D-01 Phase 9: weekend shift — zaterdag (6) of zondag (0) → verschuift naar maandag
while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
return d
```

`getDaysUntilDeadline()` and `BtwPage.tsx` deadline display benefit automatically because they call `getBtwDeadline()` internally.

## Changes Made

### `src/lib/btw.test.ts`
- Fixed existing Q4 test: `getBtwDeadline(2025, 4)` → `getBtwDeadline(2024, 4)` (Jan 31 2026 = Saturday would break with the new shift)
- Added 5 new tests: 4 shift cases (Q4-2025 Sat, Q1-2023 Sun, Q2-2022 Sun, Q3-2021 Sun) + 1 weekday no-shift (Q2-2025 Thu)

### `src/lib/btw.ts`
- `getBtwDeadline()`: 2-line weekend shift via while loop

## Test Results

| Test File | Tests | Result |
|-----------|-------|--------|
| btw.test.ts | 20 | ✅ All pass |
| KorIndicator.test.tsx | 3 | ✅ No regressions |
| import.test.ts | 7 | ✅ No regressions |
| **Total** | **30** | **✅ GREEN** |

## Requirement Coverage

| ID | Status |
|----|--------|
| BTW-06 | ✅ Covered — deadline adjusted for weekends |
