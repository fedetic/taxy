---
phase: "03"
plan: "P1"
subsystem: "data-layer"
tags: ["grootboek", "invoices", "date-presets", "transaction-picker", "sqlite", "typescript"]
dependency_graph:
  requires: ["02-P4"]
  provides: ["grootboek-query", "invoice-crud", "date-presets", "transaction-picker"]
  affects: ["03-P2", "03-P3"]
tech_stack:
  added: []
  patterns: ["partial-update-index-counting", "soft-delete", "window-function-sql", "searchable-combobox"]
key_files:
  created:
    - src/lib/datePresets.ts
    - src/lib/grootboek.ts
    - src/lib/invoices.ts
    - src/components/facturen/TransactionPicker.tsx
  modified: []
decisions:
  - "D-11: Used 'transaction_id' in input key-presence check (not !== undefined) to allow explicit null for unlinking"
  - "D-09: Soft delete only — softDeleteInvoice sets is_deleted=1, never hard DELETE"
  - "D-03: Window function SUM() OVER (ROWS UNBOUNDED PRECEDING) for signed running balance"
metrics:
  duration: "~20 minutes"
  completed: "2026-05-02"
  tasks_completed: 3
  files_created: 4
  files_modified: 1
---

# Phase 3 Plan P1: Data Layer + Shared Component Summary

## One-liner

Invoice CRUD layer, grootboek window-function query, date-preset utility, and searchable TransactionPicker combobox for journal-entry linking.

## What Was Built

### Task 1 — `src/lib/datePresets.ts` + `src/lib/grootboek.ts`

- **datePresets.ts**: `getPresetRange(preset, fy)` returns `{ from, to }` ISO-8601 date strings for `year` (full fiscal year), `quarter` (current calendar quarter), or `month` (current calendar month).
- **grootboek.ts**: `GrootboekEntry` interface + `getGrootboekEntries(accountId, from, to)` using `SUM(s.amount_cents) OVER (ORDER BY t.date ASC, s.id ASC ROWS UNBOUNDED PRECEDING)` window function (confirmed SQLite 3.45.1 compatible). Returns oldest-first with cumulative signed running balance.

### Task 2 — `src/lib/invoices.ts`

Full invoice data-access layer following the `accounts.ts` partial-update pattern:

- `Invoice` interface: `id`, `direction` (SENT/RECEIVED), `factuurnummer`, `date`, `counterparty`, `excl_amount_cents`, `btw_amount_cents`, `btw_rate_pct` (0|9|21), `transaction_id`, `is_deleted`, `created_at`
- `getInvoices(direction, dateRange?)` — non-deleted, newest-first, optional date range filter
- `createInvoice(input)` — INSERT returning `lastInsertId`
- `updateInvoice(id, input)` — partial update with D-11 key-presence check for `transaction_id`
- `softDeleteInvoice(id)` — sets `is_deleted = 1` (D-09)

### Task 3 — `src/components/facturen/TransactionPicker.tsx`

Searchable combobox cloned from `AccountPicker.tsx` with:

- `TransactionSummary` exported interface (`id`, `reference`, `date`, `description`)
- Always-first "Geen koppeling" null option (selecting calls `onChange(null)`)
- Label format: `#${reference ?? '?'} — ${date} — ${description}` with CSS `truncate`
- Search filters on reference, date, and description
- Click-outside close, keyboard support (Enter/Space/Escape)
- Dutch strings: placeholder `"Zoek boeking…"`, empty state `"Geen boekingen gevonden"`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed undefined lastInsertId type error in createInvoice**
- **Found during:** TypeScript verification after Task 2 commit
- **Issue:** `db.execute()` returns `QueryResult` where `lastInsertId` is typed `number | undefined` in `@tauri-apps/plugin-sql`, causing TS2322 error when returning it as `number`
- **Fix:** Added guard — throws Dutch error `'Invoice aanmaken mislukt: geen lastInsertId teruggegeven'` if undefined, otherwise returns the value
- **Files modified:** `src/lib/invoices.ts`
- **Commit:** de693b5

## Verification Results

| Check | Result |
|-------|--------|
| `tsc --noEmit` | ✅ Zero errors |
| `grootboek.ts` exports ≥ 2 | ✅ 2 (interface + function) |
| `invoices.ts` exports ≥ 6 | ✅ 8 (types + functions) |
| `datePresets.ts` exports ≥ 2 | ✅ 2 (type + function) |
| `TransactionPicker.tsx` exports ≥ 2 | ✅ 2 (interface + component) |
| No new migration files | ✅ Confirmed — 001, 002, 003 only |
| D-11 key-presence check | ✅ `'transaction_id' in input` present |
| Window function SQL | ✅ `ROWS UNBOUNDED PRECEDING` present |

## Known Stubs

None — this is a pure data layer / component plan. No UI rendering or data wiring yet; those are in P2 and P3.

## Threat Flags

No new security-relevant surface introduced. All DB queries use parameterised `$N` placeholders — no string concatenation of user input into SQL.

## Commits

| Hash | Type | Description |
|------|------|-------------|
| 4f2e68b | feat | Add datePresets utility and grootboek query helper |
| b953bae | feat | Add invoice CRUD data layer |
| d7675fc | feat | Add TransactionPicker component |
| de693b5 | fix | Handle undefined lastInsertId in createInvoice |

## Self-Check: PASSED
