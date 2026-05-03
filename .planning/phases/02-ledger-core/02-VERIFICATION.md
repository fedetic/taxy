---
phase: 02-ledger-core
verified: 2025-01-28T12:00:00Z
status: passed
score: 26/26 must-haves verified
overrides_applied: 0
re_verification: false
---

# Phase 2: Ledger Core — Verification Report

**Phase Goal:** Implement Ledger Core: Dutch rekeningschema seed, account CRUD, double-entry journal entry form, and fiscal year selector. Users can create/edit accounts, enter journal entries with Σ=0 validation, and switch fiscal years.

**Requirements:** ACCT-01, ACCT-02, ACCT-03, LEDG-01, LEDG-02, FY-01, FY-02

**Verified:** 2025-01-28T12:00:00Z
**Status:** ✅ PASSED
**Re-verification:** No — initial verification

---

## Checklist Results

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 1 | Migration 002 adds `btw_code` to accounts with CHECK constraint | ✅ PASS | `002_ledger_core.sql` line 6–7: `ALTER TABLE accounts ADD COLUMN btw_code TEXT CHECK (btw_code IN ('HOOG_INK_21','LAAG_INK_9','HOOG_VERK_21','LAAG_VERK_9') OR btw_code IS NULL)` |
| 2 | Migration 002 adds `fiscal_year_id` FK to transactions | ✅ PASS | `002_ledger_core.sql` line 9: `ALTER TABLE transactions ADD COLUMN fiscal_year_id INTEGER REFERENCES fiscal_years(id)` |
| 3 | Migration 003 seeds ≥ 40 accounts, INSERT OR IGNORE (idempotent) | ✅ PASS | `003_seed_rekeningschema.sql`: exactly **51** accounts; uses `INSERT OR IGNORE INTO accounts` |
| 4 | 4 BTW accounts pre-linked correctly | ✅ PASS | 1510→HOOG_INK_21 ✓, 1515→LAAG_INK_9 ✓, 1520→HOOG_VERK_21 ✓, 1525→LAAG_VERK_9 ✓ |
| 5 | At least 10 accounts marked is_system=1 | ✅ PASS | **11** system accounts: 1000, 1010, 1100, 1510, 1515, 1520, 1525, 3000, 3200, 4000, 4900 |
| 6 | All money stored as INTEGER cents — no REAL/FLOAT in schema or code | ✅ PASS | Schema comment: "REAL / FLOAT / NUMERIC affinity is FORBIDDEN"; `amount_cents INTEGER` in splits, `excl_amount_cents INTEGER`, `btw_amount_cents INTEGER` in invoices; no REAL/FLOAT anywhere in migrations; no `parseFloat` in lib code |
| 7 | parseDutchAmountToCents uses decimal.js (not parseFloat) | ✅ PASS | `format.ts` imports `Decimal from 'decimal.js'`; uses `new Decimal(normalized).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()`; no parseFloat anywhere in lib/ |
| 8 | createJournalEntry validates Σ=0 server-side (TypeScript, before DB write) | ✅ PASS | `transactions.ts` lines 95–98: validates `splits.length < 2` and `sum !== 0` BEFORE `BEGIN` and any DB write |
| 9 | updateJournalEntry uses DELETE old splits + re-INSERT pattern | ✅ PASS | `transactions.ts` lines 165–172: `DELETE FROM splits WHERE transaction_id = $1` followed by re-INSERT loop |
| 10 | softDeleteAccount checks is_system and existing splits before deleting | ✅ PASS | `accounts.ts` lines 119–142: checks `is_system === 1` (Dutch error), then checks `COUNT(*) FROM splits`, then sets `is_active = 0` |
| 11 | AccountsPage renders account list with code, name, type columns | ✅ PASS | `AccountsPage.tsx`: table headers "Code", "Naam", "Type", "BTW-code"; ViewRow renders `account.code`, `account.name`, `TYPE_LABELS[account.type]` |
| 12 | System accounts show 🔒 / lock indicator, no delete button | ✅ PASS | `ViewRow` line 63–65: renders `🔒` when `account.is_system === 1`; line 87: delete button only rendered when `account.is_system === 0` |
| 13 | Dutch error messages for blocked delete cases | ✅ PASS | `accounts.ts`: "Systeem accounts kunnen niet verwijderd worden." (D-03); "Dit account heeft boekingen; verwijderen niet mogelijk." (D-04) |
| 14 | AccountPicker is a searchable combobox (no external deps) | ✅ PASS | `AccountPicker.tsx`: custom implementation with search `<input>`, filters by code+name; comment "No external dropdown library — fully custom implementation"; no external combobox imports |
| 15 | FiscalYearContext provides activeFiscalYear + setter | ✅ PASS | `FiscalYearContext.tsx`: exposes `{ fiscalYears, activeFiscalYear, setActiveFiscalYear, reloadFiscalYears }` |
| 16 | AppShell shows fiscal year selector | ✅ PASS | `AppShell.tsx` lines 72–98: `<select>` bound to `activeFiscalYear?.id` with all fiscal years as options, plus "+ Nieuw boekjaar" button |
| 17 | ensureCurrentFiscalYear() called in both main.tsx (startup) AND App.tsx onComplete (post-wizard) | ✅ PASS | `main.tsx` line 17: `await ensureCurrentFiscalYear()` in startup flow; `App.tsx` line 36: `await ensureCurrentFiscalYear()` in `onComplete` callback |
| 18 | JournalPage loads transactions filtered by activeFiscalYear.id | ✅ PASS | `JournalPage.tsx` line 30: `getTransactions(activeFiscalYear.id)`; `transactions.ts` line 60: `WHERE fiscal_year_id = $1 AND is_deleted = 0` |
| 19 | Switching fiscal year reloads transaction list (useEffect on activeFiscalYear) | ✅ PASS | `JournalPage.tsx` lines 37–45: `useEffect(() => { ... reload() ... }, [activeFiscalYear])` |
| 20 | JournalEntryForm has D/C toggle per split row | ✅ PASS | `JournalEntryForm.tsx` lines 298–309: button per row that toggles `side` between `'D'` and `'C'` with green/red styling |
| 21 | Balance display shows Debet / Credit / Verschil (three values) | ✅ PASS | `JournalEntryForm.tsx` line 363: `"Debet: {formatCents(debitTotal)} \| Credit: {formatCents(creditTotal)} \| Verschil: {formatCents(balance)}"` — three distinct values displayed |
| 22 | Submit disabled when balance ≠ 0 | ✅ PASS | `JournalEntryForm.tsx` line 385: `disabled={!isBalanced \|\| saving}` on submit button |
| 23 | Date validated against fiscal year start_date / end_date | ✅ PASS | `JournalEntryForm.tsx` line 143: validates `date < fiscalYear.start_date \|\| date > fiscalYear.end_date`; also `min`/`max` HTML attributes on date input (lines 242–243) |
| 24 | Minimum 2 rows enforced | ✅ PASS | `JournalEntryForm.tsx` line 226: `removeRow` guards `if (prev.length <= 2) return prev`; server also throws at `splits.length < 2` |
| 25 | TypeScript check passes (`npx tsc --noEmit`) | ✅ PASS | Exit code 0, no output — zero TypeScript errors |
| 26 | Build passes (`npm run build`) | ✅ PASS | Build succeeded: `✓ built in 1.38s`; dist output 396 KB JS + 24 KB CSS (only CSS `file` property warnings, no errors) |

**Score: 26/26**

---

## Detailed Findings

### Schema & Seed

Migration 002 correctly extends the Phase 1 schema with:
- `btw_code` column on `accounts` with a 4-value CHECK constraint and NULL allowed
- `fiscal_year_id` FK on `transactions` with a covering index `idx_transactions_fiscal_year`

Migration 003 seeds 51 accounts using `INSERT OR IGNORE` (idempotent). 11 accounts are marked `is_system=1`. All 4 BTW accounts have correct btw_code pre-linked. Account count (51) well exceeds the ≥40 requirement.

No REAL/FLOAT/NUMERIC types appear anywhere in the schema — all money columns are INTEGER (eurocents). The schema file contains an explicit prohibition comment: "REAL / FLOAT / NUMERIC affinity is FORBIDDEN".

### Data Layer

`parseDutchAmountToCents` uses `decimal.js` throughout with `ROUND_HALF_UP`. No `parseFloat` appears in any lib file.

`createJournalEntry` validates `splits.length < 2` and `Σ != 0` **before** calling `BEGIN`, making it a true server-side validation that cannot be bypassed by a UI bug.

`updateJournalEntry` follows the documented DELETE-then-reinsert pattern atomically within a transaction.

`softDeleteAccount` correctly blocks: (1) system accounts with Dutch message, (2) accounts with existing splits with Dutch message. Uses `is_active=0` soft delete, not physical DELETE.

### UI — Accounts

`AccountsPage` renders a proper table with Code / Naam / Type / BTW-code columns. System accounts display the 🔒 emoji and the "Verwijderen" button is conditionally hidden (`is_system === 0` guard). Dutch error messages are surfaced through toast notifications.

`AccountPicker` is a fully custom searchable combobox — no external library. Searches by code OR name, supports keyboard navigation (Enter, Space, Escape), click-outside close, and ARIA attributes.

### UI — Fiscal Year

`FiscalYearContext` provides the full context shape including `activeFiscalYear`, `setActiveFiscalYear`, `reloadFiscalYears`, and `fiscalYears[]`. Defaults to most recent year. `AppShell` renders a `<select>` for year switching with a "+ Nieuw boekjaar" button that calls `createFiscalYear`.

`ensureCurrentFiscalYear()` is called in both startup paths: (1) `main.tsx` during `startApp()` for returning users, (2) `App.tsx` `onComplete` callback for new users finishing the wizard.

### UI — Journal

`JournalPage` loads transactions filtered by `activeFiscalYear.id` and re-fetches when `activeFiscalYear` changes via a `useEffect` dependency. Form resets state (hides form, clears editing ID) on year switch.

`JournalEntryForm` shows three balance values (Debet / Credit / Verschil), not a single "Saldo". Submit button uses `disabled={!isBalanced || saving}`. Date input has both HTML `min`/`max` constraints and explicit JS validation that generates a Dutch error message. Minimum 2 rows enforced both in `removeRow` guard and server-side in `createJournalEntry`.

### Build

- `npx tsc --noEmit`: ✅ Exit 0, zero errors
- `npm run build`: ✅ Successful, `✓ built in 1.38s`; only CSS property warnings (not errors)

---

## Requirements Coverage

| REQ-ID | Description | Status | Evidence |
|--------|-------------|--------|----------|
| ACCT-01 | Seeds default Dutch rekeningschema on first launch | ✅ SATISFIED | `003_seed_rekeningschema.sql` — 51 accounts; `ensureCurrentFiscalYear` called at startup |
| ACCT-02 | User can create, edit, and delete grootboekrekeningen | ✅ SATISFIED | `AccountsPage` + `createAccount` / `updateAccount` / `softDeleteAccount` |
| ACCT-03 | User can link account to BTW code | ✅ SATISFIED | `btw_code` column on accounts, editable in `CreateForm` and `EditRow`; `AccountPicker` shows BTW badge |
| LEDG-01 | Create journal entry ≥2 splits, Σ=0 enforced before saving | ✅ SATISFIED | `createJournalEntry` validates before DB; UI disables submit until balanced |
| LEDG-02 | Edit and soft-delete journal entries | ✅ SATISFIED | `updateJournalEntry` (DELETE+reinsert pattern); `softDeleteTransaction` (is_deleted=1) |
| FY-01 | User can switch between fiscal years | ✅ SATISFIED | `AppShell` fiscal year selector; `FiscalYearContext` state management |
| FY-02 | Reports filter by selected fiscal year | ✅ SATISFIED | `getTransactions(fiscal_year_id)` — all queries scoped to active fiscal year |

---

## Anti-Patterns

No blocking anti-patterns found.

- No `TODO`/`FIXME`/`PLACEHOLDER` comments in Phase 2 files
- No stub `return null` or empty implementations
- No `parseFloat` for money parsing
- No hardcoded empty arrays/objects passed to rendering paths

Minor observations (non-blocking):
- `JournalPage.tsx` line 44: `// eslint-disable-next-line react-hooks/exhaustive-deps` suppresses a lint warning on `reload` inside useEffect. This is a valid pattern (reload is defined inside the component and would change every render), but could be improved by wrapping `reload` in `useCallback`. This does not affect correctness.

---

## Behavioral Spot-Checks

| Behavior | Check | Status |
|----------|-------|--------|
| Build produces output | `npm run build` — dist/*.js exists | ✅ PASS |
| TypeScript compiles clean | `npx tsc --noEmit` — exit 0 | ✅ PASS |
| Σ=0 validation fires before DB | Code trace: sum check on line 97-98 before `BEGIN` on line 102 | ✅ PASS |
| seed idempotent | `INSERT OR IGNORE` confirmed in migration header | ✅ PASS |

---

## Human Verification Required

_(None — all items verified programmatically.)_

---

## Overall Verdict

**✅ PASSED — Phase 2 goal fully achieved.**

All 26 checklist items pass. The Ledger Core implements:
1. **Dutch rekeningschema** — 51 accounts seeded, 11 system accounts, 4 BTW accounts pre-linked
2. **Account CRUD** — create/edit/soft-delete with system-account protection and Dutch errors
3. **Double-entry journal entry form** — D/C toggle per row, Σ=0 validation before save, submit gated on balance
4. **Fiscal year selector** — context-based state, AppShell selector, auto-reload on switch
5. **Build** — TypeScript clean, Vite build successful

---

_Verified: 2025-01-28T12:00:00Z_
_Verifier: gsd-verifier (automated)_
