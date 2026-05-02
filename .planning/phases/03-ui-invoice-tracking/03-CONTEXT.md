# Phase 3 — UI & Invoice Tracking: Context

**Phase goal:** Users can navigate their ledger visually, inspect per-account history with running balances, and log sent and received invoices.

**Requirements:** LEDG-03, INV-01, INV-02, INV-03

**Discussed:** 2026-05-02

---

## Decisions

### Grootboek Overzicht (LEDG-03)

**D-01: Navigation entry point**
The grootboek overzicht is reached by clicking an account row in the Rekeningen page (`#/accounts`). Clicking a row navigates to `#/grootboek/:accountId`. No separate top-level nav item. The account row must visually signal it is clickable (cursor-pointer, hover highlight).

**D-02: Date filtering**
The grootboek overzicht provides both preset buttons AND custom date inputs:
- Preset buttons: "Dit boekjaar", "Dit kwartaal", "Deze maand"
- Custom: from/to `<input type="date">` fields
- Default on open: "Dit boekjaar" (uses `activeFiscalYear.start_date` / `end_date` from FiscalYearContext)
- Presets and custom inputs are mutually exclusive — selecting a preset clears the custom inputs and vice versa

**D-03: Running balance display**
Single running balance column: signed integer eurocents displayed via `formatCents()`.
- Positive = debit balance (shown in black)
- Negative = credit balance (shown in a muted or red style)
- Running balance is computed in the query or in TypeScript by accumulating `splits.amount_cents` in chronological order
- Each row shows: date | omschrijving | debet amount | credit amount | running saldo

**D-04: Back navigation**
Grootboek page shows a "← Rekeningen" breadcrumb/back link at the top to return to `#/accounts`.

---

### Invoice Log (INV-01, INV-02)

**D-05: Page structure**
Single `Facturen` page at route `#/facturen` with two tabs: "Verzonden" and "Ontvangen".
- One nav item "Facturen" added to AppShell sidebar
- Tab state is local React state (not URL-based)
- Default tab: "Verzonden"

**D-06: Invoice form placement**
Inline form above the list, same pattern as JournalEntryForm — click "+ Factuur toevoegen" to expand the form; clicking "Annuleren" collapses it. Inline edit works the same way: clicking "Bewerken" on a row expands the edit form in place.

**D-07: Invoice fields**
Required fields for both SENT and RECEIVED:
- `factuurnummer` — free text (required)
- `date` — date picker (required; no fiscal year constraint for invoices)
- `counterparty` — free text, label changes: "Klant" (SENT) or "Leverancier" (RECEIVED)
- `excl_amount_cents` — Dutch comma input (required), parsed by `parseDutchAmountToCents`
- `btw_rate_pct` — dropdown: 0%, 9%, 21% (required)
- `btw_amount_cents` — auto-calculated (read-only): `excl × rate / 100` using decimal.js; displayed as Dutch formatted amount
- `transaction_id` — optional, see D-09

**D-08: BTW auto-calculation**
`btw_amount_cents = Math.round(excl_amount_cents × btw_rate_pct / 100)` computed client-side using decimal.js on every change to `excl_amount_cents` or `btw_rate_pct`. The BTW amount field is read-only (not editable by the user). Uses `new Decimal(exclCents).mul(rate).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()`.

**D-09: Soft delete**
Invoices use `is_deleted = 1` soft delete — consistent with transactions and accounts. No hard deletes. Confirm dialog in Dutch before soft-deleting.

---

### Invoice → Journal Link (INV-03)

**D-10: Link mechanism**
Optional searchable dropdown in the invoice form: user types a reference number or scrolls a list of journal entries for the active fiscal year. Shows `reference — date — omschrijving` per entry. Sets `invoices.transaction_id` FK.

**D-11: Link timing**
Optional at create time — user can save an invoice without linking. The link can be added or changed via inline edit later. The field shows "Geen koppeling" when empty.

**D-12: Link display in list**
Invoice list rows show a 🔗 icon when `transaction_id` is set, or a "–" when unlinked. Clicking the 🔗 icon does NOT navigate (out of scope for Phase 3).

---

## Inherited constraints (from prior phases)

- **No shadcn/ui** — plain HTML + Tailwind CSS v4 throughout
- **Money**: always `INTEGER` eurocents; `formatCents()` for display; `parseDutchAmountToCents()` for input
- **No new migrations** — `invoices` table already fully defined in `001_initial_schema.sql`
- **Soft delete only** — `is_deleted = 1`; never hard DELETE
- **Dutch locale** throughout: labels, errors, confirmations
- **FiscalYearContext** available via `useFiscalYear()` hook from `src/contexts/FiscalYearContext.tsx`
- **AccountPicker** available at `src/components/accounts/AccountPicker.tsx` — reuse pattern for the journal-entry link picker
- **decimal.js** for all money arithmetic — no `parseFloat`, no JS native `number` math on cents

---

## New files expected in Phase 3

| File | Purpose |
|------|---------|
| `src/lib/invoices.ts` | Data layer: getInvoices, createInvoice, updateInvoice, softDeleteInvoice |
| `src/lib/grootboek.ts` | Data layer: getGrootboekEntries(accountId, from, to) → splits + running balance |
| `src/components/grootboek/GrootboekPage.tsx` | Per-account ledger view (route: `#/grootboek/:accountId`) |
| `src/components/facturen/FacturenPage.tsx` | Invoice list with tabs + inline form (route: `#/facturen`) |
| `src/components/facturen/InvoiceForm.tsx` | Inline invoice add/edit form |
| `src/components/facturen/TransactionPicker.tsx` | Searchable dropdown for INV-03 journal link (like AccountPicker) |

## Routing additions (Phase 3)

AppShell nav: add "Facturen" → `#/facturen`
App.tsx routes: add `<Route path="facturen" element={<FacturenPage />} />` and `<Route path="grootboek/:accountId" element={<GrootboekPage />} />`
AccountsPage: make account rows clickable → `navigate('/grootboek/' + account.id)`
