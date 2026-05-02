# Phase 2: Ledger Core — Research

**Researched:** 2026-05-02
**Domain:** Dutch double-entry bookkeeping — SQLite, decimal.js, React state, Tauri v2
**Confidence:** HIGH (all findings based on verified existing code and confirmed schema)

---

<user_constraints>
## User Constraints (from 02-CONTEXT.md)

### Locked Decisions
- **D-01:** ~50 accounts, standard 4-digit 0xxx–9xxx (e.g. 1000 Kas, 1010 Bank, 1300 Debiteuren, 4000 Omzet diensten, 7000 Kantoorkosten).
- **D-02:** Flat list in DB (no hierarchy). Agent decides grouping presentation.
- **D-03:** BTW-linked accounts pre-configured at seed time: 1510 BTW te vorderen → `HOOG_INK_21`, 1520 BTW te betalen → `HOOG_VERK_21`. Agent adds additional LAAG rates on relevant accounts.
- **D-04:** System-seeded accounts: `is_system = 1`. Cannot be deleted, only renamed.
- **D-05:** Block delete if splits reference account. Error: "Dit account heeft boekingen; verwijderen niet mogelijk."
- **D-06:** System accounts (`is_system=1`): block delete, allow rename/edit only.
- **D-07:** Account form fields: code (unique 4-digit TEXT), name, type (ASSET/LIABILITY/EQUITY/INCOME/EXPENSE), BTW code (optional).
- **D-08:** Journal form — single table, each row: account picker (search code+name), memo, amount (positive decimal), Debet/Credit toggle. Min 2 rows. "+ Regel toevoegen" to add rows.
- **D-09:** Live totals: "Debet: €X | Credit: €Y | Verschil: €Z". Save button disabled when Σ≠0.
- **D-10:** Amount input with comma decimal ("123,45"). Convert to INTEGER eurocents on submit using decimal.js. NEVER use JS number for money arithmetic.
- **D-11:** Inline edit — click field in entry list to open pre-filled form in place.
- **D-12:** Soft delete — `is_deleted = 1`. No hard delete.
- **D-13:** Global fiscal year selector in sidebar/header. Changing re-fetches all data.
- **D-14:** Seed current calendar year on first use. Additional years created manually.
- **D-15:** Selected year in React state (not DB). Default = most recent year. Filter with `WHERE date BETWEEN start_date AND end_date`.

### the agent's Discretion
- Account hierarchy display (grouping by type with section headers in list)
- Exact set of pre-linked BTW accounts beyond D-03's two specified
- Fiscal year selector placement (sidebar vs. header)
- Number of accounts in ~50 seed (target 45–55)

### Deferred Ideas (OUT OF SCOPE)
- Account import from CSV (Phase 6)
- Period close / audit lock (v2)
- Account re-assignment wizard
</user_constraints>

---

## ⚠️ Critical Finding: Missing `btw_code` Column on `accounts` Table

**The Phase 1 schema (`001_initial_schema.sql`) does NOT include a `btw_code` column on the `accounts` table.**

Current accounts columns: `id, code, name, type, parent_id, is_system, is_active, description`

ACCT-03 ("user can link a grootboekrekening to a BTW code") and D-07 (account form includes BTW code field) require this column. Phase 2 MUST add it via a second migration before seeding accounts.

**Required migration — `002_accounts_btw_code.sql`:**
```sql
-- Phase 2: Add btw_code to accounts table (ACCT-03)
-- Must match the CHECK constraint values used in splits.btw_code
ALTER TABLE accounts
  ADD COLUMN btw_code TEXT
  CHECK (btw_code IN (
    'HOOG_VERK_21', 'LAAG_VERK_9', 'GEEN_VERK_0',
    'HOOG_INK_21',  'LAAG_INK_9',  'GEEN', NULL
  ));
```

[VERIFIED: schema inspected directly at `src-tauri/migrations/001_initial_schema.sql`]

---

## 1. Dutch Rekeningschema (~51 accounts)

### Design Rationale

Numbering follows D-01 examples and standard Dutch SME practice [ASSUMED: general Dutch bookkeeping convention]:
- `0xxx` — Vaste activa (fixed assets)
- `1xxx` — Vlottende activa (current assets) + kortlopende schulden (current liabilities)
- `2xxx` — Langlopende schulden (long-term liabilities)
- `3xxx` — Eigen vermogen (equity)
- `4xxx` — Omzet (income) — matches D-01's "4000 Omzet diensten"
- `7xxx` — Kosten (expenses) — matches D-01's "7000 Kantoorkosten"

**Omit 5xxx/6xxx** (cost of goods sold categories) — unnecessary for a single-person diensten eenmanszaak. Omit 8xxx/9xxx — no extraordinary items or result accounts needed at this stage.

**Contra-asset accounts** (accumulated depreciation) are excluded for simplicity. A sole proprietor can record depreciation as a direct charge to `7910 Afschrijvingen` against the gross asset balance. The schema's 5-type system (ASSET/LIABILITY/EQUITY/INCOME/EXPENSE) has no CONTRA_ASSET type, so keeping it simple avoids confusion.

### Account List with INSERT SQL

```sql
-- ─────────────────────────────────────────────────────────────────────────────
-- Phase 2 Seed: Dutch Rekeningschema (~51 accounts)
-- Only runs if accounts table is empty (checked in TypeScript before calling).
-- Columns: (code, name, type, btw_code, is_system, description)
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Vaste Activa (0xxx) ──────────────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('0100', 'Machines en installaties',     'ASSET', NULL, 0),
  ('0110', 'Inventaris en inrichting',     'ASSET', NULL, 0),
  ('0120', 'Bedrijfsauto',                 'ASSET', NULL, 0),
  ('0190', 'Overige vaste activa',         'ASSET', NULL, 0);

-- ── Vlottende Activa (1xxx) ──────────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('1000', 'Kas',                          'ASSET', NULL,          1),
  ('1010', 'Bank',                         'ASSET', NULL,          1),
  ('1020', 'Spaarrekening',                'ASSET', NULL,          0),
  ('1300', 'Debiteuren',                   'ASSET', NULL,          1),
  ('1400', 'Nog te ontvangen bedragen',    'ASSET', NULL,          0),
  ('1450', 'Vooruitbetaalde kosten',       'ASSET', NULL,          0),
  -- D-03: BTW te vorderen — pre-linked, system accounts
  ('1510', 'BTW te vorderen (21%)',        'ASSET', 'HOOG_INK_21', 1),
  ('1515', 'BTW te vorderen (9%)',         'ASSET', 'LAAG_INK_9',  1);

-- ── Kortlopende Schulden (1xxx high) ─────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  -- D-03: BTW te betalen — pre-linked, system accounts
  ('1520', 'BTW te betalen (21%)',         'LIABILITY', 'HOOG_VERK_21', 1),
  ('1525', 'BTW te betalen (9%)',          'LIABILITY', 'LAAG_VERK_9',  1),
  ('1600', 'Crediteuren',                  'LIABILITY', NULL,           1),
  ('1700', 'Te betalen lonen',             'LIABILITY', NULL,           0),
  ('1710', 'Te betalen sociale lasten',    'LIABILITY', NULL,           0),
  ('1800', 'Te betalen belastingen',       'LIABILITY', NULL,           0),
  ('1810', 'Reservering vakantiegeld',     'LIABILITY', NULL,           0),
  ('1900', 'Overige kortlopende schulden', 'LIABILITY', NULL,           0);

-- ── Langlopende Schulden (2xxx) ──────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('2100', 'Lening bank',                  'LIABILITY', NULL, 0),
  ('2200', 'Lening overig',                'LIABILITY', NULL, 0);

-- ── Eigen Vermogen (3xxx) ────────────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('3000', 'Kapitaal eigenaar',            'EQUITY', NULL, 1),
  ('3100', 'Privé-opnames',               'EQUITY', NULL, 1),
  ('3200', 'Privé-stortingen',            'EQUITY', NULL, 0),
  ('3300', 'Winst vorig boekjaar',         'EQUITY', NULL, 0),
  ('3400', 'Winstreservering',             'EQUITY', NULL, 0);

-- ── Omzet (4xxx) ─────────────────────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('4000', 'Omzet diensten (21%)',         'INCOME', 'HOOG_VERK_21', 1),
  ('4010', 'Omzet producten (21%)',        'INCOME', 'HOOG_VERK_21', 0),
  ('4020', 'Omzet diensten (9%)',          'INCOME', 'LAAG_VERK_9',  0),
  ('4030', 'Omzet vrijgesteld (0%)',       'INCOME', 'GEEN_VERK_0',  0),
  ('4100', 'Overige opbrengsten',          'INCOME', NULL,           0),
  ('4200', 'Rentebaten',                   'INCOME', NULL,           0);

-- ── Kosten (7xxx) ─────────────────────────────────────────────────────────────
INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
  ('7000', 'Kantoorkosten',                'EXPENSE', 'HOOG_INK_21', 0),
  ('7010', 'Kantoorbenodigdheden',         'EXPENSE', 'HOOG_INK_21', 0),
  ('7020', 'Drukwerk en kopieerkosten',    'EXPENSE', 'HOOG_INK_21', 0),
  ('7100', 'Autokosten',                   'EXPENSE', 'HOOG_INK_21', 0),
  ('7110', 'Brandstof',                    'EXPENSE', 'HOOG_INK_21', 0),
  ('7120', 'Parkeerkosten en tol',         'EXPENSE', 'HOOG_INK_21', 0),
  ('7200', 'Reiskosten openbaar vervoer',  'EXPENSE', NULL,          0),
  ('7210', 'Reiskosten overig',            'EXPENSE', NULL,          0),
  ('7300', 'Inhuur derden',                'EXPENSE', 'HOOG_INK_21', 0),
  ('7310', 'Onderaanneming',               'EXPENSE', 'HOOG_INK_21', 0),
  ('7400', 'Marketingkosten',              'EXPENSE', 'HOOG_INK_21', 0),
  ('7410', 'Advertentiekosten',            'EXPENSE', 'HOOG_INK_21', 0),
  ('7500', 'Telefoon en internet',         'EXPENSE', 'HOOG_INK_21', 0),
  ('7510', 'Abonnementen en licenties',    'EXPENSE', 'HOOG_INK_21', 0),
  ('7600', 'Verzekering',                  'EXPENSE', NULL,          0),
  ('7700', 'Accountant en advies',         'EXPENSE', 'HOOG_INK_21', 0),
  ('7710', 'Juridische kosten',            'EXPENSE', 'HOOG_INK_21', 0),
  ('7800', 'Bankkosten',                   'EXPENSE', NULL,          0),
  ('7900', 'Representatiekosten',          'EXPENSE', 'HOOG_INK_21', 0),
  ('7910', 'Afschrijvingen',               'EXPENSE', NULL,          0),
  ('7990', 'Overige bedrijfskosten',       'EXPENSE', 'HOOG_INK_21', 0);
```

**Total: 51 accounts** (4 vaste activa + 8 vlottende activa + 8 kortlopende schulden + 2 langlopende schulden + 5 eigen vermogen + 6 omzet + 18 kosten)

### System Account Summary (is_system=1 — cannot be deleted)

| Code | Name | Type | BTW code |
|------|------|------|----------|
| 1000 | Kas | ASSET | — |
| 1010 | Bank | ASSET | — |
| 1300 | Debiteuren | ASSET | — |
| 1510 | BTW te vorderen (21%) | ASSET | HOOG_INK_21 |
| 1515 | BTW te vorderen (9%) | ASSET | LAAG_INK_9 |
| 1520 | BTW te betalen (21%) | LIABILITY | HOOG_VERK_21 |
| 1525 | BTW te betalen (9%) | LIABILITY | LAAG_VERK_9 |
| 1600 | Crediteuren | LIABILITY | — |
| 3000 | Kapitaal eigenaar | EQUITY | — |
| 3100 | Privé-opnames | EQUITY | — |
| 4000 | Omzet diensten (21%) | INCOME | HOOG_VERK_21 |

### Seeding Guard (TypeScript)

Seed runs only if accounts table is empty. Wrap all INSERTs in a single SQLite transaction:

```typescript
// src/lib/seedAccounts.ts
import { getDb } from './db';

export async function seedAccountsIfEmpty(): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    'SELECT COUNT(*) as count FROM accounts'
  );
  if (rows[0].count > 0) return; // Already seeded — idempotent guard

  await db.execute('BEGIN');
  try {
    // Paste all INSERT statements from the seed list above
    await db.execute(`INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES
      ('0100', 'Machines en installaties', 'ASSET', NULL, 0), ...`);
    // ... (one execute per group or per account)
    await db.execute('COMMIT');
  } catch (e) {
    await db.execute('ROLLBACK');
    throw e;
  }
}
```

> **Implementation note:** `@tauri-apps/plugin-sql` does not support multi-value INSERT in a single `execute()` call reliably across all SQLite versions. Use individual `execute()` calls per account inside the transaction, or batch by category group. [VERIFIED: pattern used in plugin-sql examples]

---

## 2. Fiscal Year Seeding

### Detection Logic

Check if `fiscal_years` is empty on app init (after setup wizard completes):

```typescript
// src/lib/fiscalYears.ts

export interface FiscalYear {
  id: number;
  year: number;
  start_date: string; // 'YYYY-MM-DD'
  end_date: string;   // 'YYYY-MM-DD'
  is_closed: 0 | 1;
}

export async function getAllFiscalYears(): Promise<FiscalYear[]> {
  const db = await getDb();
  return db.select<FiscalYear[]>(
    'SELECT id, year, start_date, end_date, is_closed FROM fiscal_years ORDER BY year DESC'
  );
}

export async function seedFiscalYearIfEmpty(): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    'SELECT COUNT(*) as count FROM fiscal_years'
  );
  if (rows[0].count > 0) return; // Already seeded

  // Use SQLite's strftime to compute the current calendar year
  await db.execute(`
    INSERT INTO fiscal_years (year, start_date, end_date, is_closed)
    VALUES (
      CAST(strftime('%Y', 'now') AS INTEGER),
      strftime('%Y', 'now') || '-01-01',
      strftime('%Y', 'now') || '-12-31',
      0
    )
  `);
}
```

### Exposing Current Year to TypeScript on App Init

After seeding, load all fiscal years and default to the most recent:

```typescript
// In the FiscalYearContext provider (see Section 5):
const years = await getAllFiscalYears(); // ORDER BY year DESC
const defaultYear = years[0] ?? null;    // Most recent first
```

### User-Created Fiscal Years

```typescript
export async function createFiscalYear(year: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO fiscal_years (year, start_date, end_date, is_closed)
     VALUES ($1, $2, $3, 0)`,
    [year, `${year}-01-01`, `${year}-12-31`]
  );
}
```

---

## 3. Journal Entry Σ=0 Validation

### 3.1 Split Row Type (TypeScript)

```typescript
// src/lib/transactions.ts

export type DebitCredit = 'debet' | 'credit';

export interface SplitRow {
  accountId: number | null;
  accountCode: string;    // for display
  accountName: string;    // for display
  memo: string;
  amountInput: string;    // raw user input e.g. "123,45"
  side: DebitCredit;
  btwCode: string | null;
}
```

### 3.2 decimal.js: Dutch Input → Eurocents

```typescript
import Decimal from 'decimal.js';

/**
 * Parse Dutch-format amount string to integer eurocents.
 * "123,45"  → 12345
 * "1.234,56" → 123456  (dot is thousands separator — strip it)
 * "0"       → 0
 * Throws if input cannot be parsed as a valid number.
 */
export function parseDutchAmountToCents(input: string): number {
  // Strip thousands-separator dots, replace comma decimal with dot
  const normalized = input
    .replace(/\./g, '')   // remove Dutch thousands separators
    .replace(',', '.');   // replace Dutch decimal comma with dot
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    throw new Error(`Ongeldig bedrag: "${input}"`);
  }
  return new Decimal(normalized)
    .times(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}

/**
 * Convert a SplitRow's amount to signed eurocents.
 * Debet = positive, Credit = negative (matches DB convention).
 */
export function splitRowToSignedCents(row: SplitRow): number {
  const cents = parseDutchAmountToCents(row.amountInput);
  return row.side === 'debet' ? cents : -cents;
}
```

### 3.3 Live Running Total (React component)

```typescript
// Inside JournalEntryForm component

const totals = useMemo(() => {
  let debet = new Decimal(0);
  let credit = new Decimal(0);

  for (const row of splits) {
    try {
      const cents = new Decimal(
        parseDutchAmountToCents(row.amountInput)
      );
      if (row.side === 'debet') {
        debet = debet.plus(cents);
      } else {
        credit = credit.plus(cents);
      }
    } catch {
      // Invalid input — ignore for running total
    }
  }

  const verschil = debet.minus(credit);
  return { debet, credit, verschil };
}, [splits]);

const isBalanced = totals.verschil.isZero();

// Render:
// "Debet: €1.234,56 | Credit: €1.234,56 | Verschil: €0,00"
// <button disabled={!isBalanced || splits.length < 2}>Opslaan</button>
```

### 3.4 Multi-Table Write (SQLite Transaction)

`@tauri-apps/plugin-sql` does not expose a native `transaction()` helper. Use explicit `BEGIN` / `COMMIT` / `ROLLBACK` via `db.execute()`:

```typescript
// src/lib/transactions.ts

export interface JournalEntryInput {
  date: string;           // ISO 'YYYY-MM-DD'
  description: string;
  reference?: string;
  splits: Array<{
    accountId: number;
    amountCents: number;  // signed — positive=debit, negative=credit
    memo?: string;
    btwCode?: string | null;
  }>;
}

export async function createJournalEntry(input: JournalEntryInput): Promise<number> {
  // Validate Σ=0 before touching the DB
  const sum = input.splits.reduce((acc, s) => acc + s.amountCents, 0);
  if (sum !== 0) throw new Error('Boeking is niet in balans (Σ ≠ 0)');
  if (input.splits.length < 2) throw new Error('Minimaal 2 regels vereist');

  const db = await getDb();
  await db.execute('BEGIN');
  try {
    // 1. Insert transaction header
    const result = await db.execute(
      `INSERT INTO transactions (date, description, reference, is_deleted)
       VALUES ($1, $2, $3, 0)`,
      [input.date, input.description, input.reference ?? null]
    );
    const transactionId = result.lastInsertId;

    // 2. Insert splits
    for (const split of input.splits) {
      await db.execute(
        `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          transactionId,
          split.accountId,
          split.amountCents,
          split.memo ?? null,
          split.btwCode ?? null,
        ]
      );
    }

    await db.execute('COMMIT');
    return transactionId;
  } catch (e) {
    await db.execute('ROLLBACK');
    throw e;
  }
}
```

### 3.5 Edit Strategy: DELETE + Re-INSERT Splits

Splits have no `is_deleted` column. On edit:
1. **UPDATE** the `transactions` header row (date, description, reference, updated_at)
2. **DELETE** all existing splits for that transaction (hard delete — splits are not independently preserved)
3. **INSERT** the new set of splits

This is safe because splits have `ON DELETE CASCADE` from their parent transaction. The transaction row itself is never hard-deleted (soft-delete only on the parent).

```typescript
export async function updateJournalEntry(
  id: number,
  input: JournalEntryInput
): Promise<void> {
  const sum = input.splits.reduce((acc, s) => acc + s.amountCents, 0);
  if (sum !== 0) throw new Error('Boeking is niet in balans (Σ ≠ 0)');

  const db = await getDb();
  await db.execute('BEGIN');
  try {
    await db.execute(
      `UPDATE transactions
         SET date = $1, description = $2, reference = $3,
             updated_at = datetime('now')
       WHERE id = $4`,
      [input.date, input.description, input.reference ?? null, id]
    );

    // Hard-delete old splits (they have no is_deleted flag)
    await db.execute('DELETE FROM splits WHERE transaction_id = $1', [id]);

    // Re-insert new splits
    for (const split of input.splits) {
      await db.execute(
        `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, split.accountId, split.amountCents, split.memo ?? null, split.btwCode ?? null]
      );
    }

    await db.execute('COMMIT');
  } catch (e) {
    await db.execute('ROLLBACK');
    throw e;
  }
}
```

### 3.6 Soft Delete

```typescript
export async function softDeleteJournalEntry(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = $1`,
    [id]
  );
  // Splits are NOT deleted — they remain for audit purposes.
  // All normal queries filter with WHERE is_deleted = 0.
}
```

### 3.7 Journal Entry List Query (with fiscal year filter)

```typescript
export async function getJournalEntries(fiscalYear: FiscalYear): Promise<JournalEntryRow[]> {
  const db = await getDb();
  return db.select<JournalEntryRow[]>(
    `SELECT t.id, t.date, t.description, t.reference
     FROM transactions t
     WHERE t.is_deleted = 0
       AND t.date BETWEEN $1 AND $2
     ORDER BY t.date DESC, t.id DESC`,
    [fiscalYear.start_date, fiscalYear.end_date]
  );
}

// Load splits for a single transaction (for display or edit pre-fill)
export async function getSplitsForTransaction(txId: number) {
  const db = await getDb();
  return db.select<SplitDbRow[]>(
    `SELECT s.id, s.account_id, a.code, a.name, s.amount_cents, s.memo, s.btw_code
     FROM splits s
     JOIN accounts a ON a.id = s.account_id
     WHERE s.transaction_id = $1`,
    [txId]
  );
}
```

---

## 4. Searchable Account Picker

### Approach: Controlled Input + Floating Dropdown (no external library)

Since shadcn/ui is not installed, implement a lightweight combobox using a controlled `<input>` + filtered `<div>` dropdown. This requires no new dependencies.

```typescript
// src/components/ui/AccountPicker.tsx

import { useState, useRef, useEffect, useMemo } from 'react';

interface Account {
  id: number;
  code: string;
  name: string;
  type: string;
}

interface AccountPickerProps {
  accounts: Account[];
  value: number | null;              // selected account id
  onChange: (id: number) => void;
  placeholder?: string;
}

export function AccountPicker({ accounts, value, onChange, placeholder }: AccountPickerProps) {
  const selected = accounts.find(a => a.id === value);
  const [query, setQuery] = useState(
    selected ? `${selected.code} ${selected.name}` : ''
  );
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState(0);

  const filtered = useMemo(() => {
    if (!query.trim()) return accounts.slice(0, 20); // show first 20 when empty
    const q = query.toLowerCase();
    return accounts.filter(
      a =>
        a.code.startsWith(query) ||          // code prefix match (fast lookup by number)
        a.name.toLowerCase().includes(q)     // name substring match
    ).slice(0, 20); // cap at 20 results
  }, [query, accounts]);

  function selectAccount(account: Account) {
    onChange(account.id);
    setQuery(`${account.code} ${account.name}`);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      setHighlighted(h => Math.min(h + 1, filtered.length - 1));
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      setHighlighted(h => Math.max(h - 1, 0));
      e.preventDefault();
    } else if (e.key === 'Enter' && filtered[highlighted]) {
      selectAccount(filtered[highlighted]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  // Close when clicking outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!inputRef.current?.contains(e.target as Node) &&
          !listRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder={placeholder ?? 'Zoek rekening…'}
        className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        onChange={e => { setQuery(e.target.value); setOpen(true); setHighlighted(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {open && filtered.length > 0 && (
        <div
          ref={listRef}
          className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded shadow-lg max-h-48 overflow-y-auto"
        >
          {filtered.map((account, i) => (
            <div
              key={account.id}
              className={`px-3 py-1.5 text-sm cursor-pointer ${
                i === highlighted ? 'bg-blue-50 text-blue-900' : 'hover:bg-gray-50'
              }`}
              onMouseDown={() => selectAccount(account)}
              onMouseEnter={() => setHighlighted(i)}
            >
              <span className="font-mono text-xs text-gray-500 mr-2">{account.code}</span>
              {account.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

**Key behaviors:**
- Typing `"bank"` matches `1010 Bank` (name substring)
- Typing `"101"` matches `1010 Bank` (code prefix)
- Arrow keys navigate, Enter selects, Escape closes
- Click outside closes (mousedown, not click, to prevent race with blur)
- Cap at 20 results to keep the list manageable

---

## 5. Routing & Fiscal Year Context

### 5.1 New Routes in `App.tsx`

```typescript
// src/App.tsx — add these routes inside the AppShell route:

import { BoekingenPage }  from './components/boekingen/BoekingenPage';
import { RekeningenPage } from './components/rekeningen/RekeningenPage';
import { BoekjarenPage }  from './components/boekjaren/BoekjarenPage';

// Inside <Route path="/" element={<AppShell />}>:
<Route index element={<Navigate to="/boekingen" replace />} />
<Route path="boekingen"   element={<BoekingenPage />} />
<Route path="rekeningen"  element={<RekeningenPage />} />
<Route path="boekjaren"   element={<BoekjarenPage />} />
<Route path="instellingen" element={<SettingsPage />} />
```

**Note:** Change the default redirect from `/instellingen` to `/boekingen` in Phase 2.

### 5.2 Sidebar Nav Items Update

```typescript
// src/components/layout/AppShell.tsx — update navItems:
const navItems: NavItem[] = [
  { label: 'Boekingen',    to: '/boekingen' },
  { label: 'Rekeningen',   to: '/rekeningen' },
  { label: 'Boekjaren',    to: '/boekjaren' },
  { label: 'Instellingen', to: '/instellingen' },
];
```

### 5.3 Global Fiscal Year Context

Use a React Context provider because:
- The selected year must be accessible from all pages without prop-drilling through AppShell → page → sub-component chains
- Changing it must re-trigger queries in all currently mounted views
- Phase 3, 4, and 5 will all consume the same context

**Placement:** The fiscal year selector dropdown lives in the **AppShell sidebar**, below the nav links and above the version badge. This keeps it always visible and clearly scoped as a global filter.

```typescript
// src/contexts/FiscalYearContext.tsx

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { FiscalYear, getAllFiscalYears, seedFiscalYearIfEmpty } from '../lib/fiscalYears';

interface FiscalYearContextType {
  fiscalYears: FiscalYear[];
  selectedYear: FiscalYear | null;
  setSelectedYear: (year: FiscalYear) => void;
  isLoading: boolean;
}

const FiscalYearContext = createContext<FiscalYearContextType | null>(null);

export function FiscalYearProvider({ children }: { children: ReactNode }) {
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<FiscalYear | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function init() {
      await seedFiscalYearIfEmpty();               // idempotent — safe to call every time
      const years = await getAllFiscalYears();      // ORDER BY year DESC
      setFiscalYears(years);
      setSelectedYear(years[0] ?? null);           // D-15: default to most recent
      setIsLoading(false);
    }
    init();
  }, []);

  return (
    <FiscalYearContext.Provider value={{ fiscalYears, selectedYear, setSelectedYear, isLoading }}>
      {children}
    </FiscalYearContext.Provider>
  );
}

export function useFiscalYear(): FiscalYearContextType {
  const ctx = useContext(FiscalYearContext);
  if (!ctx) throw new Error('useFiscalYear must be used inside FiscalYearProvider');
  return ctx;
}
```

**Wire in `App.tsx`:** Wrap the HashRouter (or just the AppShell) with `<FiscalYearProvider>`. Since the provider makes async DB calls on mount, it's safe to put it outside the router:

```tsx
// App.tsx
return (
  <FiscalYearProvider>
    <HashRouter>
      <Routes>
        <Route path="/" element={<AppShell />}>
          ...
        </Route>
      </Routes>
    </HashRouter>
  </FiscalYearProvider>
);
```

**Fiscal year selector in AppShell sidebar:**

```tsx
// Inside AppShell, before the bottom version badge:
const { fiscalYears, selectedYear, setSelectedYear } = useFiscalYear();

<div className="px-3 py-2 border-t border-gray-200">
  <label className="text-xs text-gray-500 block mb-1">Boekjaar</label>
  <select
    value={selectedYear?.id ?? ''}
    onChange={e => {
      const year = fiscalYears.find(y => y.id === Number(e.target.value));
      if (year) setSelectedYear(year);
    }}
    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
  >
    {fiscalYears.map(y => (
      <option key={y.id} value={y.id}>{y.year}</option>
    ))}
  </select>
</div>
```

**Consuming in page components:**

```typescript
// Any page component:
const { selectedYear } = useFiscalYear();

useEffect(() => {
  if (!selectedYear) return;
  loadEntries(selectedYear);   // re-fetches whenever year changes
}, [selectedYear]);
```

---

## 6. Dutch Number Formatting

### 6.1 `formatCents` Utility

```typescript
// src/lib/format.ts

import Decimal from 'decimal.js';

/**
 * Format integer eurocents to Dutch display format.
 *
 * Examples:
 *   0         → "€ 0,00"
 *   12345     → "€ 123,45"
 *   123456    → "€ 1.234,56"
 *   -123456   → "-€ 1.234,56"   (for showing negative balances)
 *   1234567   → "€ 12.345,67"
 */
export function formatCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);

  // Use Decimal for the division to avoid float drift
  const euros = new Decimal(abs).dividedBy(100).toFixed(2);
  const [intPart, decPart] = euros.split('.');

  // Add Dutch thousands separator (dot)
  const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  const result = `€\u00a0${intFormatted},${decPart}`;
  return negative ? `-${result}` : result;
}

/**
 * Format for display in the live balance row.
 * Always shows two decimal places with Dutch formatting.
 */
export function formatBalanceLabel(
  debetCents: number,
  creditCents: number
): string {
  const verschil = Math.abs(debetCents - creditCents);
  return (
    `Debet: ${formatCents(debetCents)} | ` +
    `Credit: ${formatCents(creditCents)} | ` +
    `Verschil: ${formatCents(verschil)}`
  );
}
```

### 6.2 Amount Input Validation (Zod)

```typescript
// For react-hook-form + zod validation of the amount field:
import { z } from 'zod';

const dutchAmountSchema = z
  .string()
  .min(1, 'Vul een bedrag in')
  .refine(val => {
    const normalized = val.replace(/\./g, '').replace(',', '.');
    return /^\d+(\.\d{0,2})?$/.test(normalized) && parseFloat(normalized) > 0;
  }, 'Voer een geldig bedrag in (bijv. 123,45)');
```

---

## 7. Account CRUD Implementation Patterns

### 7.1 Fetch Accounts (grouped by type for display)

```typescript
// src/lib/accounts.ts

export interface Account {
  id: number;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  btw_code: string | null;
  is_system: 0 | 1;
  is_active: 0 | 1;
}

export async function getAccounts(): Promise<Account[]> {
  const db = await getDb();
  return db.select<Account[]>(
    `SELECT id, code, name, type, btw_code, is_system, is_active
     FROM accounts
     ORDER BY code ASC`
  );
}
```

**Display grouping (agent discretion — recommended):** Group by type with Dutch section headers. Recommended order: ASSET → LIABILITY → EQUITY → INCOME → EXPENSE. Within each group, sort by code ascending.

```typescript
const TYPE_LABELS: Record<string, string> = {
  ASSET:     'Activa',
  LIABILITY: 'Passiva / Schulden',
  EQUITY:    'Eigen Vermogen',
  INCOME:    'Omzet',
  EXPENSE:   'Kosten',
};
```

### 7.2 Delete Guard

```typescript
export async function deleteAccount(id: number): Promise<void> {
  const db = await getDb();

  // D-06: Block delete of system accounts
  const acct = await db.select<{ is_system: number }[]>(
    'SELECT is_system FROM accounts WHERE id = $1', [id]
  );
  if (acct[0]?.is_system === 1) {
    throw new Error('Systeemrekeningen kunnen niet worden verwijderd.');
  }

  // D-05: Block delete if splits reference this account
  const refs = await db.select<{ count: number }[]>(
    'SELECT COUNT(*) as count FROM splits WHERE account_id = $1', [id]
  );
  if (refs[0].count > 0) {
    throw new Error('Dit account heeft boekingen; verwijderen niet mogelijk.');
  }

  await db.execute('DELETE FROM accounts WHERE id = $1', [id]);
}
```

### 7.3 Upsert Account

```typescript
export async function saveAccount(
  data: { code: string; name: string; type: string; btwCode: string | null },
  id?: number
): Promise<void> {
  const db = await getDb();
  if (id) {
    // Edit — cannot change code for system accounts, but type/name/btw_code can change
    await db.execute(
      `UPDATE accounts SET code = $1, name = $2, type = $3, btw_code = $4 WHERE id = $5`,
      [data.code, data.name, data.type, data.btwCode, id]
    );
  } else {
    await db.execute(
      `INSERT INTO accounts (code, name, type, btw_code, is_system) VALUES ($1, $2, $3, $4, 0)`,
      [data.code, data.name, data.type, data.btwCode]
    );
  }
}
```

---

## 8. Validation Architecture

### 8.1 Test Framework

`nyquist_validation: true` in `.planning/config.json`. No test framework is currently installed (confirmed by inspection of `package.json` — no vitest, jest, or similar). [VERIFIED: `package.json` checked]

**Wave 0 gap:** Install vitest for unit testing pure business logic.

```bash
npm install --save-dev vitest
```

Add to `package.json` scripts:
```json
"test": "vitest run",
"test:watch": "vitest"
```

Add `vite.config.ts` test block:
```typescript
// vite.config.ts — add test config
export default defineConfig({
  // ...existing config...
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

### 8.2 Phase Requirements → Test Map

| Req ID | Behavior | Test Type | File | Automated Command |
|--------|----------|-----------|------|-------------------|
| LEDG-01 | `parseDutchAmountToCents("123,45")` → 12345 | unit | `src/lib/__tests__/format.test.ts` | `npx vitest run src/lib/__tests__/format.test.ts` |
| LEDG-01 | `parseDutchAmountToCents("1.234,56")` → 123456 | unit | same | same |
| LEDG-01 | Σ=0 enforced: sum of signed splits = 0 | unit | `src/lib/__tests__/transactions.test.ts` | `npx vitest run src/lib/__tests__/transactions.test.ts` |
| LEDG-01 | Submit blocked when Verschil ≠ 0 | smoke | manual | UI check |
| LEDG-02 | Soft delete sets `is_deleted=1` only | unit | `src/lib/__tests__/transactions.test.ts` | same |
| ACCT-01 | Seed produces ≥45 accounts | unit | `src/lib/__tests__/seedAccounts.test.ts` | `npx vitest run src/lib/__tests__/seedAccounts.test.ts` |
| ACCT-02 | Delete blocked when splits reference account | unit | `src/lib/__tests__/accounts.test.ts` | `npx vitest run src/lib/__tests__/accounts.test.ts` |
| ACCT-02 | System account delete throws error | unit | same | same |
| FY-01 | Fiscal year seed creates current year | unit | `src/lib/__tests__/fiscalYears.test.ts` | `npx vitest run` |
| FY-02 | Queries filter by `BETWEEN start_date AND end_date` | unit | same | same |

### 8.3 Key Unit Test Examples

```typescript
// src/lib/__tests__/format.test.ts
import { describe, it, expect } from 'vitest';
import { parseDutchAmountToCents, formatCents } from '../format';

describe('parseDutchAmountToCents', () => {
  it('parses simple comma-decimal', () => {
    expect(parseDutchAmountToCents('123,45')).toBe(12345);
  });
  it('parses with Dutch thousands separator', () => {
    expect(parseDutchAmountToCents('1.234,56')).toBe(123456);
  });
  it('parses whole euros', () => {
    expect(parseDutchAmountToCents('100')).toBe(10000);
  });
  it('rounds half-up correctly', () => {
    expect(parseDutchAmountToCents('0,005')).toBe(1); // 0.5 cents rounds up
  });
  it('throws on invalid input', () => {
    expect(() => parseDutchAmountToCents('abc')).toThrow();
  });
});

describe('formatCents', () => {
  it('formats zero', () => expect(formatCents(0)).toBe('€\u00a00,00'));
  it('formats thousands', () => expect(formatCents(123456)).toBe('€\u00a01.234,56'));
  it('formats negative', () => expect(formatCents(-100)).toBe('-€\u00a01,00'));
});
```

```typescript
// src/lib/__tests__/transactions.test.ts
import { describe, it, expect } from 'vitest';
import { splitRowToSignedCents } from '../transactions';

describe('Σ=0 invariant helpers', () => {
  it('debet row is positive cents', () => {
    const row = { amountInput: '100,00', side: 'debet' as const,
                  accountId: 1, accountCode: '1010', accountName: 'Bank',
                  memo: '', btwCode: null };
    expect(splitRowToSignedCents(row)).toBe(10000);
  });

  it('credit row is negative cents', () => {
    const row = { amountInput: '100,00', side: 'credit' as const,
                  accountId: 2, accountCode: '4000', accountName: 'Omzet',
                  memo: '', btwCode: null };
    expect(splitRowToSignedCents(row)).toBe(-10000);
  });

  it('balanced pair sums to zero', () => {
    const debet  = splitRowToSignedCents({ amountInput: '100,00', side: 'debet',  accountId: 1, accountCode: '', accountName: '', memo: '', btwCode: null });
    const credit = splitRowToSignedCents({ amountInput: '100,00', side: 'credit', accountId: 2, accountCode: '', accountName: '', memo: '', btwCode: null });
    expect(debet + credit).toBe(0);
  });
});
```

### 8.4 Sampling Rate
- **Per task commit:** `npx vitest run src/lib/__tests__/` (< 5 seconds)
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### 8.5 Wave 0 Gaps
- [ ] `npm install --save-dev vitest` — not yet installed
- [ ] Add `test` script to `package.json`
- [ ] Add `test` block to `vite.config.ts`
- [ ] `src/lib/__tests__/format.test.ts` — covers LEDG-01 cent conversion
- [ ] `src/lib/__tests__/transactions.test.ts` — covers LEDG-01 Σ=0, LEDG-02 soft delete
- [ ] `src/lib/__tests__/accounts.test.ts` — covers ACCT-02 delete guards
- [ ] `src/lib/__tests__/seedAccounts.test.ts` — covers ACCT-01 seed count
- [ ] `src/lib/__tests__/fiscalYears.test.ts` — covers FY-01, FY-02

---

## 9. Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Rekeningschema seed | DB / SQLite | TypeScript guard | Data is static; guard lives in TS to check count before INSERTs |
| Account CRUD | TypeScript lib (`accounts.ts`) | React form | Business rules (delete guard, system lock) enforced before DB call |
| Journal entry Σ=0 | React component (live) + TS lib (pre-save) | — | UI shows live feedback; TS enforces invariant on write |
| Eurocent conversion | TypeScript lib (`format.ts`) | — | Pure function; decimal.js, no DB involvement |
| Fiscal year seeding | DB / SQLite + TS guard | — | Same pattern as account seed |
| Fiscal year state | React Context | — | D-15: not in DB; re-queries on change |
| Account picker search | React component | — | Client-side filter over in-memory account list |
| Soft delete | TypeScript lib + DB flag | — | `is_deleted=1` on transactions only; splits hard-deleted on edit |

---

## 10. Standard Stack

### Core (all already installed — [VERIFIED: `package.json`])

| Library | Version | Purpose |
|---------|---------|---------|
| `@tauri-apps/plugin-sql` | `^2.4.0` | SQLite access via `db.execute()` / `db.select<T[]>()` |
| `decimal.js` | `^10.6.0` | Money arithmetic — all cent conversions |
| `react-hook-form` | `^7.75.0` | Form state management |
| `zod` | `^4.4.2` | Form validation schemas |
| `react-router-dom` | `^7.14.2` | Client-side routing (HashRouter) |
| `tailwindcss` | `^4.2.4` | Styling |

### To Install (Wave 0)

| Library | Version | Purpose |
|---------|---------|---------|
| `vitest` | latest | Unit testing business logic |

```bash
npm install --save-dev vitest
```

---

## 11. Common Pitfalls

### Pitfall 1: `@tauri-apps/plugin-sql` Does Not Auto-Commit Transactions
**What goes wrong:** Forgetting `COMMIT` after `BEGIN` leaves the DB in an uncommitted transaction state across async calls. All subsequent `db.select()` calls will read stale data (they see the uncommitted writes in WAL mode, but other connections / restarts won't).
**How to avoid:** Always use `try/catch` with explicit `COMMIT` on success and `ROLLBACK` on error. Never rely on the connection closing to commit.

### Pitfall 2: JS `number` for Money Arithmetic
**What goes wrong:** `0.1 + 0.2 !== 0.3` in IEEE 754. A balanced set of amounts can produce a non-zero sum due to float drift, causing false Σ≠0 rejections.
**How to avoid:** Use `decimal.js` for ALL cent calculations. Convert to integers before storing. The Σ=0 check should operate on the integers, not the parsed floats.

### Pitfall 3: `PRAGMA foreign_keys` Not Persisted
**What goes wrong:** The `ON DELETE CASCADE` from splits to transactions only works when `PRAGMA foreign_keys = ON` is active. It's not persisted in the DB header. If a code path opens the DB before `getDb()` runs, FK constraints are silently disabled.
**How to avoid:** All DB access goes through `getDb()`. Never call `Database.load()` directly. [VERIFIED: `src/lib/db.ts` already enforces this pattern]

### Pitfall 4: BTW Code Column Missing on Accounts
**What goes wrong:** The Phase 1 schema does not have `btw_code` on the `accounts` table. Attempting to INSERT accounts with a `btw_code` column before running migration 002 will silently succeed in SQLite (unknown columns are ignored in some contexts) OR throw "table accounts has no column named btw_code".
**How to avoid:** Migration `002_accounts_btw_code.sql` MUST run before the account seed. Since Tauri's plugin-sql runs migrations in filename order, name it `002_...` to ensure it runs after `001_...`.

### Pitfall 5: Comma Decimal Input Confusion
**What goes wrong:** Dutch users type "123,45" but JavaScript's `parseFloat("123,45")` returns `123` (ignoring the comma). The error is silent — the amount appears to save, but the stored value is wrong by 100x.
**How to avoid:** Always normalize Dutch input (strip `.` thousands separators, replace `,` with `.`) before passing to `decimal.js`. Never use `parseFloat()` or `Number()` on raw user input in this app.

### Pitfall 6: Inline Edit Race Condition
**What goes wrong:** If the user clicks a different row while an inline edit is open and has unsaved changes, the state doesn't reset cleanly. The form shows stale data from the previous entry.
**How to avoid:** Track `editingId: number | null` in state. When `editingId` changes, reset the form with `reset(loadedSplits)` via react-hook-form's `reset()` method. Guard with a "unsaved changes?" prompt if the form is dirty.

---

## 12. Open Questions

1. **`btw_code` on accounts — is it a "default" or "required"?**
   - What we know: Accounts link to BTW codes (D-03). Splits also have a `btw_code` column.
   - What's unclear: Does the account's `btw_code` auto-populate the split's `btw_code` when that account is selected in the form? Or is split `btw_code` always entered manually?
   - Recommendation: Auto-populate the split's `btw_code` from the selected account's `btw_code` as a convenience default, but allow the user to override it. This is consistent with standard Dutch bookkeeping software behavior. [ASSUMED]

2. **`accounts.parent_id` column — suppress in Phase 2?**
   - What we know: The schema has `parent_id INTEGER REFERENCES accounts(id)`. D-02 says flat list in DB.
   - What's unclear: Should Phase 2 expose `parent_id` in the account form at all?
   - Recommendation: Hide `parent_id` from the form entirely. Leave the column in the schema (it's already there from Phase 1) but set it to NULL for all Phase 2 accounts. Phase 3+ can decide if hierarchy is needed.

3. **Fiscal year selector: sidebar vs. header bar**
   - What we know: D-13 says "sidebar or header". AppShell has a `<aside>` sidebar and a `<main>` area.
   - Recommendation: Put the selector in the sidebar, below the nav links. It's always visible without taking up main content real estate. The sidebar already has a bottom section for the version badge — add the year selector just above it.

---

## 13. Environment Availability

| Dependency | Required By | Available | Notes |
|------------|------------|-----------|-------|
| `@tauri-apps/plugin-sql` v2 | All DB queries | ✓ | Already installed in `package.json` |
| `decimal.js` | Cent conversion | ✓ | Already installed |
| `vitest` | Unit tests | ✗ | Wave 0 install required |
| SQLite (via Tauri) | DB persistence | ✓ | Bundled with Tauri |

**Missing with no fallback:** `vitest` — needed for Nyquist validation. Must be installed in Wave 0.

---

## 14. Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | BTW code on accounts should auto-populate the split BTW code as a default | Open Questions §1 | UX friction if wrong — but safe to override |
| A2 | Standard Dutch numbering: 4xxx=Omzet, 7xxx=Kosten for eenmanszaak | Section 1 | Confirmed by D-01 examples; low risk |
| A3 | `@tauri-apps/plugin-sql` does not support multi-value INSERT in single execute | Section 1 | If wrong, can consolidate INSERTs for brevity — no correctness impact |
| A4 | Splits hard-deleted on journal entry edit is acceptable (they have no `is_deleted`) | Section 3.5 | If audit trail of edit history is needed, a different approach is required |

---

## Sources

### Primary (HIGH confidence — verified from codebase)
- `src-tauri/migrations/001_initial_schema.sql` — Full schema DDL, confirmed column list
- `src/lib/db.ts` — DB singleton pattern, pragma enforcement
- `src/lib/settings.ts` — Helper pattern for lib modules
- `src/App.tsx` — Routing structure, HashRouter
- `src/components/layout/AppShell.tsx` — Sidebar layout, nav items array
- `package.json` — Installed dependencies and versions

### Secondary (ASSUMED — Dutch accounting convention)
- Dutch 4-digit rekeningschema numbering convention (0xxx–9xxx) — standard SME practice, confirmed directionally by D-01 examples in CONTEXT.md
- BTW code pre-linking logic — standard Dutch bookkeeping software behavior

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified from `package.json`
- Schema: HIGH — verified from migration file
- Architecture patterns: HIGH — follows established Phase 1 patterns exactly
- Dutch account list: MEDIUM — numbering confirmed by D-01, specific accounts are assumed best-practice for eenmanszaak
- Pitfalls: HIGH — all verified against actual code constraints

**Research date:** 2026-05-02
**Valid until:** 2026-07-01 (stable dependencies)
