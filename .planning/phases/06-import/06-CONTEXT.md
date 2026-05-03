# Phase 6: Import — Context

## Phase Goal
Users can import their complete e-boekhouden mutation history into Taxy with correct historical BTW rate mapping, an import preview, and proper opening balance handling.

## Requirements Covered
- IMP-01: Parse e-boekhouden CSV mutation export
- IMP-02: Map historical BTW codes correctly
- IMP-03: Preview before committing (cancellable)
- IMP-04: Detect and handle opening balance entries

## Decisions

### D-01: File Format
**Decision:** CSV only — no Excel (.xlsx) support.
**Rationale:** Simpler parser, no xlsx dependency, e-boekhouden's CSV is the standard export path.
**Implementation:** Use browser `<input type="file" accept=".csv">` + Tauri `dialog.open()`. Parse with a built-in CSV parser (no external lib if the format is simple enough; otherwise use `papaparse` if column escaping is needed — researcher to confirm).

### D-02: Account Mapping
**Decision:** Auto-map by account code number. Flag mismatches (codes that exist in the CSV but not in the Taxy accounts table) for manual resolution in the preview step.
**Implementation:**
- Load all Taxy accounts into a lookup map (`{code → account}`).
- For each e-boekhouden row, resolve account by matching its `Rekening` code to the map.
- Rows with unresolvable accounts → flagged in the preview as "Onbekende rekening [code] — selecteer een rekening".
- User can optionally remap flagged rows to an existing Taxy account before committing.
- Rows still unresolved after user action → excluded from import (logged in skipped count).

### D-03: Duplicate Detection
**Decision:** Skip rows that match an existing transaction by: date + reference number + total amount. Show skipped count in preview summary.
**Implementation:** Before inserting, query `transactions WHERE date=$date AND reference=$ref AND amount_cents=$amount`. If found → skip silently (count it).

### D-04: Error Handling
**Decision:** Skip unparseable or unbalanced rows; do NOT abort the whole import. Show a "Overgeslagen rijen" list in the preview with row number + reason.
**Rationale:** A single corrupt row should not block 5 years of history. User can investigate and manually fix outliers.

### D-05: Fiscal Year Assignment
**Decision:** Use the date on each mutation row to determine fiscal year (same as manual journal entries). No special fiscal-year selection step needed — the existing `fiscal_years` table covers this.

### D-06: Historical BTW Code Mapping
**Decision:** Map e-boekhouden BTW type strings to Taxy btw_code based on date:

| e-boekhouden string | Date condition | Taxy btw_code |
|---|---|---|
| `LAAG_VERK` | before 2019-01-01 | `LAAG_VERK_9` (display as 6%) |
| `LAAG_VERK_9` | 2019-01-01 and later | `LAAG_VERK_9` |
| `HOOG_VERK` | before 2012-10-01 | `HOOG_VERK_21` (display as 19%) |
| `HOOG_VERK_21` | 2012-10-01 and later | `HOOG_VERK_21` |
| `GEEN` / null | any | `GEEN` |

**Note:** The actual BTW rate shown in the preview is informational only (derived from date). The stored btw_code in Taxy doesn't encode the rate — the rate is determined by the split date at report time. Researcher must confirm e-boekhouden's exact BTW column format.

### D-07: Opening Balance Handling
**Decision:** Detect `beginsaldo` / `Memoriaal` entries (or equivalent MutatieSoort values — researcher to confirm exact string) and convert them to balanced journal entries with contra-account Eigen Vermogen (account 0999 or equivalent from seed — researcher to confirm account code).
**Implementation:** If debit side of opening balance entry → credit goes to Eigen Vermogen, and vice versa. These entries must still satisfy Σsplits = 0.

### D-08: Preview UX
**Decision:** Full-page preview screen between file selection and commit:
- Summary bar: `N rijen geïmporteerd · M overgeslagen · K onbekende rekeningen`
- Table: date, reference, omschrijving, debet account, credit account, bedrag (excl. BTW), BTW code
- Flagged rows (unknown accounts) shown with inline dropdown to remap
- "Importeer" button (commits) and "Annuleren" button (writes nothing)
**Rationale:** IMP-03 requires preview + cancellation; matches pattern from AangifteForm.tsx window.confirm gates.

### D-09: Route and Navigation
**Decision:** Route `/import` — "Importeer" nav item in AppShell between Instellingen and the bottom (or below Instellingen). Standard navItems array pattern.

## Canonical Refs
- `.planning/REQUIREMENTS.md` — IMP-01 through IMP-04 (must-haves for this phase)
- `.planning/ROADMAP.md` — Phase 6 success criteria
- `src/lib/transactions.ts` — `createTransaction()` and `createSplit()` patterns to reuse for import commit
- `src/lib/accounts.ts` — account lookup patterns
- `src/lib/format.ts` — `formatCents()` for all money display in preview table
- `src/lib/db.ts` — `getDb()` singleton — all DB access through this
- `src-tauri/migrations/001_initial_schema.sql` — accounts seed (for Eigen Vermogen code lookup)
- `src/components/btw/AangifteForm.tsx` — window.confirm gate pattern (reuse for cancel guard)
- **Research needed:** Exact e-boekhouden CSV column headers, MutatieSoort enum values, BTW column format, opening balance row identifiers — validate against a real export file before implementation.

## Code Context (Reusable Assets)
- `createTransaction()` in `src/lib/transactions.ts` — insert transaction + splits in one DB transaction; reuse for commit step
- `formatCents()` in `src/lib/format.ts` — all money display
- `getDb()` in `src/lib/db.ts` — DB singleton
- `AccountPicker` component — reuse for account remapping in preview
- AppShell navItems pattern — add "Importeer" nav item

## Deferred Ideas
- Excel (.xlsx) import — user explicitly chose CSV-only for v1; add xlsx support in v2 if demand exists
- Automatic Eigen Vermogen account creation if not found in seed (v2 — researcher should confirm it's always in seed)
