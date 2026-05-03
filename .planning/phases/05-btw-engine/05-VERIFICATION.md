---
phase: 05-btw-engine
verified: 2025-06-20T13:00:00Z
status: passed
score: 5/5 must-haves verified
overrides_applied: 0
---

# Phase 5: BTW Engine Verification Report

**Phase Goal:** Implement a complete BTW (VAT) engine for Dutch eenmanszaken: rubriek calculations from tagged splits, period management (Open/Vergrendeld/Ingediend), prefilled OB-aangifte form, KOR indicator, and deadline countdown.
**Verified:** 2025-06-20T13:00:00Z
**Status:** PASSED ✓
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| #   | Truth                                                                 | Status     | Evidence                                                                                 |
|-----|-----------------------------------------------------------------------|------------|------------------------------------------------------------------------------------------|
| 1   | BTW-01: Rubriek totals from btw_code tags; live for draft, frozen for final/submitted | ✓ VERIFIED | `mapRowsToRubrieken()` + `calcRubriekenLive()` in btw.ts; D-01 dual path in BtwPage.tsx |
| 2   | BTW-02: Period management Open/Vergrendeld/Ingediend with lock/submit workflow | ✓ VERIFIED | `statusLabel`, `lockBtwPeriod`, `submitBtwPeriod` in btw.ts; handleLock/handleSubmit in BtwPage.tsx |
| 3   | BTW-03: OB-aangifte prefill with all 6 rubrieken (1a/1b/1e/5a/5b/5c) | ✓ VERIFIED | AangifteForm.tsx renders all 6 rows in Dutch OB table; wired via BtwPage rubrieken prop |
| 4   | BTW-04: KOR indicator — null ≤€18K, orange warning €18K–€20K, red exceeded >€20K | ✓ VERIFIED | `getKorStatus()` thresholds correct; KorIndicator.tsx renders 3 states; 3 tests pass    |
| 5   | BTW-05: Deadline countdown and quarter navigation                      | ✓ VERIFIED | `getDaysUntilDeadline()` + 4-branch display in BtwPage.tsx; PeriodSelector with D-09 guard |

**Score:** 5/5 truths verified

---

### Required Artifacts

| Artifact                                              | Expected                             | Status     | Details                                                      |
|-------------------------------------------------------|--------------------------------------|------------|--------------------------------------------------------------|
| `src/lib/btw.ts`                                      | Data layer, 17 exports               | ✓ VERIFIED | 17 exports confirmed (`grep -c "^export"` = 17)             |
| `src/lib/btw.test.ts`                                 | Unit tests, all pass                 | ✓ VERIFIED | 15 tests pass (mapRowsToRubrieken, dates, KOR, deadline)     |
| `src/components/btw/BtwPage.tsx`                      | Main orchestrator                    | ✓ VERIFIED | 189 lines; D-01/D-04/D-10 all implemented                   |
| `src/components/btw/PeriodSelector.tsx`               | Quarter navigation                   | ✓ VERIFIED | prev/next with D-09 disabled guard for current/future quarter |
| `src/components/btw/KorIndicator.tsx`                 | KOR banner component                 | ✓ VERIFIED | null/warning/exceeded states; orange/red styling             |
| `src/components/btw/AangifteForm.tsx`                 | OB-aangifte table                    | ✓ VERIFIED | All 6 rubrieken rows; lock/submit action buttons by status   |
| `src/components/btw/KorIndicator.test.tsx`            | Threshold tests                      | ✓ VERIFIED | 3 tests pass                                                 |
| `src/App.tsx`                                         | `/btw-aangifte` route                | ✓ VERIFIED | `<Route path="btw-aangifte" element={<BtwPage />} />` at line 58 |
| `src/components/layout/AppShell.tsx`                  | BTW Aangifte nav item                | ✓ VERIFIED | `{ label: 'BTW Aangifte', to: '/btw-aangifte' }` at line 19 |
| `src-tauri/migrations/004_btw_income_account_codes.sql` | Income account btw_code migration  | ✓ VERIFIED | Sets HOOG_VERK_21/LAAG_VERK_9 on account codes 5000/5010/5100/5110 |
| `src-tauri/src/db.rs`                                 | Migration 004 registered             | ✓ VERIFIED | `include_str!("../migrations/004_btw_income_account_codes.sql")` at line 30 |

---

### Key Link Verification

| From                      | To                              | Via                                   | Status     | Details                                                             |
|---------------------------|---------------------------------|---------------------------------------|------------|---------------------------------------------------------------------|
| `BtwPage.tsx`             | `btw.ts` (calcRubriekenLive)    | import + useCallback loadData         | ✓ WIRED    | D-01 dual path: draft → live calc, final/submitted → frozen columns |
| `BtwPage.tsx`             | `btw.ts` (ensureBtwPeriod)      | import + loadData top                 | ✓ WIRED    | D-04 called unconditionally on every load                          |
| `BtwPage.tsx`             | `btw.ts` (getKorOmzetAnnual)    | import + setKorOmzet in loadData      | ✓ WIRED    | Annual omzet fetched and passed to KorIndicator                    |
| `BtwPage.tsx`             | `KorIndicator.tsx`              | prop `annualOmzet={korOmzet}`         | ✓ WIRED    | korOmzet state flows from DB to component                          |
| `BtwPage.tsx`             | `AangifteForm.tsx`              | props rubrieken/status/onLock/onSubmit | ✓ WIRED   | Conditional render: only when rubrieken && period && !loading       |
| `BtwPage.tsx`             | `PeriodSelector.tsx`            | onChange sets year/quarter state      | ✓ WIRED    | State change triggers useEffect → loadData(year, quarter)          |
| `lockBtwPeriod()`         | `btw_periods` (SQL UPDATE)      | calcRubriekenLive → frozen columns    | ✓ WIRED    | All 8 rubriek columns written + status='final' + locked_at         |
| `submitBtwPeriod()`       | `btw_periods` (SQL UPDATE)      | status='submitted'                    | ✓ WIRED    | WHERE status='final' guard prevents double-submit                  |
| `App.tsx`                 | `BtwPage.tsx`                   | import + `<Route path="btw-aangifte">`| ✓ WIRED    | Route wired at line 15 (import) and line 58 (Route element)        |
| `AppShell.tsx`            | `/btw-aangifte`                 | navItems array entry                  | ✓ WIRED    | Nav item present at line 19                                        |
| Migration 004             | `db.rs`                         | include_str! macro                    | ✓ WIRED    | Registered in migrations array at line 30                          |

---

### Data-Flow Trace (Level 4)

| Artifact         | Data Variable | Source                              | Produces Real Data | Status      |
|------------------|---------------|-------------------------------------|--------------------|-------------|
| `AangifteForm`   | `rubrieken`   | calcRubriekenLive → SQL LIVE_RUBRIEK_SQL | Yes (DB query) | ✓ FLOWING  |
| `AangifteForm`   | `rubrieken`   | btw_periods columns (frozen path)   | Yes (DB SELECT)    | ✓ FLOWING   |
| `KorIndicator`   | `annualOmzet` | getKorOmzetAnnual → SUM(r1a+r1b)    | Yes (DB query)     | ✓ FLOWING   |
| `BtwPage`        | `daysUntil`   | getDaysUntilDeadline() pure fn      | Yes (computed)     | ✓ FLOWING   |

---

### Behavioral Spot-Checks

| Behavior                                          | Command                                                | Result          | Status  |
|---------------------------------------------------|--------------------------------------------------------|-----------------|---------|
| All 18 tests pass                                 | `npx vitest run`                                       | 18/18 passed    | ✓ PASS  |
| Build exits 0                                     | `npm run build`                                        | ✓ built in 1.65s| ✓ PASS  |
| btw.ts exports exactly 17 symbols                 | `grep -c "^export" src/lib/btw.ts`                    | 17              | ✓ PASS  |
| /btw-aangifte route in App.tsx                    | `grep -c "btw-aangifte" src/App.tsx`                  | 1               | ✓ PASS  |
| BTW Aangifte nav item in AppShell                 | `grep "BTW Aangifte" src/components/layout/AppShell.tsx` | match at line 19 | ✓ PASS |

---

### Requirements Coverage

| Requirement | Description                                               | Status      | Evidence                                                       |
|-------------|-----------------------------------------------------------|-------------|----------------------------------------------------------------|
| BTW-01      | Rubriek totals from btw_code tags; live/frozen by status | ✓ SATISFIED | mapRowsToRubrieken + calcRubriekenLive + lockBtwPeriod; D-01 dual path in BtwPage.tsx |
| BTW-02      | Period management Open/Vergrendeld/Ingediend              | ✓ SATISFIED | statusLabel map; ensureBtwPeriod/lockBtwPeriod/submitBtwPeriod; handleLock/handleSubmit with confirm guards |
| BTW-03      | OB-aangifte prefill with all 6 rubrieken                  | ✓ SATISFIED | AangifteForm.tsx: rows 1a, 1b, 1e, 5a, 5b, 5c all rendered in Dutch OB table format |
| BTW-04      | KOR indicator: null/orange/red at €18K/€20K thresholds   | ✓ SATISFIED | getKorStatus() thresholds exact; KorIndicator.tsx three render states; 3 unit tests |
| BTW-05      | Deadline countdown and quarter navigation                 | ✓ SATISFIED | getDaysUntilDeadline() + 4 display branches; PeriodSelector prev/next with D-09 disabled guard |

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None | — | — | — | Clean implementation; no TODOs, placeholders, or stub returns found |

Notable: `getKorOmzetAnnual()` filters `status != 'draft'` — only locked/submitted periods contribute to KOR calculation. This is intentional (only finalised figures count toward the annual threshold), not a stub.

---

### Human Verification Required

No items require human verification. All success criteria are verifiable programmatically and confirmed above.

---

### Gaps Summary

No gaps. All 5 must-haves are fully verified:

- **BTW-01**: mapRowsToRubrieken correctly maps all 6 rubriek slots from btw_code × account_type combinations. calcRubriekenLive executes real SQL with COALESCE(s.btw_code, a.btw_code) fallback. BtwPage implements D-01 dual path cleanly.
- **BTW-02**: Three-state period lifecycle (draft→final→submitted) is complete with DB functions, status guards, and confirm-gated UI handlers.
- **BTW-03**: AangifteForm renders the complete Dutch OB table with all 6 rubrieken (1a, 1b, 1e, 5a, 5b, 5c) and conditional action buttons per status.
- **BTW-04**: KOR thresholds at exactly €18,000 and €20,000 are correct per getKorStatus(); KorIndicator renders null/orange/red states. 3 dedicated tests pass.
- **BTW-05**: getDaysUntilDeadline() computes calendar days correctly (tests for Q1/Q4 deadlines pass). BtwPage renders 4 deadline branches. PeriodSelector blocks navigation past current quarter (D-09).

**Overall Verdict: VERIFIED** ✅

---

_Verified: 2025-06-20T13:00:00Z_
_Verifier: gsd-verifier (automated)_
