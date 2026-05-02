# Phase 4: Reports - Context

**Gathered:** 2026-05-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 4 delivers three read-only Dutch statutory accounting reports computed from the existing ledger data:
- **Winst- en Verliesrekening (W&V)** — P&L for any date range or fiscal year
- **Balans** — Balance sheet as-of any selected date
- **Proefbalans** — Trial balance for any selected period

All three are on-screen views only. No new data entry, no new migrations. The phase adds a "Rapporten" sidebar nav item with tabs for the three reports. Print via `window.print()` with print CSS.

</domain>

<decisions>
## Implementation Decisions

### Navigation & Layout (RPT-01, RPT-02, RPT-03)
- **D-01:** Single "Rapporten" nav item added to AppShell sidebar. Page at `#/rapporten` with three tabs: "W & V", "Balans", "Proefbalans".
- **D-02:** Tab state is local React state (not URL-based), default tab = "W & V".

### Report Structure — W&V and Balans (RPT-01, RPT-02)
- **D-03:** W&V and Balans are grouped with section subtotals — real statutory report look:
  - **W&V:** Omzet section → subtotal "Totaal Omzet"; Kosten section → subtotal "Totaal Kosten"; bottom line "Netto Resultaat" (Omzet − Kosten).
  - **Balans:** Activa section → subtotal "Totaal Activa"; Passiva + Eigen Vermogen section → subtotal "Totaal Passiva & EV". The two sides must balance.
  - Account type mapping: INCOME → Omzet; EXPENSE → Kosten; ASSET → Activa; LIABILITY + EQUITY → Passiva & Eigen Vermogen.
- **D-04:** Accounts with zero balance in the selected period are hidden from all three reports.

### Proefbalans Structure (RPT-03)
- **D-05:** Proefbalans is a flat list ordered by account code. Columns: Code | Naam | Debet | Credit | Saldo. All accounts with any activity in the period; zero-balance accounts hidden. No subtotals (flat, not grouped).

### Date Filtering
- **D-06:** W&V and Proefbalans: period filter (from/to). Default = current fiscal year (`activeFiscalYear.start_date` / `end_date`). User can override with custom from/to date inputs. Same mutually-exclusive preset+custom pattern as GrootboekPage (D-02 Phase 3).
- **D-07:** Balans: single "as-of" date picker. Default = `activeFiscalYear.end_date`. User can pick any date for a mid-year snapshot.

### Print Support
- **D-08:** Each report page has a "Afdrukken" button that calls `window.print()`. Print CSS hides the sidebar, tab bar, and filter controls — only the report title + table prints.

### the agent's Discretion
- Exact SQL grouping queries for W&V, Balans, Proefbalans (researcher/planner defines these).
- Whether to create a dedicated `src/lib/reports.ts` module or inline queries in each component — agent decides cleanest separation.
- Column formatting details (right-align amounts, separator rows between sections) — agent decides.
- Whether to add a `src/lib/reports.ts` with typed return types for each report, or keep queries in components.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project & Requirements
- `.planning/PROJECT.md` — Project scope and constraints
- `.planning/REQUIREMENTS.md` — RPT-01, RPT-02, RPT-03 requirements

### Existing Data Layer (Phase 2)
- `src/lib/accounts.ts` — `Account`, `AccountType`, `getAccounts()` — account type enum used for grouping
- `src/lib/transactions.ts` — Split model, `amount_cents` sign convention (positive = debit, negative = credit)
- `src/lib/format.ts` — `formatCents()` — MUST use for all money display
- `src/lib/fiscalYears.ts` — `FiscalYear` with `start_date` / `end_date` ISO strings
- `src/contexts/FiscalYearContext.tsx` — `useFiscalYear()` / `activeFiscalYear` — scope all queries to FY

### Existing UI Patterns (Phase 3)
- `src/components/grootboek/GrootboekPage.tsx` — Preset+custom date filter pattern, loading state, empty state
- `src/components/layout/AppShell.tsx` — Sidebar nav items array — add Rapporten here
- `src/App.tsx` — HashRouter routes — add rapporten route here

### Architecture
- `.planning/research/ARCHITECTURE.md` — Transaction+splits schema, account type definitions
- `.planning/research/STACK.md` — SQLite via `@tauri-apps/plugin-sql`, raw SQL only

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `getAccounts()` — fetches all accounts with `type`, `code`, `name` — use as the dimension for grouping
- `useFiscalYear()` / `activeFiscalYear` — provides `start_date`, `end_date`, `id` for scoping
- `formatCents()` — all money display; always pass integer eurocents
- Date preset pattern in `GrootboekPage.tsx` — reuse for W&V and Proefbalans date filter
- `getPresetRange()` from `src/lib/datePresets.ts` — year/quarter/month ranges

### Established Patterns
- Money: always `INTEGER` eurocents in DB; positive = debit, negative = credit (D-15 Phase 2)
- Account type grouping: `INCOME` / `EXPENSE` → W&V; `ASSET` / `LIABILITY` / `EQUITY` → Balans
- No new migrations needed — all data is in `accounts`, `transactions`, `splits` already
- Soft-deleted transactions (`is_deleted = 1`) must be excluded from all report queries

### Integration Points
- New `RapportenPage.tsx` in `src/components/rapporten/` — tabs for 3 sub-pages
- New `src/lib/reports.ts` (recommended) — SQL queries returning typed report rows
- `AppShell.tsx` — add `{ label: 'Rapporten', to: '/rapporten' }` between Facturen and Instellingen
- `App.tsx` — add `<Route path="rapporten" element={<RapportenPage />} />`

</code_context>

<specifics>
## Specific Ideas

- W&V and Balans must have the real statutory Dutch structure with grouped sections and subtotals (not a flat list like Proefbalans)
- Print: `window.print()` only — user handles paper formatting; add `@media print` CSS to hide nav/controls

</specifics>

<deferred>
## Deferred Ideas

- PDF export / CSV export — not in scope for Phase 4; can be added in a later phase
- Comparative reports (this year vs. last year side by side) — future enhancement
- XBRL / SBR reporting — explicitly out of scope (PROJECT.md)

</deferred>

---

*Phase: 4-Reports*
*Context gathered: 2026-05-03*
