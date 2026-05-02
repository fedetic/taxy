# Phase 2: Ledger Core - Context

**Gathered:** 2026-05-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 2 delivers the complete Dutch double-entry accounting engine: a seeded chart of accounts (~50 accounts, standard 4-digit numbering), full journal entry CRUD with Σ=0 enforcement, and fiscal year management. No report views or invoice tracking are built here — only the data model and business logic that all later phases depend on.

</domain>

<decisions>
## Implementation Decisions

### Chart of Accounts — Seeding (ACCT-01)
- **D-01:** Seed approximately 50 accounts covering all standard Dutch categories (activa, passiva, eigen vermogen, omzet, kosten). Standard 4-digit numbering: 0xxx–9xxx (e.g. 1000 Kas, 1010 Bank, 1300 Debiteuren, 4000 Omzet diensten, 7000 Kantoorkosten).
- **D-02:** Flat list (no parent/child hierarchy in the database). Agent decides whether to include grouping comments in the seed SQL for readability. Phase 3 report queries work directly on the flat account type (ASSET/LIABILITY/EQUITY/INCOME/EXPENSE).
- **D-03:** BTW-linked accounts are pre-configured at seed time. At minimum: 1510 BTW te vorderen → `HOOG_INK_21`, 1520 BTW te betalen → `HOOG_VERK_21`. Agent may add additional pre-links for 9% (`LAAG_INK_9`, `LAAG_VERK_9`) and 0% codes on relevant accounts.
- **D-04:** System-seeded accounts carry `is_system = 1`. These cannot be deleted — only renamed. User-created accounts have `is_system = 0`.

### Account CRUD (ACCT-02, ACCT-03)
- **D-05:** Deleting an account that has any journal entry splits referencing it is **blocked** with a Dutch error message: *"Dit account heeft boekingen; verwijderen niet mogelijk."* The user must re-assign or delete the entries first.
- **D-06:** System accounts (`is_system = 1`) cannot be deleted — only renamed and re-described. The UI must hide/disable the delete button for system accounts.
- **D-07:** Account form fields: code (unique 4-digit TEXT), name, account type (ASSET/LIABILITY/EQUITY/INCOME/EXPENSE), BTW code (optional — linked to `btw_code` CHECK constraint values in splits).

### Journal Entry Form (LEDG-01, LEDG-02)
- **D-08:** Journal entry form uses a single table layout. Each split row contains: account picker (searchable by code or name), memo/description field, amount (positive decimal), and a Debet/Credit toggle. Minimum 2 rows always visible. User adds more with a "+ Regel toevoegen" button.
- **D-09:** A live running total is shown below the table at all times: "Debet: €X,XX | Credit: €Y,YY | Verschil: €Z,ZZ". The "Opslaan" (save) submit button is disabled whenever Verschil ≠ 0. No separate on-submit error toast for unbalanced entries — the live display makes the problem visible before submission.
- **D-10:** Amounts in the form are entered as euros with decimal separator (e.g. "123,45"). Conversion to INTEGER eurocents happens on submit: multiply by 100, round to nearest integer. Use `decimal.js` for this conversion — never JavaScript `number` arithmetic.
- **D-11:** Editing an existing journal entry uses the same form, pre-filled inline (click a field in the entry list to enter edit mode). No separate modal or page.
- **D-12:** Soft-delete: clicking "Verwijderen" on a journal entry sets `is_deleted = 1`. The entry is hidden from normal views but preserved in the database. No hard delete.

### Fiscal Year Management (FY-01, FY-02)
- **D-13:** A global fiscal year selector (dropdown) lives in the sidebar or header, visible on all pages. Changing the selected year immediately re-fetches all data for that year across all views.
- **D-14:** On first launch (after setup wizard), the current calendar year is seeded as the only fiscal year. Example: if the app is launched in 2026, `fiscal_years` row is inserted for year=2026, start_date='2026-01-01', end_date='2026-12-31'. Additional years are created manually by the user.
- **D-15:** The currently selected fiscal year is stored in React state (not the database). It defaults to the most recent year on app load. Switching years triggers re-queries with `WHERE date BETWEEN fiscal_year.start_date AND fiscal_year.end_date`.

### the agent's Discretion
- Account hierarchy display (grouping by type with section headers in the list) — agent decides the cleanest presentation.
- Exact set of pre-linked BTW accounts beyond the two specified in D-03 — agent uses judgment for LAAG rates.
- Fiscal year selector placement (sidebar vs. header) — agent decides based on Phase 1's `AppShell` layout.
- Number of accounts in the ~50 seed — agent targets 45–55; quality over quantity.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project & Requirements
- `.planning/PROJECT.md` — Project scope, constraints, and core value
- `.planning/REQUIREMENTS.md` — Phase 2 requirements: ACCT-01–03, LEDG-01–02, FY-01–02

### Architecture & Stack
- `.planning/research/ARCHITECTURE.md` — Transaction+splits data model, full DDL, BTW rubriek mapping, build order
- `.planning/research/STACK.md` — Tauri v2, SQLite plugin, decimal.js for money arithmetic
- `.planning/research/PITFALLS.md` — INTEGER cents, FK per connection, soft deletes, single-instance lock

### Existing Phase 1 Code (integration baseline)
- `src/lib/db.ts` — `getDb()` singleton with pragma enforcement — MUST use for all DB calls
- `src/lib/settings.ts` — Settings key-value helpers pattern — follow for consistent DB access
- `src-tauri/migrations/001_initial_schema.sql` — Schema already created; Phase 2 only seeds data (INSERT) and may add Phase 2-specific SQL functions
- `src/components/layout/AppShell.tsx` — Existing sidebar + routing shell; fiscal year selector goes here
- `src/App.tsx` — App root with HashRouter; add Phase 2 routes here

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/db.ts` — `getDb()` returns the singleton `Database` instance; all Phase 2 queries must go through this
- `src/lib/settings.ts` — Pattern for typed DB helpers (`getSetting`, `setSetting`); replicate for `accounts.ts`, `transactions.ts`, `fiscalYears.ts`
- `src/hooks/useSettings.ts` — Hook pattern: `useState` + `useEffect` + direct DB call; replicate for `useAccounts`, `useFiscalYears`, `useJournalEntries`

### Established Patterns
- Money is always `INTEGER` eurocents in the DB. Convert from user input with `decimal.js` on write; divide by 100 for display.
- All DB access is raw SQL via `db.execute()` / `db.select<T[]>()`. No ORM.
- Soft delete: `is_deleted = 1` flag, never `DELETE FROM`. Filter with `WHERE is_deleted = 0` in all normal queries.
- Settings key-value upsert pattern: `INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)`.

### Integration Points
- Phase 2 seeds the `accounts` and `fiscal_years` tables (created in Phase 1 migration, empty until now).
- The `transactions` and `splits` tables (also from Phase 1 schema) are populated for the first time in Phase 2.
- The global fiscal year selector added to `AppShell.tsx` in Phase 2 is consumed by Phase 3 (ledger view), Phase 4 (reports), and Phase 5 (BTW).
- `accounts` table's `btw_code` column drives Phase 5's rubriek aggregation — the link must be correct from Phase 2 onwards.

</code_context>

<specifics>
## Specific Ideas

- Dutch UI labels throughout: "Debet", "Credit", "Verschil", "Opslaan", "Verwijderen", "+ Regel toevoegen", "Dit account heeft boekingen; verwijderen niet mogelijk."
- Account picker in journal entry form should be searchable by both code and name (e.g. typing "bank" or "1010" both find "1010 Bank").
- Live balance display format: "Debet: €1.234,56 | Credit: €1.234,56 | Verschil: €0,00" — Dutch number formatting (dot as thousands separator, comma as decimal separator).

</specifics>

<deferred>
## Deferred Ideas

- Account import from CSV — importing chart of accounts from e-boekhouden or another source is Phase 6 scope.
- Period close / audit lock — soft "submitted" BTW status is sufficient for v1; formal period locking is v2.
- Account re-assignment wizard — helping users move entries from one account to another before deleting is a UX nicety; out of scope for Phase 2 (user gets the error and handles it manually).

</deferred>

---

*Phase: 2-Ledger Core*
*Context gathered: 2026-05-02*
