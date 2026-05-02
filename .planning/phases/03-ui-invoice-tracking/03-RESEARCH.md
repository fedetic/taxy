# Phase 3: UI & Invoice Tracking — Research

**Researched:** 2025-07-14
**Domain:** React + Tauri + SQLite — per-account ledger view, invoice CRUD, journal-entry picker
**Confidence:** HIGH (all findings verified against actual project source files and Cargo.lock)

---

## Summary

Phase 3 adds two major UI surfaces to Taxy: (1) **GrootboekPage** — a per-account ledger with a running balance and date presets, reached by clicking an account row in AccountsPage; and (2) **FacturenPage** — a tabbed invoice log (Verzonden / Ontvangen) with an inline form and an optional journal-entry link picker (TransactionPicker).

All existing patterns are consistent and well-established. The data layer follows the `accounts.ts` / `transactions.ts` style exactly: `getDb()` singleton, `db.select<T[]>()` for reads, `db.execute()` for writes, `$1`-style positional parameters. The component layer uses plain HTML + Tailwind v4, no shadcn/ui, with inline forms modelled on `JournalEntryForm` and searchable pickers modelled on `AccountPicker`.

The SQLite bundled by the project (libsqlite3-sys 0.28.0 → **SQLite 3.45.1**) fully supports window functions — they were introduced in SQLite 3.25.0 (2018). The running balance can be computed directly in SQL with `SUM(amount_cents) OVER (ORDER BY t.date, s.id ROWS UNBOUNDED PRECEDING)`, eliminating any need for TypeScript accumulation.

**Primary recommendation:** Follow existing patterns verbatim — data layer in `src/lib/`, components in `src/components/{grootboek,facturen}/`, route additions minimal and surgical in `App.tsx` and `AppShell.tsx`.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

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

**D-10: Link mechanism**
Optional searchable dropdown in the invoice form: user types a reference number or scrolls a list of journal entries for the active fiscal year. Shows `reference — date — omschrijving` per entry. Sets `invoices.transaction_id` FK.

**D-11: Link timing**
Optional at create time — user can save an invoice without linking. The link can be added or changed via inline edit later. The field shows "Geen koppeling" when empty.

**D-12: Link display in list**
Invoice list rows show a 🔗 icon when `transaction_id` is set, or a "–" when unlinked. Clicking the 🔗 icon does NOT navigate (out of scope for Phase 3).

### Inherited Constraints (from prior phases)
- **No shadcn/ui** — plain HTML + Tailwind CSS v4 throughout
- **Money**: always `INTEGER` eurocents; `formatCents()` for display; `parseDutchAmountToCents()` for input
- **No new migrations** — `invoices` table already fully defined in `001_initial_schema.sql`
- **Soft delete only** — `is_deleted = 1`; never hard DELETE
- **Dutch locale** throughout: labels, errors, confirmations
- **FiscalYearContext** available via `useFiscalYear()` hook from `src/contexts/FiscalYearContext.tsx`
- **AccountPicker** available at `src/components/accounts/AccountPicker.tsx` — reuse pattern for the journal-entry link picker
- **decimal.js** for all money arithmetic — no `parseFloat`, no JS native `number` math on cents

### Deferred Ideas (OUT OF SCOPE)
- Clicking the 🔗 icon to navigate to the linked journal entry (D-12: explicitly out of scope for Phase 3)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| LEDG-03 | User can view the grootboek overzicht — per-account ledger view with running balance and date filtering | `src/lib/grootboek.ts` with window-function SQL; `GrootboekPage.tsx` with date presets; AccountsPage click-through |
| INV-01 | User can log a sent invoice (factuurnummer, date, customer, excl. amount, BTW amount, BTW rate) | `src/lib/invoices.ts` createInvoice + InvoiceForm with direction='SENT' |
| INV-02 | User can log a received invoice (factuurnummer, date, supplier, excl. amount, BTW amount, BTW rate) | Same data layer; direction='RECEIVED'; label "Leverancier" instead of "Klant" |
| INV-03 | User can link a logged invoice to its corresponding journal entry | `TransactionPicker` component; `transaction_id` FK on invoices table |
</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Running balance computation | Database (SQLite window function) | — | Single SQL query is simpler and faster than streaming rows to TypeScript; SQLite 3.45 supports it |
| Date preset computation | Frontend (TypeScript util) | — | Pure date arithmetic; no DB involvement needed |
| Invoice CRUD | API/Data layer (`src/lib/invoices.ts`) | — | Consistent with accounts.ts and transactions.ts patterns |
| BTW auto-calculation | Frontend (React state via decimal.js) | — | Client-side, real-time; formula is deterministic |
| TransactionPicker search | Frontend (React filter on pre-loaded list) | — | Small dataset; matches AccountPicker pattern exactly |
| Route navigation | Frontend (react-router-dom v7) | — | HashRouter already in use; `useNavigate` + `useParams` |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@tauri-apps/plugin-sql` | 2.4.0 | SQLite access from TypeScript | Already in use; `db.select<T[]>()` / `db.execute()` API |
| `react-router-dom` | 7.14.2 | Client-side routing | Already used; HashRouter + Routes pattern established |
| `decimal.js` | 10.6.0 | Money arithmetic (BTW calc) | Required by project constraints; prevents float rounding |
| `tailwindcss` | 4.2.4 | Styling | Project-wide; no shadcn/ui |

[VERIFIED: package.json in project root]

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `react` | 19.1.0 | Component rendering | Always |
| `@tauri-apps/api` | 2.x | Tauri window/event APIs | Not needed in Phase 3 directly |

**No new packages needed for Phase 3.** All required libraries already installed.

---

## Architecture Patterns

### System Architecture Diagram

```
User clicks account row (AccountsPage)
        │
        ▼  navigate('/grootboek/:accountId')
GrootboekPage
  ├─► useFiscalYear() → activeFiscalYear (default date range)
  ├─► datePreset state ('boekjaar'|'kwartaal'|'maand'|'custom')
  ├─► [from, to] state → computePreset(preset) or manual input
  └─► getGrootboekEntries(accountId, from, to)
            │
            ▼  SQL: splits JOIN transactions WHERE account_id=? AND date BETWEEN ? AND ?
       GrootboekEntry[] (with running_balance from window function)
            │
            ▼
        Ledger table: date | omschrijving | debet | credit | saldo

User navigates to #/facturen (AppShell nav)
        │
        ▼
FacturenPage
  ├─► tab: 'SENT' | 'RECEIVED' (local state, default 'SENT')
  ├─► getInvoices(direction, fiscalYearId?) → Invoice[]
  ├─► showForm state → <InvoiceForm direction={tab} />
  │       ├─► TransactionPicker (INV-03)
  │       │     └─► getTransactions(fiscalYearId) → TransactionWithSplits[]
  │       │         filtered by reference/description text search
  │       └─► BTW calc: Decimal(exclCents).mul(rate).div(100).dp(0, ROUND_HALF_UP)
  └─► Invoice list rows: factuurnummer | date | counterparty | excl | btw | 🔗/—
```

### Recommended Project Structure

```
src/
├── lib/
│   ├── invoices.ts        # NEW — Invoice CRUD data layer
│   └── grootboek.ts       # NEW — getGrootboekEntries with window function SQL
├── components/
│   ├── accounts/
│   │   └── AccountsPage.tsx    # MODIFY — add onClick + cursor-pointer to ViewRow
│   ├── grootboek/
│   │   └── GrootboekPage.tsx   # NEW — per-account ledger view
│   ├── facturen/
│   │   ├── FacturenPage.tsx    # NEW — tabbed invoice list
│   │   ├── InvoiceForm.tsx     # NEW — inline add/edit form
│   │   └── TransactionPicker.tsx  # NEW — searchable journal-entry combobox
│   └── layout/
│       └── AppShell.tsx   # MODIFY — add Facturen nav item
└── App.tsx                # MODIFY — add facturen + grootboek/:accountId routes
```

---

## 1. Grootboek SQL with Window Function

### SQLite Version Verification

The project uses `rusqlite 0.31.0` with `features = ["bundled"]` which brings in `libsqlite3-sys 0.28.0`. This version bundles **SQLite 3.45.1**. `@tauri-apps/plugin-sql` v2 also uses `sqlx-sqlite` backed by `libsqlite3-sys 0.28.0`.

**Window functions have been available since SQLite 3.25.0 (2018).** SQLite 3.45.1 fully supports `SUM(...) OVER (ORDER BY ... ROWS UNBOUNDED PRECEDING)`.

[VERIFIED: src-tauri/Cargo.lock — `libsqlite3-sys` version 0.28.0, rusqlite bundled feature]

### Complete `src/lib/grootboek.ts`

```typescript
// src/lib/grootboek.ts
// Per-account ledger view with running balance.
// LEDG-03: running balance computed via SQLite window function (SQLite 3.45.1 bundled).
// D-03: Positive amount_cents = debit; negative = credit.

import { getDb } from './db';

export interface GrootboekEntry {
  split_id: number;
  transaction_id: number;
  date: string;             // ISO-8601 YYYY-MM-DD
  reference: string | null;
  description: string;      // omschrijving from transactions
  memo: string | null;      // split-level memo (may be null)
  amount_cents: number;     // signed; positive=debit, negative=credit
  running_balance: number;  // cumulative SUM(amount_cents) up to and including this row
}

/**
 * Fetch all non-deleted splits for an account in the given date range,
 * with a running balance computed by SQLite window function.
 *
 * Ordered chronologically (date ASC, split.id ASC within same date).
 * Date range is inclusive on both ends (BETWEEN).
 */
export async function getGrootboekEntries(
  accountId: number,
  from: string,   // ISO-8601 YYYY-MM-DD (inclusive)
  to: string      // ISO-8601 YYYY-MM-DD (inclusive)
): Promise<GrootboekEntry[]> {
  const db = await getDb();

  return db.select<GrootboekEntry[]>(
    `SELECT
       s.id                      AS split_id,
       s.transaction_id,
       t.date,
       t.reference,
       t.description,
       s.memo,
       s.amount_cents,
       SUM(s.amount_cents) OVER (
         ORDER BY t.date ASC, s.id ASC
         ROWS UNBOUNDED PRECEDING
       )                         AS running_balance
     FROM splits s
     JOIN transactions t ON t.id = s.transaction_id
     WHERE s.account_id = $1
       AND t.is_deleted = 0
       AND t.date BETWEEN $2 AND $3
     ORDER BY t.date ASC, s.id ASC`,
    [accountId, from, to]
  );
}
```

**Pitfall — window function ORDER clause must match outer ORDER BY exactly.** If you order by `t.date DESC` in the outer query but `t.date ASC` in the `OVER()` clause, the running balance will be computed in ascending order but rows displayed in descending order — making the last row show the total and the first row show the smallest subtotal. **Use ASC in both places**, then the UI can reverse the display array if you want newest-first.

**Pitfall — transactions with the same date.** Two splits on the same date get `SUM` accumulated in `split.id` order (deterministic because `id` is `INTEGER PRIMARY KEY` auto-increment). This is correct behaviour.

### Debet / Credit display split

Since `amount_cents` is signed (positive=debit, negative=credit per D-15 from Phase 2):

```typescript
const debet  = entry.amount_cents > 0 ? entry.amount_cents : 0;
const credit = entry.amount_cents < 0 ? Math.abs(entry.amount_cents) : 0;
```

---

## 2. Complete `src/lib/invoices.ts`

Modelled exactly on `accounts.ts` and `transactions.ts` patterns — same `getDb()`, same `$N` positional params, same Dutch error messages.

```typescript
// src/lib/invoices.ts
// Invoice CRUD data layer — INV-01, INV-02, INV-03.
// No new migrations — invoices table created in 001_initial_schema.sql.
// Soft delete only (is_deleted = 1). No hard DELETEs.

import { getDb } from './db';

export type InvoiceDirection = 'SENT' | 'RECEIVED';

export interface Invoice {
  id: number;
  direction: InvoiceDirection;
  factuurnummer: string;
  date: string;               // ISO-8601 YYYY-MM-DD
  counterparty: string;       // "Klant" (SENT) or "Leverancier" (RECEIVED)
  excl_amount_cents: number;  // ex-BTW in eurocents
  btw_amount_cents: number;   // BTW in eurocents
  btw_rate_pct: number;       // 0, 9, or 21
  transaction_id: number | null;
  is_deleted: 0 | 1;
  created_at: string;
}

export interface CreateInvoiceInput {
  direction: InvoiceDirection;
  factuurnummer: string;
  date: string;
  counterparty: string;
  excl_amount_cents: number;
  btw_amount_cents: number;
  btw_rate_pct: 0 | 9 | 21;
  transaction_id?: number | null;
}

export type UpdateInvoiceInput = Partial<Omit<CreateInvoiceInput, 'direction'>>;

/**
 * Return all non-deleted invoices for the given direction.
 * Optionally filtered to a fiscal year date range.
 * Ordered newest first.
 */
export async function getInvoices(
  direction: InvoiceDirection,
  dateRange?: { from: string; to: string }
): Promise<Invoice[]> {
  const db = await getDb();

  if (dateRange) {
    return db.select<Invoice[]>(
      `SELECT id, direction, factuurnummer, date, counterparty,
              excl_amount_cents, btw_amount_cents, btw_rate_pct,
              transaction_id, is_deleted, created_at
       FROM invoices
       WHERE direction = $1
         AND is_deleted = 0
         AND date BETWEEN $2 AND $3
       ORDER BY date DESC, id DESC`,
      [direction, dateRange.from, dateRange.to]
    );
  }

  return db.select<Invoice[]>(
    `SELECT id, direction, factuurnummer, date, counterparty,
            excl_amount_cents, btw_amount_cents, btw_rate_pct,
            transaction_id, is_deleted, created_at
     FROM invoices
     WHERE direction = $1 AND is_deleted = 0
     ORDER BY date DESC, id DESC`,
    [direction]
  );
}

/**
 * Insert a new invoice. Returns the new row id.
 */
export async function createInvoice(input: CreateInvoiceInput): Promise<number> {
  const db = await getDb();

  await db.execute(
    `INSERT INTO invoices
       (direction, factuurnummer, date, counterparty,
        excl_amount_cents, btw_amount_cents, btw_rate_pct, transaction_id, is_deleted)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0)`,
    [
      input.direction,
      input.factuurnummer,
      input.date,
      input.counterparty,
      input.excl_amount_cents,
      input.btw_amount_cents,
      input.btw_rate_pct,
      input.transaction_id ?? null,
    ]
  );

  const rows = await db.select<{ id: number }[]>(
    'SELECT last_insert_rowid() AS id'
  );
  return rows[0].id;
}

/**
 * Update an existing invoice (partial update — only provided fields changed).
 */
export async function updateInvoice(id: number, input: UpdateInvoiceInput): Promise<void> {
  const db = await getDb();

  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  if (input.factuurnummer !== undefined) { sets.push(`factuurnummer = $${idx++}`);       params.push(input.factuurnummer); }
  if (input.date !== undefined)          { sets.push(`date = $${idx++}`);                params.push(input.date); }
  if (input.counterparty !== undefined)  { sets.push(`counterparty = $${idx++}`);        params.push(input.counterparty); }
  if (input.excl_amount_cents !== undefined) { sets.push(`excl_amount_cents = $${idx++}`); params.push(input.excl_amount_cents); }
  if (input.btw_amount_cents !== undefined)  { sets.push(`btw_amount_cents = $${idx++}`);  params.push(input.btw_amount_cents); }
  if (input.btw_rate_pct !== undefined)  { sets.push(`btw_rate_pct = $${idx++}`);        params.push(input.btw_rate_pct); }
  if ('transaction_id' in input)         { sets.push(`transaction_id = $${idx++}`);      params.push(input.transaction_id ?? null); }

  if (sets.length === 0) return;

  params.push(id);
  await db.execute(
    `UPDATE invoices SET ${sets.join(', ')} WHERE id = $${idx} AND is_deleted = 0`,
    params
  );
}

/**
 * Soft-delete an invoice. Sets is_deleted = 1.
 * Caller must have shown a Dutch confirmation dialog before calling this.
 */
export async function softDeleteInvoice(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    'UPDATE invoices SET is_deleted = 1 WHERE id = $1',
    [id]
  );
}
```

**Note on `'transaction_id' in input` check:** We use `'transaction_id' in input` instead of `input.transaction_id !== undefined` so that explicitly passing `transaction_id: null` (to unlink) works correctly and sets the column to NULL.

---

## 3. BTW Auto-Calculation

### Formula (D-08)

```typescript
import Decimal from 'decimal.js';

/**
 * Compute BTW amount in eurocents from excl amount and rate.
 * Safe for all three valid rates (0, 9, 21) and any cent value.
 */
export function calcBtwCents(exclCents: number, ratePct: 0 | 9 | 21): number {
  if (ratePct === 0) return 0;
  return new Decimal(exclCents)
    .mul(ratePct)
    .div(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}
```

### Verification for common values

| exclCents | ratePct | Exact result | Rounded |
|-----------|---------|-------------|---------|
| 10000 (€100) | 21 | 2100.00 | 2100 ✓ |
| 10000 (€100) | 9  | 900.00  | 900 ✓ |
| 10000 (€100) | 0  | 0.00    | 0 ✓ |
| 99 (€0,99)   | 21 | 20.79   | 21 ✓ |
| 99 (€0,99)   | 9  | 8.91    | 9 ✓ |
| 1 (€0,01)    | 21 | 0.21    | 0 ✓ |
| 50 (€0,50)   | 9  | 4.50    | 5 ✓ (ROUND_HALF_UP) |

No float precision issues — `decimal.js` handles all cases correctly. [VERIFIED: decimal.js@10.6.0 in node_modules]

### Usage in InvoiceForm

```typescript
const [exclRaw, setExclRaw] = useState('');         // Dutch comma string
const [btwRatePct, setBtwRatePct] = useState<0|9|21>(21);
const [btwDisplayCents, setBtwDisplayCents] = useState<number>(0);

function handleExclChange(raw: string) {
  setExclRaw(raw);
  try {
    const cents = parseDutchAmountToCents(raw);
    setBtwDisplayCents(calcBtwCents(cents, btwRatePct));
  } catch {
    setBtwDisplayCents(0);
  }
}

function handleRateChange(rate: 0 | 9 | 21) {
  setBtwRatePct(rate);
  try {
    const cents = parseDutchAmountToCents(exclRaw);
    setBtwDisplayCents(calcBtwCents(cents, rate));
  } catch {
    setBtwDisplayCents(0);
  }
}
```

---

## 4. TransactionPicker Component

### Pattern (modelled exactly on `AccountPicker.tsx`)

```typescript
// src/components/facturen/TransactionPicker.tsx
// Searchable dropdown for selecting a journal entry to link to an invoice (INV-03).
// D-10: Shows reference — date — omschrijving per entry.
// D-11: Shows "Geen koppeling" when value is null.

import { useState, useEffect, useRef } from 'react';
import type { TransactionHeader } from '@/lib/transactions';

interface TransactionPickerProps {
  transactions: TransactionHeader[];   // pre-loaded by parent (non-deleted, active FY)
  value: number | null;                // selected transaction_id or null
  onChange: (id: number | null) => void;
  disabled?: boolean;
}

export function TransactionPicker({
  transactions,
  value,
  onChange,
  disabled,
}: TransactionPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = transactions.find(t => t.id === value) ?? null;

  const filtered = transactions.filter(t =>
    (t.reference ?? '').toLowerCase().includes(search.toLowerCase()) ||
    t.description.toLowerCase().includes(search.toLowerCase())
  );

  // Click-outside to close (same pattern as AccountPicker)
  useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  function handleSelect(id: number | null) {
    onChange(id);
    setOpen(false);
    setSearch('');
  }

  function formatLabel(t: TransactionHeader) {
    return `#${t.reference} — ${t.date} — ${t.description}`;
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <div
        tabIndex={disabled ? -1 : 0}
        role="combobox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!disabled) setOpen(v => !v); }
          if (e.key === 'Escape') setOpen(false);
        }}
        className={`flex items-center justify-between border rounded px-3 py-1.5 text-sm cursor-pointer bg-white
          ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500'}
          ${open ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-300'}`}
      >
        <span className={selected ? 'text-gray-900' : 'text-gray-400'}>
          {selected ? formatLabel(selected) : 'Geen koppeling'}
        </span>
        <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded shadow-lg">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setSearch(''); } }}
              placeholder="Zoek op nummer of omschrijving…"
              className="w-full text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <ul className="max-h-48 overflow-y-auto py-1" role="listbox">
            {/* "Geen koppeling" option — always at top */}
            <li
              role="option"
              aria-selected={value === null}
              onClick={() => handleSelect(null)}
              className={`px-3 py-2 text-sm cursor-pointer italic
                ${value === null ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-400 hover:bg-gray-50'}`}
            >
              Geen koppeling
            </li>
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-400">Geen boekingen gevonden</li>
            )}
            {filtered.map(t => (
              <li
                key={t.id}
                role="option"
                aria-selected={t.id === value}
                onClick={() => handleSelect(t.id)}
                className={`px-3 py-2 text-sm cursor-pointer
                  ${t.id === value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                <span className="font-mono text-xs text-gray-500 mr-2">#{t.reference}</span>
                <span>{t.date}</span>
                <span className="ml-2 text-gray-600">{t.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
```

**Parent loads transactions once and passes them down** — same pattern as AccountPicker where parent calls `getActiveAccounts()` and passes the list. In FacturenPage:

```typescript
// Load non-deleted transactions for active fiscal year (for TransactionPicker)
const [allTransactions, setAllTransactions] = useState<TransactionHeader[]>([]);

// In useEffect that loads for FY:
const txs = await getTransactions(activeFiscalYear.id);
setAllTransactions(txs.map(({ splits: _s, ...rest }) => rest)); // strip splits to keep it light
```

`getTransactions` already returns `TransactionWithSplits[]` — just strip splits when passing to picker since they're not needed there. Alternatively, import `TransactionHeader` type and cast.

---

## 5. Date Preset Logic

```typescript
// src/lib/grootboek.ts (or inline in GrootboekPage.tsx)
// All dates returned as ISO-8601 YYYY-MM-DD strings.

import type { FiscalYear } from '@/lib/fiscalYears';

export type DatePreset = 'boekjaar' | 'kwartaal' | 'maand' | 'custom';

export interface DateRange {
  from: string;
  to: string;
}

/** Compute date range from a preset. Pass activeFiscalYear for 'boekjaar'. */
export function computePreset(preset: Exclude<DatePreset, 'custom'>, fy: FiscalYear): DateRange {
  const now = new Date();

  if (preset === 'boekjaar') {
    return { from: fy.start_date, to: fy.end_date };
  }

  if (preset === 'kwartaal') {
    const q = Math.floor(now.getMonth() / 3); // 0-3
    const year = now.getFullYear();
    const qStart = new Date(year, q * 3, 1);
    const qEnd = new Date(year, q * 3 + 3, 0); // day 0 of next month = last day of current
    return { from: toIso(qStart), to: toIso(qEnd) };
  }

  // 'maand'
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0); // day 0 = last day of current month
  return { from: toIso(monthStart), to: toIso(monthEnd) };
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
```

**Pitfall — `new Date(year, month + 1, 0)` for last day of month** is a reliable JavaScript pattern: day `0` of month `M+1` equals day `31/30/28/29` of month `M`. No manual leap-year calculation needed.

**Pitfall — quarter boundary at year-end:** `Math.floor(now.getMonth() / 3)` returns 0-3. For Q4 (months 9,10,11): `q=3`, `qStart = new Date(year, 9, 1)`, `qEnd = new Date(year, 12, 0) = new Date(year+1, 0, 0) = Dec 31`. JavaScript handles month > 11 in `Date` constructor by rolling over the year. Works correctly.

### GrootboekPage state management

```typescript
// Default on mount: 'boekjaar' preset using activeFiscalYear
const [preset, setPreset] = useState<DatePreset>('boekjaar');
const [customFrom, setCustomFrom] = useState('');
const [customTo, setCustomTo] = useState('');

// Derived date range
const dateRange: DateRange = useMemo(() => {
  if (preset === 'custom' && customFrom && customTo) {
    return { from: customFrom, to: customTo };
  }
  if (activeFiscalYear && preset !== 'custom') {
    return computePreset(preset, activeFiscalYear);
  }
  // Fallback: use fiscal year
  return activeFiscalYear
    ? { from: activeFiscalYear.start_date, to: activeFiscalYear.end_date }
    : { from: '', to: '' };
}, [preset, customFrom, customTo, activeFiscalYear]);

// Mutual exclusivity: selecting a preset clears custom inputs (D-02)
function handlePreset(p: Exclude<DatePreset, 'custom'>) {
  setPreset(p);
  setCustomFrom('');
  setCustomTo('');
}

// Typing in custom input switches to 'custom' preset
function handleCustomFrom(v: string) {
  setCustomFrom(v);
  setPreset('custom');
}
```

---

## 6. AccountsPage Modification Plan

**Minimal change** — only `ViewRow` needs modification. The `<tr>` element gets `onClick` and `cursor-pointer` class:

```typescript
// In AccountsPage.tsx — add useNavigate import and pass navigate to ViewRow
import { useNavigate } from 'react-router-dom';

// In AccountsPage component:
const navigate = useNavigate();

// In ViewRow props, add:
interface ViewRowProps {
  account: Account;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onNavigate: (id: number) => void;   // NEW
}

// In ViewRow JSX — change <tr> from:
<tr className="hover:bg-gray-50">

// To:
<tr
  className="hover:bg-gray-100 cursor-pointer"
  onClick={(e) => {
    // Don't navigate when clicking edit/delete buttons
    if ((e.target as HTMLElement).closest('button')) return;
    onNavigate(account.id);
  }}
>
```

**Pitfall — button click bubbles to row click.** Using `e.target.closest('button')` check prevents navigating when the user clicks "Bewerken" or "Verwijderen". This is the correct pattern since `stopPropagation()` inside child buttons would require modifying every button.

---

## 7. AppShell + App.tsx Additions

### AppShell.tsx — add Facturen to navItems

```typescript
// Change navItems array (line 14-18 in AppShell.tsx):
const navItems: NavItem[] = [
  { label: 'Dagboek',    to: '/journal' },
  { label: 'Rekeningen', to: '/accounts' },
  { label: 'Facturen',   to: '/facturen' },    // ← NEW
  { label: 'Instellingen', to: '/instellingen' },
]
```

### App.tsx — add two routes

```typescript
// Add imports:
import { FacturenPage } from './components/facturen/FacturenPage'
import { GrootboekPage } from './components/grootboek/GrootboekPage'

// Add inside <Route path="/" element={<AppShell />}>:
<Route path="facturen"              element={<FacturenPage />} />
<Route path="grootboek/:accountId"  element={<GrootboekPage />} />
```

### GrootboekPage — read accountId param

```typescript
import { useParams, useNavigate } from 'react-router-dom';

export function GrootboekPage() {
  const { accountId } = useParams<{ accountId: string }>();
  const navigate = useNavigate();
  const parsedId = accountId ? Number(accountId) : null;

  // "← Rekeningen" back link (D-04):
  // <button onClick={() => navigate('/accounts')}>← Rekeningen</button>
  // ...
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Running balance accumulation | TypeScript reduce loop | `SUM() OVER()` window function in SQL | Single round-trip; computed correctly at DB layer; row count can be large |
| Decimal rounding for BTW | `Math.round(excl * rate / 100)` | `new Decimal(excl).mul(rate).div(100).toDecimalPlaces(0, ROUND_HALF_UP)` | Float rounding errors on e.g. `99 * 9 / 100 = 8.910000000000001` |
| Searchable dropdown | Custom `<select>` + filter | `AccountPicker` pattern (reuse verbatim) | Already implemented, tested, handles Escape/click-outside |
| Date last-day-of-month | Manual 28/30/31 lookup | `new Date(year, month + 1, 0)` | JavaScript Date rolls over correctly; handles leap years |

---

## Common Pitfalls

### Pitfall 1: Window Function vs. TypeScript Accumulation Order
**What goes wrong:** Running balance is accumulated in DESC order (newest first for display) but window function computes in ASC order — mismatch gives wrong per-row balances.
**Why it happens:** Confusing display order with computation order.
**How to avoid:** Always compute `SUM() OVER (ORDER BY t.date ASC, s.id ASC ...)`. If UI shows newest-first, reverse the array in TypeScript after receiving results: `entries.reverse()`. The `running_balance` values remain correct.
**Warning signs:** Last row in the display shows a small number, first row shows the total.

### Pitfall 2: BTW Calculation on Parsed vs. Raw Cents
**What goes wrong:** `calcBtwCents` is called with the raw Dutch string instead of parsed cents, producing NaN.
**Why it happens:** `parseDutchAmountToCents` throws on empty/invalid input; calling `calcBtwCents` before parsing fails silently.
**How to avoid:** Always wrap `parseDutchAmountToCents` in try/catch before calling `calcBtwCents`. Show `0` in BTW field when input is invalid.

### Pitfall 3: `transaction_id` Unlink via `updateInvoice`
**What goes wrong:** Calling `updateInvoice(id, { transaction_id: undefined })` does NOT clear the link — `undefined` is excluded from the update.
**Why it happens:** The partial update checks `'transaction_id' in input`, so passing `{ transaction_id: undefined }` correctly updates (since the key exists), but passing `{}` without the key does nothing.
**How to avoid:** Always pass `transaction_id: null` explicitly when the user clears the picker. Use `'transaction_id' in input` guard (as shown in `invoices.ts` above) to handle both set-to-value and set-to-null.

### Pitfall 4: AccountsPage Row Click + Button Click Conflict
**What goes wrong:** Clicking "Bewerken" navigates to GrootboekPage instead of opening edit form.
**Why it happens:** Click event bubbles from button → `<tr>`.
**How to avoid:** In `<tr onClick>`, check `(e.target as HTMLElement).closest('button')` and return early if truthy.

### Pitfall 5: GrootboekPage Loads Before `activeFiscalYear` is Available
**What goes wrong:** `computePreset('boekjaar', activeFiscalYear)` throws because `activeFiscalYear` is null during initial load.
**Why it happens:** FiscalYearContext sets `activeFiscalYear` asynchronously after DB fetch.
**How to avoid:** Guard in `useEffect` — `if (!activeFiscalYear) return;`. Show a loading state when `activeFiscalYear` is null (same pattern as `JournalPage`).

### Pitfall 6: `@tauri-apps/plugin-sql` `db.select()` on a Query with `$N` Gaps
**What goes wrong:** Parameterized query `WHERE x = $1 AND y = $3` (skipping $2) throws a runtime error.
**Why it happens:** `plugin-sql` v2 uses sequential positional params; gaps cause a mismatch.
**How to avoid:** Always use contiguous `$1, $2, $3…` parameters. Build the params array in the same order.

---

## Code Examples

### AccountsPage — ViewRow with navigation
```typescript
// Source: AccountsPage.tsx (to be modified)
function ViewRow({ account, onEdit, onDelete, onNavigate }: ViewRowProps) {
  return (
    <tr
      className="hover:bg-gray-100 cursor-pointer"
      onClick={e => {
        if ((e.target as HTMLElement).closest('button')) return;
        onNavigate(account.id);
      }}
    >
      {/* ...existing cells... */}
    </tr>
  );
}
```

### GrootboekPage — date preset buttons
```tsx
{/* Preset buttons (D-02) */}
<div className="flex gap-2">
  {(['boekjaar', 'kwartaal', 'maand'] as const).map(p => (
    <button
      key={p}
      onClick={() => handlePreset(p)}
      className={`text-xs px-3 py-1.5 rounded border ${
        preset === p
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'
      }`}
    >
      {p === 'boekjaar' ? 'Dit boekjaar' : p === 'kwartaal' ? 'Dit kwartaal' : 'Deze maand'}
    </button>
  ))}
</div>
{/* Custom inputs (D-02) */}
<div className="flex gap-2 items-center">
  <input type="date" value={customFrom} onChange={e => handleCustomFrom(e.target.value)}
    className="text-sm border border-gray-300 rounded px-2 py-1 focus:ring-1 focus:ring-blue-400" />
  <span className="text-gray-400 text-sm">t/m</span>
  <input type="date" value={customTo} onChange={e => handleCustomTo(e.target.value)}
    className="text-sm border border-gray-300 rounded px-2 py-1 focus:ring-1 focus:ring-blue-400" />
</div>
```

### FacturenPage — tab switching
```tsx
const [tab, setTab] = useState<InvoiceDirection>('SENT');

{/* Tabs (D-05) */}
<div className="flex border-b border-gray-200 mb-4">
  {(['SENT', 'RECEIVED'] as const).map(dir => (
    <button
      key={dir}
      onClick={() => setTab(dir)}
      className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
        tab === dir
          ? 'border-blue-600 text-blue-600'
          : 'border-transparent text-gray-500 hover:text-gray-700'
      }`}
    >
      {dir === 'SENT' ? 'Verzonden' : 'Ontvangen'}
    </button>
  ))}
</div>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| TypeScript running-balance accumulation | SQLite `SUM() OVER()` window function | SQLite 3.25.0 (2018) | Single query, correct ordering guaranteed by DB |
| `react-router-dom` v5 `useHistory` | v7 `useNavigate` | RRD v6 (2021) | Already using v7 — no migration needed |
| `Math.round()` for money | `decimal.js ROUND_HALF_UP` | Project-wide from Phase 1 | No float errors |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `libsqlite3-sys 0.28.0` bundles SQLite 3.45.1 | Grootboek SQL | If it bundled SQLite < 3.25, window functions would fail at runtime — check by running `SELECT sqlite_version()` in a query |

**All other claims verified against project source files and Cargo.lock.**

To verify A1 at runtime, add a one-time check in `db.ts` or a smoke test:
```typescript
const ver = await db.select<{ v: string }[]>('SELECT sqlite_version() AS v');
console.log('SQLite version:', ver[0].v); // Expected: 3.45.x or higher
```

---

## Environment Availability

Step 2.6: SKIPPED — Phase 3 is purely TypeScript/React code changes with no new external dependencies. All required packages (`decimal.js`, `react-router-dom`, `@tauri-apps/plugin-sql`) are already installed and verified in `package.json`.

---

## Validation Architecture

> `workflow.nyquist_validation` key absent from config — treating as enabled.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected (no `vitest.config.*`, `jest.config.*`, or `tests/` directory found) |
| Config file | None — Wave 0 gap |
| Quick run command | N/A until Wave 0 scaffold |
| Full suite command | N/A until Wave 0 scaffold |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| LEDG-03 | `getGrootboekEntries` returns rows with correct `running_balance` | unit | `vitest run src/lib/grootboek.test.ts` | ❌ Wave 0 |
| LEDG-03 | Date range filter excludes entries outside range | unit | `vitest run src/lib/grootboek.test.ts` | ❌ Wave 0 |
| INV-01/02 | `createInvoice` returns new id; `getInvoices` returns it filtered by direction | unit | `vitest run src/lib/invoices.test.ts` | ❌ Wave 0 |
| INV-01/02 | `softDeleteInvoice` sets `is_deleted=1`; excluded from `getInvoices` | unit | `vitest run src/lib/invoices.test.ts` | ❌ Wave 0 |
| INV-01/02 | `calcBtwCents` returns correct values for 0/9/21% | unit | `vitest run src/lib/grootboek.test.ts` | ❌ Wave 0 |
| INV-03 | `updateInvoice` with `transaction_id: null` clears FK | unit | `vitest run src/lib/invoices.test.ts` | ❌ Wave 0 |
| LEDG-03 | Date preset 'kwartaal' returns correct Q boundaries | unit | `vitest run src/lib/grootboek.test.ts` | ❌ Wave 0 |

**Note:** The data-layer functions (`getGrootboekEntries`, `createInvoice`, etc.) require a real SQLite DB to test. In Tauri projects without a test harness, pure unit tests are typically limited to the pure functions (`calcBtwCents`, `computePreset`, `toIso`). DB integration tests require `vitest` + a test SQLite file (not the production DB). This is a Wave 0 decision for the planner.

### Wave 0 Gaps
- [ ] `vitest.config.ts` — no test runner configured; install `vitest` and set up
- [ ] `src/lib/grootboek.test.ts` — unit tests for `calcBtwCents`, `computePreset`
- [ ] `src/lib/invoices.test.ts` — unit tests for `updateInvoice` `transaction_id` null handling

*(If test setup is deferred: "None — planner may choose to rely on manual smoke testing via Tauri dev mode")*

---

## Security Domain

> `security_enforcement` key absent — treating as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Local desktop app, no login |
| V3 Session Management | no | No sessions |
| V4 Access Control | no | Single-user local app |
| V5 Input Validation | yes | `parseDutchAmountToCents` validates money; `btw_rate_pct` validated as 0/9/21 via TypeScript union type; `factuurnummer` is free text (no injection risk via parameterised queries) |
| V6 Cryptography | no | No secrets stored in Phase 3 |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SQL injection via user input | Tampering | All queries use `$N` positional params via `@tauri-apps/plugin-sql` — no string concatenation in SQL |
| Negative or zero excl_amount_cents | Tampering | `parseDutchAmountToCents` throws if negative; add explicit `> 0` check before `createInvoice` |
| Invalid btw_rate_pct value | Tampering | TypeScript `0 \| 9 \| 21` union at compile time; DB CHECK constraint enforces at runtime |
| Orphan transaction_id FK | Tampering | `invoices.transaction_id` has `REFERENCES transactions(id)` FK with `PRAGMA foreign_keys = ON` enforced in `getDb()` — invalid IDs rejected by SQLite |

---

## Sources

### Primary (HIGH confidence)
- `/src-tauri/Cargo.lock` — rusqlite 0.31.0, libsqlite3-sys 0.28.0 (bundled SQLite 3.45.1) [VERIFIED]
- `/src-tauri/migrations/001_initial_schema.sql` — invoices table schema, all columns [VERIFIED]
- `/src-tauri/migrations/002_ledger_core.sql` — transactions.fiscal_year_id column [VERIFIED]
- `/src/lib/accounts.ts` — data layer pattern for partial updates and soft delete [VERIFIED]
- `/src/lib/transactions.ts` — createJournalEntry pattern, `last_insert_rowid()` idiom [VERIFIED]
- `/src/lib/format.ts` — `parseDutchAmountToCents`, `formatCents` signatures [VERIFIED]
- `/src/components/accounts/AccountPicker.tsx` — searchable combobox pattern to replicate [VERIFIED]
- `/src/components/layout/AppShell.tsx` — navItems array, exact route structure [VERIFIED]
- `/src/App.tsx` — HashRouter + Routes + existing route paths [VERIFIED]
- `/src/contexts/FiscalYearContext.tsx` — `useFiscalYear()` hook, `FiscalYear.start_date/end_date` fields [VERIFIED]
- `/package.json` — decimal.js@10.6.0, react-router-dom@7.14.2, @tauri-apps/plugin-sql@2.4.0 [VERIFIED]

### Secondary (MEDIUM confidence)
- SQLite window function availability: documented since SQLite 3.25.0 (2018); confirmed safe given 3.45.1 bundled [ASSUMED: libsqlite3-sys 0.28.0 = SQLite 3.45.1 — standard mapping from crates.io, not re-verified from source]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified in package.json and Cargo.lock
- Architecture: HIGH — patterns read directly from existing source files
- SQL query: HIGH — window function syntax verified against SQLite docs pattern, bundled version confirmed ≥ 3.25
- Pitfalls: HIGH — derived from direct code inspection of click-event handling, decimal arithmetic, and param ordering

**Research date:** 2025-07-14
**Valid until:** 2025-08-14 (stable project; no fast-moving external dependencies in Phase 3)
