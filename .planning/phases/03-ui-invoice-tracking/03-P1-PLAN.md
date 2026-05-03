# Phase 3 — Wave 1: Data Layer + Shared Component

## Goal

Implement the grootboek query helper, date-preset utility, full invoice CRUD layer, and the reusable `TransactionPicker` dropdown — everything downstream plans depend on before writing a single line of UI.

## Dependencies

- None (Wave 1 — builds on Phase 2 data layer only)

## Context

**Decisions in effect:**
- D-03: Running balance is a single signed integer column (`running_balance`); positive = debit balance
- D-07: Invoice fields: `factuurnummer`, `date`, `counterparty`, `excl_amount_cents`, `btw_rate_pct`, `btw_amount_cents`, `transaction_id`
- D-08: BTW = `new Decimal(exclCents).mul(ratePct).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()`
- D-09: Soft delete invoices (`is_deleted = 1`)
- D-10: TransactionPicker shows journal entries as `#reference — date — description`; null = no link
- D-11: `transaction_id` unlinking: check `'transaction_id' in input` (not `!== undefined`) to allow explicit `null`

**Critical constraints:**
- All DB access through `getDb()` from `src/lib/db.ts` — never import `Database` directly
- `db.select<T[]>()` for reads, `db.execute()` for writes — raw SQL only
- Money: INTEGER eurocents always — `excl_amount_cents` and `btw_amount_cents` are `INTEGER NOT NULL` in the schema
- The `invoices` table is **fully defined** in `001_initial_schema.sql` — **do NOT create any migration files**
- SQLite 3.45.1 is confirmed — window function (`SUM() OVER (...)`) is supported; no fallback needed
- `decimal.js` is already installed (used in `format.ts`)

**Files to read before starting:**
- `src/lib/db.ts` — `getDb()` singleton pattern
- `src/lib/accounts.ts` — canonical pattern for interface + CRUD (partial-update index counting, soft delete)
- `src/lib/format.ts` — `parseDutchAmountToCents`, `formatCents`
- `src/components/accounts/AccountPicker.tsx` — pattern to clone for `TransactionPicker`
- `src-tauri/migrations/001_initial_schema.sql` — exact `invoices` column names and types

---

## Tasks

### Task 1: `src/lib/grootboek.ts` and `src/lib/datePresets.ts`

**Create `src/lib/datePresets.ts`:**

```typescript
// src/lib/datePresets.ts
// Date-range helpers for the Grootboek filter bar (D-02).
import type { FiscalYear } from './fiscalYears';

export type DatePreset = 'year' | 'quarter' | 'month';

export function getPresetRange(
  preset: DatePreset,
  fy: FiscalYear,
): { from: string; to: string } {
  const today = new Date();
  if (preset === 'year') return { from: fy.start_date, to: fy.end_date };
  if (preset === 'quarter') {
    const q = Math.floor(today.getMonth() / 3);
    const from = new Date(today.getFullYear(), q * 3, 1);
    const to   = new Date(today.getFullYear(), q * 3 + 3, 0);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }
  // month
  const from = new Date(today.getFullYear(), today.getMonth(), 1);
  const to   = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
```

**Create `src/lib/grootboek.ts`:**

```typescript
// src/lib/grootboek.ts
// Grootboek (general ledger) query helper.
// D-03: Single signed running_balance; positive = debit balance.
// Window function confirmed available on SQLite 3.45.1.
import { getDb } from './db';

export interface GrootboekEntry {
  split_id: number;
  date: string;            // ISO-8601 YYYY-MM-DD
  reference: string | null;
  omschrijving: string;
  amount_cents: number;    // signed: positive = debit, negative = credit
  running_balance: number; // cumulative signed balance up to and including this row
}

/**
 * Return all splits for an account within the given date range,
 * ordered oldest-first, with a cumulative signed running balance.
 */
export async function getGrootboekEntries(
  accountId: number,
  from: string, // ISO-8601 YYYY-MM-DD
  to: string,   // ISO-8601 YYYY-MM-DD
): Promise<GrootboekEntry[]> {
  const db = await getDb();
  return db.select<GrootboekEntry[]>(
    `SELECT
       s.id          AS split_id,
       t.date,
       t.reference,
       t.description AS omschrijving,
       s.amount_cents,
       SUM(s.amount_cents) OVER (
         ORDER BY t.date ASC, s.id ASC
         ROWS UNBOUNDED PRECEDING
       ) AS running_balance
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     WHERE s.account_id = $1
       AND t.is_deleted = 0
       AND t.date BETWEEN $2 AND $3
     ORDER BY t.date ASC, s.id ASC`,
    [accountId, from, to],
  );
}
```

---

### Task 2: `src/lib/invoices.ts`

Create the full invoice data-access layer following the same pattern as `accounts.ts`.

```typescript
// src/lib/invoices.ts
// Invoice CRUD — SENT (verzonden) and RECEIVED (ontvangen).
// D-09: Soft delete only (is_deleted = 1).
// D-11: 'transaction_id' in input check allows explicit null to unlink.
import { getDb } from './db';

export type InvoiceDirection = 'SENT' | 'RECEIVED';

export interface Invoice {
  id: number;
  direction: InvoiceDirection;
  factuurnummer: string;
  date: string;             // ISO-8601 YYYY-MM-DD
  counterparty: string;     // klant (SENT) or leverancier (RECEIVED)
  excl_amount_cents: number; // INTEGER eurocents ex-BTW
  btw_amount_cents: number;  // INTEGER eurocents BTW
  btw_rate_pct: 0 | 9 | 21;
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

export interface UpdateInvoiceInput {
  factuurnummer?: string;
  date?: string;
  counterparty?: string;
  excl_amount_cents?: number;
  btw_amount_cents?: number;
  btw_rate_pct?: 0 | 9 | 21;
  /** Use 'transaction_id' in input (not !== undefined) to allow explicit null (D-11). */
  transaction_id?: number | null;
}

/**
 * Return all non-deleted invoices for a given direction,
 * optionally filtered to a fiscal-year date range, newest first.
 */
export async function getInvoices(
  direction: InvoiceDirection,
  dateRange?: { from: string; to: string },
): Promise<Invoice[]> {
  const db = await getDb();
  const cols = `id, direction, factuurnummer, date, counterparty,
                excl_amount_cents, btw_amount_cents, btw_rate_pct,
                transaction_id, is_deleted, created_at`;
  if (dateRange) {
    return db.select<Invoice[]>(
      `SELECT ${cols} FROM invoices
       WHERE direction = $1 AND is_deleted = 0
         AND date BETWEEN $2 AND $3
       ORDER BY date DESC, id DESC`,
      [direction, dateRange.from, dateRange.to],
    );
  }
  return db.select<Invoice[]>(
    `SELECT ${cols} FROM invoices
     WHERE direction = $1 AND is_deleted = 0
     ORDER BY date DESC, id DESC`,
    [direction],
  );
}

/** Insert a new invoice and return its new rowid. */
export async function createInvoice(input: CreateInvoiceInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    `INSERT INTO invoices
       (direction, factuurnummer, date, counterparty,
        excl_amount_cents, btw_amount_cents, btw_rate_pct, transaction_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      input.direction,
      input.factuurnummer,
      input.date,
      input.counterparty,
      input.excl_amount_cents,
      input.btw_amount_cents,
      input.btw_rate_pct,
      input.transaction_id ?? null,
    ],
  );
  return result.lastInsertId;
}

/**
 * Partially update an invoice.
 * Set transaction_id: null to unlink — checked with 'transaction_id' in input,
 * NOT input.transaction_id !== undefined, so explicit null is accepted (D-11).
 */
export async function updateInvoice(id: number, input: UpdateInvoiceInput): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  if (input.factuurnummer     !== undefined) { sets.push(`factuurnummer = $${idx++}`);     params.push(input.factuurnummer); }
  if (input.date              !== undefined) { sets.push(`date = $${idx++}`);              params.push(input.date); }
  if (input.counterparty      !== undefined) { sets.push(`counterparty = $${idx++}`);      params.push(input.counterparty); }
  if (input.excl_amount_cents !== undefined) { sets.push(`excl_amount_cents = $${idx++}`); params.push(input.excl_amount_cents); }
  if (input.btw_amount_cents  !== undefined) { sets.push(`btw_amount_cents = $${idx++}`);  params.push(input.btw_amount_cents); }
  if (input.btw_rate_pct      !== undefined) { sets.push(`btw_rate_pct = $${idx++}`);      params.push(input.btw_rate_pct); }
  // D-11: key presence check — allows explicit null to unlink transaction
  if ('transaction_id' in input) { sets.push(`transaction_id = $${idx++}`); params.push(input.transaction_id ?? null); }

  if (sets.length === 0) return;
  params.push(id);
  await db.execute(`UPDATE invoices SET ${sets.join(', ')} WHERE id = $${idx}`, params);
}

/** Soft-delete an invoice (D-09). */
export async function softDeleteInvoice(id: number): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE invoices SET is_deleted = 1 WHERE id = $1', [id]);
}
```

---

### Task 3: `src/components/facturen/TransactionPicker.tsx`

Clone `AccountPicker.tsx` and adapt for journal-entry selection with a null ("geen koppeling") option.

**Key differences from AccountPicker:**
- Props: `transactions: TransactionSummary[]`, `value: number | null`, `onChange: (id: number | null) => void`
- `TransactionSummary` is defined and **exported** from this file (callers use it)
- First list item is always a "Geen koppeling" entry with value `null` — selecting it calls `onChange(null)`
- Display label: `#${t.reference ?? '?'} — ${t.date} — ${t.description}` (truncate to ~60 chars with CSS `truncate`)
- Search filters on reference, date, and description
- Trigger shows "Geen koppeling" when value is null; otherwise shows the matched entry's label
- All Dutch strings: placeholder `"Zoek boeking…"`, empty state `"Geen boekingen gevonden"`

```typescript
// src/components/facturen/TransactionPicker.tsx
// Searchable dropdown to link an invoice to a journal entry (D-10).
// Clone of AccountPicker + null/"Geen koppeling" first option.
import { useState, useEffect, useRef } from 'react';

export interface TransactionSummary {
  id: number;
  reference: string | null;
  date: string;         // ISO-8601 YYYY-MM-DD
  description: string;
}

interface TransactionPickerProps {
  transactions: TransactionSummary[];
  value: number | null;
  onChange: (id: number | null) => void;
  disabled?: boolean;
}

function label(t: TransactionSummary): string {
  return `#${t.reference ?? '?'} — ${t.date} — ${t.description}`;
}

export function TransactionPicker({ transactions, value, onChange, disabled }: TransactionPickerProps) {
  const [open, setOpen]   = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = value !== null ? transactions.find(t => t.id === value) ?? null : null;

  const q = search.toLowerCase();
  const filtered = transactions.filter(t =>
    (t.reference ?? '').toLowerCase().includes(q) ||
    t.date.includes(q) ||
    t.description.toLowerCase().includes(q),
  );

  // Click-outside closes dropdown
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

  const triggerLabel = selected ? label(selected) : 'Geen koppeling';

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
        <span className={`truncate ${selected ? 'text-gray-900' : 'text-gray-400'}`}>
          {triggerLabel}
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
              placeholder="Zoek boeking…"
              className="w-full text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1" role="listbox">
            {/* Null option — always visible, not filtered */}
            <li
              role="option"
              aria-selected={value === null}
              onClick={() => handleSelect(null)}
              className={`px-3 py-2 text-sm cursor-pointer italic
                ${value === null ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-500 hover:bg-gray-50'}`}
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
                className={`px-3 py-2 text-sm cursor-pointer truncate
                  ${t.id === value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                {label(t)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
```

---

## Verification

After completing all three tasks, verify:

1. **TypeScript compiles without errors:**
   ```
   npx tsc --noEmit
   ```
   Expected: zero errors.

2. **Module exports resolve correctly** — grep confirms all public symbols are exported:
   ```
   grep -c "^export" src/lib/grootboek.ts       # expect ≥ 2 (interface + function)
   grep -c "^export" src/lib/invoices.ts        # expect ≥ 6 (types + functions)
   grep -c "^export" src/lib/datePresets.ts     # expect ≥ 2 (type + function)
   grep -c "^export" src/components/facturen/TransactionPicker.tsx  # expect ≥ 2 (interface + component)
   ```

3. **No migration files were created** (confirmed constraint):
   ```
   ls src-tauri/migrations/
   ```
   Expected: only `001_initial_schema.sql` (and any prior migration files from Phase 2).

4. **`transaction_id` unlink logic uses key-presence check** (not value check):
   ```
   grep "'transaction_id' in input" src/lib/invoices.ts
   ```
   Expected: one match.

5. **Window function SQL is verbatim from research** — confirm it appears in grootboek.ts:
   ```
   grep "ROWS UNBOUNDED PRECEDING" src/lib/grootboek.ts
   ```
   Expected: one match.

6. **App builds and launches** — run `npm run tauri dev` briefly; confirm no console errors on startup (no runtime import failures).

## Threat Model

| Risk | Description | Mitigation |
|------|-------------|------------|
| SQL injection via accountId/dates | `getGrootboekEntries` params come from React route and UI controls | Parameterised queries (`$1`, `$2`, `$3`) — no string concatenation of user input into SQL |
| Integer overflow in BTW cents | Very large `excl_amount_cents` × 21% could exceed `Number.MAX_SAFE_INTEGER` | `decimal.js` arithmetic in `updateInvoice` callers (InvoiceForm) prevents float rounding; raw cents stored as SQLite INTEGER which is 64-bit |
| Phantom unlink bug | Passing `{ transaction_id: undefined }` could silently skip FK clear | `'transaction_id' in input` guard (D-11) correctly distinguishes missing key from explicit null |
| No-migration invariant | Future developer adding migration for invoices table | Comment in `invoices.ts` header: "invoices table fully defined in 001_initial_schema.sql — no further migrations needed" |
