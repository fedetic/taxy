---
phase: "02"
plan: "P1"
subsystem: "ledger-core"
tags: ["sqlite", "migrations", "data-layer", "accounts", "fiscal-years", "transactions", "dutch-accounting"]
dependency_graph:
  requires: ["01-P1", "01-P2", "01-P3"]
  provides: ["02-P2", "02-P3", "02-P4"]
  affects: ["src/lib/accounts.ts", "src/lib/fiscalYears.ts", "src/lib/transactions.ts", "src/lib/format.ts"]
tech_stack:
  added: ["decimal.js (money parsing)", "Intl.NumberFormat nl-NL"]
  patterns: ["ALTER TABLE migrations", "INSERT OR IGNORE seed", "BEGIN/COMMIT/ROLLBACK transactions", "soft delete (is_active/is_deleted)", "positional SQL parameters"]
key_files:
  created:
    - src-tauri/migrations/002_ledger_core.sql
    - src-tauri/migrations/003_seed_rekeningschema.sql
    - src/lib/format.ts
    - src/lib/accounts.ts
    - src/lib/fiscalYears.ts
    - src/lib/transactions.ts
  modified:
    - src-tauri/src/db.rs
decisions:
  - "D-02: BTW accounts 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9 pre-linked in seed"
  - "D-03/D-04: System account protection and split-conflict guard enforced in TypeScript (softDeleteAccount)"
  - "D-06: decimal.js for Dutch comma parsing; parseDutchAmountToCents throws on negative/empty"
  - "D-14: Sequential reference number per fiscal year generated via MAX(CAST(reference AS INTEGER))+1"
  - "D-15: Debit=positive cents, Credit=negative cents; Σ=0 enforced before BEGIN in createJournalEntry"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-02"
  tasks_completed: 3
  files_created: 6
  files_modified: 1
---

# Phase 2 Plan P1: Migration + Seed + Data Layer Summary

**One-liner:** SQLite migrations add btw_code/fiscal_year_id columns, seed 51 Dutch rekeningschema accounts (11 system), and TypeScript data-access layer implements full account/fiscal-year/transaction CRUD with Σ=0 enforcement and soft deletes.

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | SQL migrations 002+003 + db.rs update | `cd4ce6d` | 002_ledger_core.sql, 003_seed_rekeningschema.sql, db.rs |
| 2 | format.ts — Dutch money utilities | `434c756` | src/lib/format.ts |
| 3 | Data access layer (accounts, fiscalYears, transactions) | `0872c19` | src/lib/accounts.ts, src/lib/fiscalYears.ts, src/lib/transactions.ts |

## What Was Built

### Migration 002 (`002_ledger_core.sql`)
- `ALTER TABLE accounts ADD COLUMN btw_code TEXT` with CHECK constraint limiting to the 4 valid BTW codes
- `ALTER TABLE transactions ADD COLUMN fiscal_year_id INTEGER REFERENCES fiscal_years(id)` (nullable per SQLite ALTER TABLE constraint)
- Index on `transactions(fiscal_year_id)` for efficient fiscal year filtering

### Migration 003 (`003_seed_rekeningschema.sql`)
- 51 Dutch rekeningschema accounts inserted with `INSERT OR IGNORE` (idempotent)
- Covers 0xxx–8xxx range: vaste activa, vlottende activa, verplichtingen, eigen vermogen, omzet, kosten
- 11 system accounts (`is_system=1`): Kas, Bank, Debiteuren, BTW accounts (×4), Crediteuren, Te betalen belastingen, Eigen vermogen, Tussenrekening privé
- 4 BTW accounts pre-linked per D-02: 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9

### `src/lib/format.ts`
- `parseDutchAmountToCents(input)`: handles "1.234,56" and "1234,56" and "1234.56" → integer cents via decimal.js
- `formatCents(cents)`: `Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })` → "€ 1.234,56"

### `src/lib/accounts.ts`
- `getAccounts()`: all accounts ordered by code
- `getActiveAccounts()`: only active accounts (for pickers)
- `createAccount(input)`: inserts non-system account (is_system=0)
- `updateAccount(id, input)`: system accounts restricted to name/description only (D-03)
- `softDeleteAccount(id)`: blocks system accounts (D-03) and accounts with splits (D-04) with Dutch errors

### `src/lib/fiscalYears.ts`
- `getFiscalYears()`: all fiscal years ascending
- `createFiscalYear(year)`: inserts with YYYY-01-01/YYYY-12-31 dates
- `ensureCurrentFiscalYear()`: idempotent seed of current calendar year on startup (D-14)

### `src/lib/transactions.ts`
- `getTransactions(fiscal_year_id)`: non-deleted transactions with splits, newest first
- `createJournalEntry(input)`: validates Σ=0, generates sequential reference, wraps in BEGIN/COMMIT/ROLLBACK
- `updateJournalEntry(id, input)`: UPDATE header + DELETE+reinsert splits in transaction
- `softDeleteTransaction(id)`: sets is_deleted=1 only (splits preserved for audit, D-12)

## Deviations from Plan

None — plan executed exactly as written.

## Verification Results

1. **Rust compiles cleanly:** `~/.cargo/bin/cargo check` → exit 0 ✅
2. **Migration files exist:** 001, 002, 003 all present in `src-tauri/migrations/` ✅
3. **Account count:** 51 rows in 003 seed ✅
4. **TypeScript compiles:** `npx tsc --noEmit` → exit 0 ✅
5. **System accounts:** 11 accounts with `is_system=1` ✅
6. **BTW pre-links:** 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9 ✅

## Known Stubs

None — all functions are fully implemented. No placeholder data or TODO markers.

## Threat Flags

No new network endpoints or trust boundaries introduced. All SQL uses positional parameters ($N) — no string interpolation possible. Foreign key enforcement inherited from getDb() PRAGMA foreign_keys = ON.

## Self-Check: PASSED

Files verified:
- `src-tauri/migrations/002_ledger_core.sql` ✅
- `src-tauri/migrations/003_seed_rekeningschema.sql` ✅
- `src/lib/format.ts` ✅
- `src/lib/accounts.ts` ✅
- `src/lib/fiscalYears.ts` ✅
- `src/lib/transactions.ts` ✅
- `src-tauri/src/db.rs` (modified) ✅

Commits verified:
- `cd4ce6d` feat(02-P1): migrations ✅
- `434c756` feat(02-P1): format.ts ✅
- `0872c19` feat(02-P1): data access layer ✅
