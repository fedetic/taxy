---
phase: "02"
plan: "P4"
subsystem: "ledger-core"
tags: [journal, double-entry, splits, form, soft-delete, dutch-locale, fiscal-year-filter]
dependency-graph:
  requires: [02-P1, 02-P2, 02-P3]
  provides: [JournalPage, JournalEntryForm]
  affects: [all-reporting-pages]
tech-stack:
  added: []
  patterns: [inline-edit, double-entry splits table, useMemo balance computation, Dutch amount parsing]
key-files:
  created:
    - src/components/journal/JournalEntryForm.tsx
  modified:
    - src/components/journal/JournalPage.tsx
decisions:
  - "D-05: Minimum 2 split rows enforced both in UI (removeRow guard) and server (createJournalEntry)"
  - "D-06: parseDutchAmountToCents used for all amount parsing; no parseFloat"
  - "D-08: Inline edit — editingId state replaces transaction row with JournalEntryForm"
  - "D-12: Date range validated via min/max HTML attrs plus validate() before submit"
  - "D-14: Reference auto-generated server-side in createJournalEntry(); shown read-only on edit"
  - "D-15: Debit=positive, Credit=negative; Σ=0 guard: submit disabled when isBalanced===false"
  - "balance display split into Debet/Credit/Verschil (three values, not single Saldo)"
metrics:
  duration: "~3 minutes"
  completed: "2026-05-02T15:37:38Z"
  tasks-completed: 2
  files-changed: 2
---

# Phase 2 Plan P4: Journal Entry Form Summary

**One-liner:** Full double-entry journal page with inline edit, Σ=0 splits form, Dutch amount input, fiscal-year-scoped transaction list, and soft delete.

## What Was Built

### Task 1 — JournalPage (stub replaced)

Replaced the 9-line stub at `src/components/journal/JournalPage.tsx` with a complete 160-line component:

- **Transaction list**: loads `getTransactions(activeFiscalYear.id)` on mount and on fiscal-year change; displays reference, description, date, and indented splits (D/C color-coded)
- **Fiscal year filter** (D-11): `useEffect` depends on `activeFiscalYear`; switches reload list automatically without page navigation
- **Soft delete**: `window.confirm` → `softDeleteTransaction(id)` → reload; toast on success/error
- **Inline edit** (D-08): `editingId` state swaps the transaction row for a `<JournalEntryForm>` in-place
- **New entry toggle**: "+ Nieuwe boeking" button shows/hides form; clears `editingId`
- **Guard**: if `activeFiscalYear === null` (context loading), renders "Selecteer een boekjaar" message

### Task 2 — JournalEntryForm

Created `src/components/journal/JournalEntryForm.tsx` with:

- **Props**: `accounts`, `fiscalYear`, optional `initialData` (pre-fill for edit), `onSave`, `onCancel`
- **Splits table**: dynamic rows with `AccountPicker`, D/C toggle button, Dutch amount input, memo field, remove button (disabled at ≤2 rows per D-05)
- **BTW badge**: auto-populated from `account.btw_code` when account selected
- **Live balance** (useMemo): `debitTotal`, `creditTotal`, `balance`; displays as "Debet: €X | Credit: €Y | Verschil: €Z ✓"
- **Submit guard**: button disabled when `!isBalanced || saving`
- **Validation**: date required + FY range check, description required + ≤255 chars, account + amount per row, Σ=0 check
- **Submit**: `createJournalEntry` (new) or `updateJournalEntry` (edit); reference preserved on update (D-14)
- **Amount parsing**: `parseDutchAmountToCents` throughout — zero `parseFloat` usage
- **Edit pre-fill**: `formatAmountFromCents` converts cents to "100,50" Dutch string
- **New defaults**: today's date clamped to fiscal year bounds; 2 empty rows (D row + C row)

## Verification Results

```
npx tsc --noEmit        → exit 0 ✓
npm run build           → exit 0 ✓ (2 pre-existing Tailwind CSS warnings, unrelated)
: any types in JournalPage     → 0 ✓
: any types in JournalEntryForm → 0 ✓
parseFloat usage        → 0 ✓
parseDutchAmountToCents → 7 occurrences ✓
isBalanced on disabled  → present ✓
```

## Deviations from Plan

None — plan executed exactly as written. Both tasks committed in a single commit because `JournalPage` imports `JournalEntryForm` and they only compile together.

## Known Stubs

None — all data flows are wired: `getTransactions`, `getActiveAccounts`, `createJournalEntry`, `updateJournalEntry`, `softDeleteTransaction` all call real SQLite via Tauri.

## Threat Flags

No new security surface introduced. All threats from the plan's threat model are addressed:
- Balance computation uses `parseDutchAmountToCents` (Decimal.js, integer cents) — no float arithmetic
- Date range enforced client-side via `validate()` (acceptable for single-user desktop app)
- All DB values via positional parameters in `transactions.ts` — no string interpolation
- React JSX escapes all rendered strings — no XSS risk
- `updateJournalEntry` uses `WHERE id = $3 AND is_deleted = 0` — soft-deleted records cannot be edited

## Self-Check: PASSED

- `src/components/journal/JournalPage.tsx` — FOUND ✓
- `src/components/journal/JournalEntryForm.tsx` — FOUND ✓
- Commit `45dce96` — FOUND ✓
