# Phase 2 — Wave 1: Migration + Seed + Data Layer

## Goal

Add the `btw_code`/`fiscal_year_id` schema migrations, seed 51 Dutch rekeningschema accounts, and implement the complete TypeScript data-access layer (`format.ts`, `accounts.ts`, `fiscalYears.ts`, `transactions.ts`).

## Dependencies

- None (Wave 1 — builds on Phase 1 foundation only)

## Context

**Decisions in effect:**
- D-01: Flat list, standard 4-digit Dutch numbering (0xxx–9xxx)
- D-02: 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9 (all `is_system=1`)
- D-03/D-04: Enforced in `softDeleteAccount()` — not in SQL constraints
- D-06: Dutch comma decimals ↔ cents via `decimal.js`
- D-14: Reference = auto-incremented integer per fiscal year, generated in `createJournalEntry`
- D-15: Debit = positive cents, Credit = negative cents; transaction Σ MUST = 0

**Critical constraints:**
- Money: INTEGER eurocents in DB only — never REAL/FLOAT
- `getDb()` singleton is already in `src/lib/db.ts` — all DB access goes through it
- `db.execute()` / `db.select<T[]>()` — raw SQL only, no ORM
- Foreign keys are ON — `splits.account_id` and `splits.transaction_id` are enforced
- Migrations run automatically at app launch via `tauri-plugin-sql` migration system registered in `src-tauri/src/db.rs`
- The Phase 1 `accounts` table has no `btw_code` column — migration 002 adds it
- The Phase 1 `transactions` table has no `fiscal_year_id` column — migration 002 also adds it
- Seed data goes in migration 003 (separate from schema DDL) using `INSERT OR IGNORE` so re-runs are safe
- `decimal.js` is already in `package.json` (confirmed in Phase 1)

**Files to read before starting:**
- `src/lib/db.ts` — understand `getDb()` singleton pattern
- `src/lib/settings.ts` — canonical pattern for DB helper modules (typed rows, async functions, named exports)
- `src-tauri/src/db.rs` — existing migration vector to extend
- `src-tauri/migrations/001_initial_schema.sql` — current schema (no `btw_code` on accounts, no `fiscal_year_id` on transactions)

---

## Tasks

### Task 1: SQL migrations 002 + 003 and update `db.rs`

**Create `src-tauri/migrations/002_ledger_core.sql`:**

```sql
-- Migration 002: Ledger Core schema additions
-- Adds btw_code to accounts and fiscal_year_id to transactions.
-- ALTER TABLE in SQLite cannot add a column with a non-constant DEFAULT,
-- so fiscal_year_id is nullable (FK enforcement still applies to non-NULL values).

ALTER TABLE accounts ADD COLUMN btw_code TEXT
    CHECK (btw_code IN ('HOOG_INK_21','LAAG_INK_9','HOOG_VERK_21','LAAG_VERK_9') OR btw_code IS NULL);

ALTER TABLE transactions ADD COLUMN fiscal_year_id INTEGER REFERENCES fiscal_years(id);

CREATE INDEX IF NOT EXISTS idx_transactions_fiscal_year ON transactions(fiscal_year_id);
```

**Create `src-tauri/migrations/003_seed_rekeningschema.sql`:**

```sql
-- Migration 003: Seed the Dutch rekeningschema (51 accounts).
-- INSERT OR IGNORE is idempotent — safe to run on an existing DB.
-- 11 accounts are is_system=1 (cannot be deleted, only renamed).
-- 4 BTW accounts have btw_code pre-linked per D-02.

INSERT OR IGNORE INTO accounts (code, name, type, is_system, btw_code) VALUES
  -- ── Immateriële en materiële vaste activa (0xxx) ──────────────────────────
  ('0100', 'Immateriële vaste activa',       'ASSET',     0, NULL),
  ('0200', 'Materiële vaste activa',          'ASSET',     0, NULL),
  ('0210', 'Inventaris',                      'ASSET',     0, NULL),
  ('0220', 'Computers en apparatuur',         'ASSET',     0, NULL),
  ('0230', 'Auto van de zaak',                'ASSET',     0, NULL),
  -- ── Vlottende activa (1xxx) ────────────────────────────────────────────────
  ('1000', 'Kas',                             'ASSET',     1, NULL),
  ('1010', 'Bank betaalrekening',             'ASSET',     1, NULL),
  ('1100', 'Debiteuren',                      'ASSET',     1, NULL),
  ('1200', 'Overige vorderingen',             'ASSET',     0, NULL),
  ('1510', 'BTW vordering hoog 21%',          'ASSET',     1, 'HOOG_INK_21'),
  ('1515', 'BTW vordering laag 9%',           'ASSET',     1, 'LAAG_INK_9'),
  ('1600', 'Vooruitbetaalde kosten',          'ASSET',     0, NULL),
  ('1800', 'Voorraad',                        'ASSET',     0, NULL),
  -- ── Langlopende verplichtingen (2xxx) ────────────────────────────────────
  ('2000', 'Langlopende leningen',            'LIABILITY', 0, NULL),
  ('2100', 'Hypotheek',                       'LIABILITY', 0, NULL),
  -- ── Kortlopende verplichtingen (3xxx and BTW 1520/1525) ──────────────────
  ('1520', 'BTW schuld hoog 21%',             'LIABILITY', 1, 'HOOG_VERK_21'),
  ('1525', 'BTW schuld laag 9%',              'LIABILITY', 1, 'LAAG_VERK_9'),
  ('3000', 'Crediteuren',                     'LIABILITY', 1, NULL),
  ('3100', 'Nog te betalen kosten',           'LIABILITY', 0, NULL),
  ('3200', 'Te betalen belastingen',          'LIABILITY', 1, NULL),
  ('3300', 'Vooruitontvangen bedragen',       'LIABILITY', 0, NULL),
  -- ── Eigen vermogen (4xxx) ─────────────────────────────────────────────────
  ('4000', 'Eigen vermogen',                  'EQUITY',    1, NULL),
  ('4100', 'Privé-onttrekkingen',             'EQUITY',    0, NULL),
  ('4200', 'Privé-stortingen',                'EQUITY',    0, NULL),
  ('4900', 'Tussenrekening privé',            'EQUITY',    1, NULL),
  -- ── Omzet (5xxx) ──────────────────────────────────────────────────────────
  ('5000', 'Omzet dienstverlening 21%',       'INCOME',    0, NULL),
  ('5010', 'Omzet dienstverlening 9%',        'INCOME',    0, NULL),
  ('5020', 'Omzet dienstverlening 0%',        'INCOME',    0, NULL),
  ('5100', 'Omzet goederenverkoop 21%',       'INCOME',    0, NULL),
  ('5110', 'Omzet goederenverkoop 9%',        'INCOME',    0, NULL),
  ('5800', 'Interestbaten',                   'INCOME',    0, NULL),
  ('5900', 'Overige baten',                   'INCOME',    0, NULL),
  -- ── Inkoopkosten (6xxx) ───────────────────────────────────────────────────
  ('6000', 'Inkoopkosten / kostprijs',        'EXPENSE',   0, NULL),
  ('6100', 'Directe materiaalkosten',         'EXPENSE',   0, NULL),
  -- ── Bedrijfskosten (7xxx–8xxx) ────────────────────────────────────────────
  ('7000', 'Lonen en salarissen',             'EXPENSE',   0, NULL),
  ('7100', 'Huurkosten',                      'EXPENSE',   0, NULL),
  ('7200', 'Energiekosten',                   'EXPENSE',   0, NULL),
  ('7300', 'Kantoorbenodigdheden',            'EXPENSE',   0, NULL),
  ('7310', 'Porto en verzending',             'EXPENSE',   0, NULL),
  ('7400', 'Reclame en marketing',            'EXPENSE',   0, NULL),
  ('7410', 'Websitekosten',                   'EXPENSE',   0, NULL),
  ('7500', 'Reiskosten openbaar vervoer',     'EXPENSE',   0, NULL),
  ('7510', 'Reiskosten auto (€0,23/km)',      'EXPENSE',   0, NULL),
  ('7600', 'Representatiekosten',             'EXPENSE',   0, NULL),
  ('7700', 'Afschrijvingen',                  'EXPENSE',   0, NULL),
  ('7800', 'Bankkosten',                      'EXPENSE',   0, NULL),
  ('7900', 'Verzekeringen',                   'EXPENSE',   0, NULL),
  ('8000', 'Abonnementen en software',        'EXPENSE',   0, NULL),
  ('8100', 'Telefoon en internet',            'EXPENSE',   0, NULL),
  ('8200', 'Boekhoudkosten',                  'EXPENSE',   0, NULL),
  ('8900', 'Rentelasten',                     'EXPENSE',   0, NULL);
```

Verify the row count:
```sql
-- Must return 51 after migration runs on a fresh DB
SELECT COUNT(*) FROM accounts;
```

**Update `src-tauri/src/db.rs`** — add migrations 2 and 3 to the `vec![]`:

```rust
pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_schema_v1",
            sql: include_str!("../migrations/001_initial_schema.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "ledger_core_columns",
            sql: include_str!("../migrations/002_ledger_core.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "seed_rekeningschema",
            sql: include_str!("../migrations/003_seed_rekeningschema.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
```

Run `cargo check` from `src-tauri/` to confirm the Rust compiles:
```bash
cd src-tauri && cargo check 2>&1
```

---

### Task 2: `src/lib/format.ts` — Dutch money formatting utilities

Create `src/lib/format.ts`:

```typescript
// src/lib/format.ts
// Money formatting and parsing utilities for Dutch locale.
// D-06: Amount inputs use Dutch comma notation ("123,45").
//       All amounts stored as INTEGER eurocents in DB.
// Uses decimal.js to avoid float rounding errors.

import Decimal from 'decimal.js';

/**
 * Parse a Dutch-locale amount string ("1.234,56" or "1234,56" or "1234.56")
 * into an integer number of eurocents.
 *
 * Rules:
 *  - Replace thousands-separator dots before the decimal comma: "1.234,56" → "1234.56"
 *  - Replace decimal comma with dot: "1234,56" → "1234.56"
 *  - Multiply by 100, round to nearest integer.
 *  - Throws if the result is NaN or negative.
 */
export function parseDutchAmountToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Bedrag is verplicht');

  // Remove thousands-separator dots (must come before replacing decimal comma)
  // A dot is a thousands separator if followed by exactly 3 digits and either
  // end-of-string or a comma.  Simple heuristic: remove dots that are not the
  // only non-digit character.
  const withoutThousands = trimmed.replace(/\.(?=\d{3}(?:[,]|$))/g, '');

  // Replace decimal comma with dot
  const normalized = withoutThousands.replace(',', '.');

  let d: Decimal;
  try {
    d = new Decimal(normalized);
  } catch {
    throw new Error(`Ongeldig bedrag: "${input}"`);
  }

  if (d.isNegative()) throw new Error('Bedrag moet positief zijn');
  if (d.isNaN()) throw new Error(`Ongeldig bedrag: "${input}"`);

  return d.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Format an integer number of eurocents as a Dutch locale currency string.
 * Examples:
 *   formatCents(123456)  → "€ 1.234,56"
 *   formatCents(-50)     → "€ -0,50"
 *   formatCents(0)       → "€ 0,00"
 */
export function formatCents(cents: number): string {
  const euros = cents / 100;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euros);
}
```

---

### Task 3: Data access layer — `accounts.ts`, `fiscalYears.ts`, `transactions.ts`

**Create `src/lib/accounts.ts`:**

```typescript
// src/lib/accounts.ts
// CRUD helpers for the accounts (rekeningschema) table.
// D-03: System accounts (is_system=1) → block delete, allow rename only.
// D-04: Non-system accounts with splits → block delete with Dutch error.
// D-08: Soft delete sets is_active=0 (not a physical DELETE).

import { getDb } from './db';

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type BtwCode = 'HOOG_INK_21' | 'LAAG_INK_9' | 'HOOG_VERK_21' | 'LAAG_VERK_9';

export interface Account {
  id: number;
  code: string;
  name: string;
  type: AccountType;
  parent_id: number | null;
  is_system: 0 | 1;
  is_active: 0 | 1;
  description: string | null;
  btw_code: BtwCode | null;
}

/** Return all accounts ordered by code, including inactive ones. */
export async function getAccounts(): Promise<Account[]> {
  const db = await getDb();
  return db.select<Account[]>(
    'SELECT id, code, name, type, parent_id, is_system, is_active, description, btw_code FROM accounts ORDER BY code'
  );
}

/** Return only active accounts (for pickers / dropdowns). */
export async function getActiveAccounts(): Promise<Account[]> {
  const db = await getDb();
  return db.select<Account[]>(
    'SELECT id, code, name, type, parent_id, is_system, is_active, description, btw_code FROM accounts WHERE is_active = 1 ORDER BY code'
  );
}

export interface CreateAccountInput {
  code: string;
  name: string;
  type: AccountType;
  btw_code?: BtwCode | null;
  description?: string;
}

/** Insert a new non-system account. Throws if code already exists (UNIQUE constraint). */
export async function createAccount(input: CreateAccountInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO accounts (code, name, type, is_system, is_active, btw_code, description)
     VALUES ($1, $2, $3, 0, 1, $4, $5)`,
    [input.code, input.name, input.type, input.btw_code ?? null, input.description ?? null]
  );
}

export interface UpdateAccountInput {
  name?: string;
  description?: string;
  /** Only allowed when is_system=0 */
  code?: string;
  /** Only allowed when is_system=0 */
  type?: AccountType;
  /** Only allowed when is_system=0 */
  btw_code?: BtwCode | null;
}

/**
 * Update an account.
 * System accounts (is_system=1): only name may change (D-03).
 * Code and btw_code changes on system accounts are silently ignored.
 */
export async function updateAccount(id: number, input: UpdateAccountInput): Promise<void> {
  const db = await getDb();

  // Fetch current record to enforce system-account restrictions
  const rows = await db.select<Pick<Account, 'is_system'>[]>(
    'SELECT is_system FROM accounts WHERE id = $1',
    [id]
  );
  if (rows.length === 0) throw new Error('Rekening niet gevonden');
  const isSystem = rows[0].is_system === 1;

  if (isSystem) {
    // D-03: system accounts — rename and description only (type, code, btw_code locked)
    const sysSets: string[] = [];
    const sysParams: unknown[] = [];
    let sysIdx = 1;
    if (input.name !== undefined)        { sysSets.push(`name = $${sysIdx++}`);        sysParams.push(input.name); }
    if (input.description !== undefined) { sysSets.push(`description = $${sysIdx++}`); sysParams.push(input.description); }
    if (sysSets.length === 0) return;
    sysParams.push(id);
    await db.execute(`UPDATE accounts SET ${sysSets.join(', ')} WHERE id = $${sysIdx}`, sysParams);
    return;
  }

  // Non-system: allow all fields
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  if (input.name !== undefined)        { sets.push(`name = $${idx++}`);        params.push(input.name); }
  if (input.code !== undefined)        { sets.push(`code = $${idx++}`);        params.push(input.code); }
  if (input.type !== undefined)        { sets.push(`type = $${idx++}`);        params.push(input.type); }
  if (input.btw_code !== undefined)    { sets.push(`btw_code = $${idx++}`);    params.push(input.btw_code ?? null); }
  if (input.description !== undefined) { sets.push(`description = $${idx++}`); params.push(input.description); }

  if (sets.length === 0) return;

  params.push(id);
  await db.execute(`UPDATE accounts SET ${sets.join(', ')} WHERE id = $${idx}`, params);
}

/**
 * Soft-delete an account by setting is_active=0.
 * Throws Dutch error messages for blocked cases (D-03, D-04).
 */
export async function softDeleteAccount(id: number): Promise<void> {
  const db = await getDb();

  const rows = await db.select<Pick<Account, 'is_system'>[]>(
    'SELECT is_system FROM accounts WHERE id = $1',
    [id]
  );
  if (rows.length === 0) throw new Error('Rekening niet gevonden');

  if (rows[0].is_system === 1) {
    // D-03
    throw new Error('Systeem accounts kunnen niet verwijderd worden.');
  }

  const splitRows = await db.select<{ cnt: number }[]>(
    'SELECT COUNT(*) as cnt FROM splits WHERE account_id = $1',
    [id]
  );
  if ((splitRows[0]?.cnt ?? 0) > 0) {
    // D-04
    throw new Error('Dit account heeft boekingen; verwijderen niet mogelijk.');
  }

  await db.execute('UPDATE accounts SET is_active = 0 WHERE id = $1', [id]);
}
```

---

**Create `src/lib/fiscalYears.ts`:**

```typescript
// src/lib/fiscalYears.ts
// Helpers for the fiscal_years table.
// D-09: Seeds current calendar year if none exists (called from main.tsx on startup).
// D-10: Active fiscal year is React state — this file only handles DB reads/writes.

import { getDb } from './db';

export interface FiscalYear {
  id: number;
  year: number;
  start_date: string;   // ISO-8601 YYYY-MM-DD
  end_date: string;     // ISO-8601 YYYY-MM-DD
  is_closed: 0 | 1;
}

/** Return all fiscal years ordered by year ascending. */
export async function getFiscalYears(): Promise<FiscalYear[]> {
  const db = await getDb();
  return db.select<FiscalYear[]>(
    'SELECT id, year, start_date, end_date, is_closed FROM fiscal_years ORDER BY year ASC'
  );
}

/** Create a fiscal year for the given calendar year. Returns the created record. */
export async function createFiscalYear(year: number): Promise<FiscalYear> {
  const db = await getDb();
  const startDate = `${year}-01-01`;
  const endDate   = `${year}-12-31`;
  await db.execute(
    'INSERT INTO fiscal_years (year, start_date, end_date, is_closed) VALUES ($1, $2, $3, 0)',
    [year, startDate, endDate]
  );
  const rows = await db.select<FiscalYear[]>(
    'SELECT id, year, start_date, end_date, is_closed FROM fiscal_years WHERE year = $1',
    [year]
  );
  return rows[0];
}

/**
 * Ensure the current calendar year exists in fiscal_years.
 * Called once on app startup (from main.tsx) after setup is confirmed complete.
 * D-09: Seeds the current year if no fiscal years exist.
 */
export async function ensureCurrentFiscalYear(): Promise<void> {
  const db = await getDb();
  const currentYear = new Date().getFullYear();
  const existing = await db.select<{ cnt: number }[]>(
    'SELECT COUNT(*) as cnt FROM fiscal_years WHERE year = $1',
    [currentYear]
  );
  if ((existing[0]?.cnt ?? 0) === 0) {
    await createFiscalYear(currentYear);
  }
}
```

---

**Create `src/lib/transactions.ts`:**

```typescript
// src/lib/transactions.ts
// Double-entry journal entry helpers.
// D-05: Every entry must have Σ(amount_cents) = 0 across its splits.
// D-08: Soft delete only — sets is_deleted=1, never physical DELETE.
// D-14: Reference auto-generated as sequential integer within fiscal year.
// D-15: Debit = positive cents, Credit = negative cents.
//
// Transaction lifecycle:
//   CREATE: BEGIN → generate reference → INSERT header → INSERT splits → COMMIT
//   UPDATE: BEGIN → UPDATE header → DELETE old splits → INSERT new splits → COMMIT
//   DELETE: UPDATE is_deleted=1 on header only (splits kept for audit trail)

import { getDb } from './db';

export interface TransactionHeader {
  id: number;
  date: string;             // ISO-8601 YYYY-MM-DD
  description: string;
  reference: string | null;
  fiscal_year_id: number | null;
  is_deleted: 0 | 1;
  created_at: string;
  updated_at: string;
}

export interface Split {
  id: number;
  transaction_id: number;
  account_id: number;
  amount_cents: number;     // positive = debit, negative = credit (D-15)
  memo: string | null;
  btw_code: string | null;
}

export interface TransactionWithSplits extends TransactionHeader {
  splits: Split[];
}

export interface SplitInput {
  account_id: number;
  amount_cents: number;     // positive = debit, negative = credit (D-15)
  memo?: string;
  btw_code?: string | null;
}

export interface CreateJournalEntryInput {
  date: string;             // ISO-8601
  description: string;
  fiscal_year_id: number;
  splits: SplitInput[];     // must have ≥ 2 entries, Σ must = 0
}

/** Return all non-deleted transactions for a fiscal year, newest first, with their splits. */
export async function getTransactions(fiscal_year_id: number): Promise<TransactionWithSplits[]> {
  const db = await getDb();

  const headers = await db.select<TransactionHeader[]>(
    `SELECT id, date, description, reference, fiscal_year_id, is_deleted, created_at, updated_at
     FROM transactions
     WHERE fiscal_year_id = $1 AND is_deleted = 0
     ORDER BY date DESC, id DESC`,
    [fiscal_year_id]
  );

  if (headers.length === 0) return [];

  const ids = headers.map(h => h.id);
  // Fetch all splits for these transactions in one query
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
  const splits = await db.select<Split[]>(
    `SELECT id, transaction_id, account_id, amount_cents, memo, btw_code
     FROM splits WHERE transaction_id IN (${placeholders})
     ORDER BY id ASC`,
    ids
  );

  const splitsByTx = new Map<number, Split[]>();
  for (const s of splits) {
    if (!splitsByTx.has(s.transaction_id)) splitsByTx.set(s.transaction_id, []);
    splitsByTx.get(s.transaction_id)!.push(s);
  }

  return headers.map(h => ({ ...h, splits: splitsByTx.get(h.id) ?? [] }));
}

/**
 * Create a double-entry journal entry.
 * Validates Σ=0 before inserting.
 * Throws if splits.length < 2 or Σ ≠ 0.
 * Auto-generates a sequential reference number within the fiscal year (D-14).
 */
export async function createJournalEntry(input: CreateJournalEntryInput): Promise<void> {
  const { date, description, fiscal_year_id, splits } = input;

  if (splits.length < 2) throw new Error('Een boeking vereist minimaal 2 regels.');

  const sum = splits.reduce((acc, s) => acc + s.amount_cents, 0);
  if (sum !== 0) throw new Error(`Boeking is niet in balans: saldo is ${sum} cent.`);

  const db = await getDb();

  await db.execute('BEGIN', []);
  try {
    // Generate reference number within fiscal year (D-14)
    const refRows = await db.select<{ next_ref: number }[]>(
      `SELECT COALESCE(MAX(CAST(reference AS INTEGER)), 0) + 1 AS next_ref
       FROM transactions WHERE fiscal_year_id = $1 AND is_deleted = 0`,
      [fiscal_year_id]
    );
    const reference = String(refRows[0]?.next_ref ?? 1);

    await db.execute(
      `INSERT INTO transactions (date, description, reference, fiscal_year_id, is_deleted)
       VALUES ($1, $2, $3, $4, 0)`,
      [date, description, reference, fiscal_year_id]
    );

    const txRows = await db.select<{ id: number }[]>(
      'SELECT last_insert_rowid() AS id'
    );
    const transactionId = txRows[0].id;

    for (const split of splits) {
      await db.execute(
        `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
         VALUES ($1, $2, $3, $4, $5)`,
        [transactionId, split.account_id, split.amount_cents, split.memo ?? null, split.btw_code ?? null]
      );
    }

    await db.execute('COMMIT', []);
  } catch (err) {
    await db.execute('ROLLBACK', []);
    throw err;
  }
}

/**
 * Update an existing journal entry.
 * Strategy: UPDATE header, DELETE old splits, re-INSERT new splits (D-research).
 * Reference is preserved (not regenerated on edit).
 */
export async function updateJournalEntry(
  id: number,
  input: Omit<CreateJournalEntryInput, 'fiscal_year_id'>
): Promise<void> {
  const { date, description, splits } = input;

  if (splits.length < 2) throw new Error('Een boeking vereist minimaal 2 regels.');

  const sum = splits.reduce((acc, s) => acc + s.amount_cents, 0);
  if (sum !== 0) throw new Error(`Boeking is niet in balans: saldo is ${sum} cent.`);

  const db = await getDb();

  await db.execute('BEGIN', []);
  try {
    await db.execute(
      `UPDATE transactions
       SET date = $1, description = $2, updated_at = datetime('now')
       WHERE id = $3 AND is_deleted = 0`,
      [date, description, id]
    );

    await db.execute('DELETE FROM splits WHERE transaction_id = $1', [id]);

    for (const split of splits) {
      await db.execute(
        `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, split.account_id, split.amount_cents, split.memo ?? null, split.btw_code ?? null]
      );
    }

    await db.execute('COMMIT', []);
  } catch (err) {
    await db.execute('ROLLBACK', []);
    throw err;
  }
}

/**
 * Soft-delete a journal entry (D-08).
 * Sets is_deleted=1 on the transaction header. Splits are preserved for audit.
 */
export async function softDeleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = $1`,
    [id]
  );
}
```

---

## Verification

1. **Rust compiles cleanly:**
   ```bash
   cd src-tauri && cargo check
   ```
   Must exit 0 with no errors about missing `include_str!` paths.

2. **Migration files exist:**
   ```bash
   ls src-tauri/migrations/
   # Expected: 001_initial_schema.sql  002_ledger_core.sql  003_seed_rekeningschema.sql
   ```

3. **Account count in 003 SQL file:**
   ```bash
   grep -c "INSERT OR IGNORE" src-tauri/migrations/003_seed_rekeningschema.sql
   # Must be 1 (single multi-row INSERT)
   grep -c "^\s*('0\|'1\|'2\|'3\|'4\|'5\|'6\|'7\|'8\|'9" src-tauri/migrations/003_seed_rekeningschema.sql
   # Must be 51
   ```

4. **TypeScript compiles:**
   ```bash
   npx tsc --noEmit
   ```
   Must exit 0. In particular: `format.ts` imports `decimal.js` (already in `package.json`), all three library files import from `./db` correctly.

5. **System accounts count:**
   Grep the seed SQL for `is_system, btw_code) VALUES` rows where second-to-last value is `1`:
   ```bash
   grep -c "1, NULL)\|1, 'HOOG\|1, 'LAAG" src-tauri/migrations/003_seed_rekeningschema.sql
   # Must be 11
   ```

6. **BTW pre-links (D-02):**
   ```bash
   grep "1510\|1515\|1520\|1525" src-tauri/migrations/003_seed_rekeningschema.sql
   # Must show: 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9
   ```

7. **App launches without crash** (manual check after P3/P4 are done — migrations auto-run on launch).

---

## Threat Model

| Risk | Mitigation |
|------|------------|
| Float rounding in `parseDutchAmountToCents` | Use `decimal.js` — never `parseFloat` directly. `Decimal.mul(100).toDecimalPlaces(0, ROUND_HALF_UP)` is exact. |
| Unbalanced transaction written to DB | Double guard: TS throws before `BEGIN` if `Σ ≠ 0`; even if bypassed, `ROLLBACK` fires on any error. |
| Partial write (header + some splits) on crash | `BEGIN / COMMIT / ROLLBACK` wraps the entire operation — SQLite WAL guarantees atomicity. |
| Seed accounts inserted twice (idempotency) | `INSERT OR IGNORE` on `code` (UNIQUE) — second run is a no-op. |
| `fiscal_year_id` NULL on old transactions | Existing Phase 1 transactions table is empty (no user data yet). All new entries set `fiscal_year_id` explicitly. |
| SQL injection via raw params | All SQL uses positional `$N` parameters — never string interpolation. |
| System account silently modified | `updateAccount` explicitly re-fetches `is_system` from DB before applying changes — cannot be spoofed by caller. |
