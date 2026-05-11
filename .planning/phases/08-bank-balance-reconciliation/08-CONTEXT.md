# Phase 8: Bank Balance Reconciliation - Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

<domain>
## Phase Boundary

A dedicated "Afstemming" tab in the sidebar where the user can see the full cumulative book balance of account 1010 (betaalrekening) from the first recorded transaction to today, type in the actual bank statement balance, and immediately see the difference. No transaction list — summary card only. Input is ephemeral (not persisted between sessions).

</domain>

<decisions>
## Implementation Decisions

### D-01: View Placement
**Decision:** New dedicated sidebar tab labelled "Afstemming".
**Rationale:** Matches the ROADMAP success criterion ("dedicated reconciliation view"); follows the same pattern as existing top-level tabs (BTW Aangifte, Rapporten). Account 1010 is not navigated to via the Rekeningen tab — reconciliation is a distinct workflow.
**Implementation:** Add `{ label: 'Afstemming', to: '/afstemming' }` to the `navItems` array in `AppShell.tsx`; add a `<Route path="afstemming" element={<AfstemmingPage />} />` in `App.tsx`.

### D-02: Transaction List Depth
**Decision:** Summary card only — show the final cumulative book balance and the reconciliation input. No transaction list in this view.
**Rationale:** The GrootboekPage already provides the ledger detail. The reconciliation view should be focused: one number in, one number out.
**Implementation:** A single card/panel showing: account label ("1010 · Betaalrekening"), cumulative book balance (from an inception-to-today SQL query), an `<input>` for the actual bank balance, and the difference row below.

### D-03: Reconciliation Persistence
**Decision:** Ephemeral — the entered bank balance is NOT saved to the database or localStorage. The user re-enters the amount each time they open the tab.
**Rationale:** RECON-03 (reconciliation history) is explicitly deferred. No DB schema changes needed. Simpler state (controlled React input, no side effects).

### D-04: Difference Display
**Decision:** "Verschil: €32,10" in green when zero (exactly €0,00), amber/red when non-zero. Amount-only label, no inline explanation.
**Format:** Use `formatCents(Math.abs(difference))` with a sign prefix if negative; apply Tailwind `text-green-600` for zero, `text-amber-600` (or `text-red-600`) for non-zero. The difference is computed as `book_balance − bank_balance`.
**Before input is entered:** show nothing (empty difference row) or a neutral placeholder — researcher to recommend.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing balance query
- `src/lib/grootboek.ts` — Contains the `getGrootboekEntries()` function with the window-function `running_balance` pattern. Phase 8 needs a NEW all-time variant (no `AND t.date BETWEEN $2 AND $3`) that returns only the final row (or uses `SUM` without window) for account 1010.

### Navigation & routing pattern
- `src/components/layout/AppShell.tsx` — Defines `navItems` array; new tab added here
- `src/App.tsx` — Route registration; new `<Route path="afstemming" />` added here

### Currency formatting
- `src/lib/format.ts` — `formatCents(n)` is the canonical formatter; use for book balance, bank balance input display, and difference

### Input amount pattern
- `src/components/journal/JournalEntryForm.tsx` — `formatCentsAsInput()` shows the euro-cent input pattern used elsewhere; researcher should check if a shared input component exists or if this needs to be inlined

### Requirements
- `.planning/REQUIREMENTS.md` §RECON-01, §RECON-02 — RECON-01 (cumulative balance from inception), RECON-02 (difference display)
- `.planning/ROADMAP.md` §Phase 8 — Success criteria 1–4 (all locked)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `formatCents` from `src/lib/format.ts` — use for all monetary display in the card
- `getGrootboekEntries()` in `src/lib/grootboek.ts` — pattern to follow; a new `getAccount1010Balance()` (or `getCumulativeBalance(accountId)`) function is needed that sums all splits from inception without a date filter
- `navItems` array in `AppShell.tsx` — extend with one entry; no layout changes needed
- `useEffect` + `useState` data-loading pattern used in `GrootboekPage.tsx` — standard fetch-on-mount pattern to reuse

### Established Patterns
- Pages are feature-folder components: `src/components/afstemming/AfstemmingPage.tsx` would be the natural home
- Controlled numeric inputs are parsed via `parseFloat` → converted to cents at confirmation (see JournalEntryForm); same approach for the bank balance input
- Tailwind utility classes for conditional color: `entry.running_balance >= 0 ? 'text-gray-900' : 'text-red-600'` pattern in GrootboekPage

### Integration Points
- SQLite query: needs a new function in `src/lib/grootboek.ts` (or a new `src/lib/reconciliation.ts`) that returns `SUM(s.amount_cents)` for `account_id = 1010 AND is_deleted = 0` without date filter — no schema changes
- Router: one new `<Route>` in `App.tsx`
- Nav: one new entry in `AppShell.tsx`

</code_context>

<specifics>
## Specific Ideas

- Label for the tab: **"Afstemming"** (Dutch for reconciliation/alignment)
- Account display: "1010 · Betaalrekening" as the card header
- Difference sign: `book − bank`; negative means the bank has more than the books show

</specifics>

<deferred>
## Deferred Ideas

- **RECON-03: Reconciliation history** — save past reconciliation points (date + entered balance) — explicitly deferred to v2.1 per REQUIREMENTS.md
- **Multi-account reconciliation** — any account beyond 1010 — deferred per REQUIREMENTS.md
- **Persist last entered balance (localStorage)** — considered and rejected for v2.0; ephemeral is simpler and sufficient

</deferred>

---

*Phase: 08-bank-balance-reconciliation*
*Context gathered: 2026-05-11*
