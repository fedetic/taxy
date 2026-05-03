---
phase: "04"
plan: "P1"
type: execute
wave: 1
depends_on: []
files_modified:
  - src/lib/reports.ts
autonomous: true
requirements: [RPT-01, RPT-02, RPT-03]

must_haves:
  truths:
    - "getWvEntries(from, to) returns WvRow[] with only INCOME and EXPENSE accounts that have a nonzero balance in the period"
    - "getBalansEntries(asOf) returns BalansRow[] with ASSET/LIABILITY/EQUITY cumulative balances up to and including asOf; excludes is_deleted=1 rows and zero-balance accounts"
    - "getProefbalansEntries(from, to) returns ProefbalansRow[] with debet_cents, credit_cents, and saldo_cents computed per account for the period; zero-balance accounts excluded"
    - "Balans query uses t.date <= $1 (cumulative); W&V and Proefbalans queries use t.date BETWEEN $1 AND $2 (period)"
  artifacts:
    - path: "src/lib/reports.ts"
      provides: "3 typed SQL query functions for W&V, Balans, and Proefbalans reports"
      exports: ["WvRow", "BalansRow", "ProefbalansRow", "getWvEntries", "getBalansEntries", "getProefbalansEntries"]
  key_links:
    - from: "src/lib/reports.ts"
      to: "src/lib/db.ts"
      via: "getDb() import"
      pattern: "import.*getDb.*from.*./db"
    - from: "getBalansEntries"
      to: "cumulative balance semantics"
      via: "t.date <= $1 — NOT BETWEEN"
      pattern: "date <= \\$1"
---

<objective>
Create the data layer for all three reports in a single `src/lib/reports.ts` module.

Purpose: Sub-components built in P2 import typed functions from this module. Centralising SQL here keeps components free of raw query strings and makes sign-convention logic one-place-to-fix.

Output: `src/lib/reports.ts` with three exported interfaces (`WvRow`, `BalansRow`, `ProefbalansRow`) and three exported async query functions (`getWvEntries`, `getBalansEntries`, `getProefbalansEntries`).
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/ROADMAP.md
@.planning/phases/04-reports/04-CONTEXT.md

<interfaces>
<!-- Exact pattern to replicate — from src/lib/grootboek.ts -->
```typescript
import { getDb } from './db';

export async function getGrootboekEntries(
  accountId: number,
  from: string,
  to: string,
): Promise<GrootboekEntry[]> {
  const db = await getDb();
  return db.select<GrootboekEntry[]>(
    `SELECT ... FROM ... WHERE ... $1 ... $2 ... $3 ...`,
    [accountId, from, to],
  );
}
```
<!-- db.select<T[]>(sql, paramsArray) — positional params $1, $2, $3 in SQL -->
<!-- getDb imported from './db' — confirmed at src/lib/db.ts line 20 -->
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create src/lib/reports.ts — 3 interfaces + 3 SQL query functions</name>
  <files>src/lib/reports.ts</files>

  <read_first>
    - src/lib/grootboek.ts — MUST read first; replicate its exact structure: import path, db.select call, positional params
    - src/lib/db.ts — confirm getDb export (it is at line 20: `export async function getDb()`)
  </read_first>

  <action>
Create `src/lib/reports.ts` as a new file. Structure it exactly like `src/lib/grootboek.ts`. Do NOT add any sign-negation logic here — raw DB values are returned as-is; components apply display negation.

**Header comment (exact):**
```typescript
// src/lib/reports.ts
// Report query helpers for W&V, Balans, and Proefbalans.
// Sign convention (D-15 Phase 2): positive amount_cents = debit; negative = credit.
// Raw signed values are returned — components are responsible for display negation.
import { getDb } from './db';
```

**Export the three interfaces — copy verbatim:**
```typescript
export interface WvRow {
  account_id: number;
  code: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  total_cents: number; // raw signed sum; INCOME rows will be negative (credits)
}

export interface BalansRow {
  account_id: number;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY';
  cumulative_cents: number; // raw signed cumulative; LIABILITY/EQUITY rows will be negative
}

export interface ProefbalansRow {
  account_id: number;
  code: string;
  name: string;
  debet_cents: number;  // sum of positive amount_cents for the period
  credit_cents: number; // sum of ABS(negative amount_cents) for the period
  saldo_cents: number;  // net signed sum (positive = debit balance, negative = credit balance)
}
```

**Export getWvEntries — W&V period query (BETWEEN):**
```typescript
export async function getWvEntries(
  from: string, // ISO-8601 YYYY-MM-DD
  to: string,   // ISO-8601 YYYY-MM-DD
): Promise<WvRow[]> {
  const db = await getDb();
  return db.select<WvRow[]>(
    `SELECT a.id as account_id, a.code, a.name, a.type,
            SUM(s.amount_cents) as total_cents
     FROM transactions t
     JOIN splits s ON s.transaction_id = t.id
     JOIN accounts a ON s.account_id = a.id
     WHERE t.is_deleted = 0
       AND t.date BETWEEN $1 AND $2
       AND a.type IN ('INCOME', 'EXPENSE')
     GROUP BY a.id, a.code, a.name, a.type
     HAVING SUM(s.amount_cents) <> 0
     ORDER BY a.code`,
    [from, to],
  );
}
```

**Export getBalansEntries — Balans cumulative query (<=, NOT BETWEEN):**
```typescript
export async function getBalansEntries(
  asOf: string, // ISO-8601 YYYY-MM-DD — all transactions up to and including this date
): Promise<BalansRow[]> {
  const db = await getDb();
  return db.select<BalansRow[]>(
    `SELECT a.id as account_id, a.code, a.name, a.type,
            SUM(s.amount_cents) as cumulative_cents
     FROM transactions t
     JOIN splits s ON s.transaction_id = t.id
     JOIN accounts a ON s.account_id = a.id
     WHERE t.is_deleted = 0
       AND t.date <= $1
       AND a.type IN ('ASSET', 'LIABILITY', 'EQUITY')
     GROUP BY a.id, a.code, a.name, a.type
     HAVING SUM(s.amount_cents) <> 0
     ORDER BY a.code`,
    [asOf],
  );
}
```

**Export getProefbalansEntries — Proefbalans period query with debet/credit split (BETWEEN):**
```typescript
export async function getProefbalansEntries(
  from: string, // ISO-8601 YYYY-MM-DD
  to: string,   // ISO-8601 YYYY-MM-DD
): Promise<ProefbalansRow[]> {
  const db = await getDb();
  return db.select<ProefbalansRow[]>(
    `SELECT a.id as account_id, a.code, a.name,
            SUM(CASE WHEN s.amount_cents > 0 THEN s.amount_cents ELSE 0 END) as debet_cents,
            SUM(CASE WHEN s.amount_cents < 0 THEN ABS(s.amount_cents) ELSE 0 END) as credit_cents,
            SUM(s.amount_cents) as saldo_cents
     FROM transactions t
     JOIN splits s ON s.transaction_id = t.id
     JOIN accounts a ON s.account_id = a.id
     WHERE t.is_deleted = 0
       AND t.date BETWEEN $1 AND $2
     GROUP BY a.id, a.code, a.name
     HAVING SUM(s.amount_cents) <> 0
     ORDER BY a.code`,
    [from, to],
  );
}
```
  </action>

  <verify>
    <automated>cd /Users/304390/Documents/dev/github/taxy && npx tsc --noEmit 2>&1 | head -30</automated>
  </verify>

  <acceptance_criteria>
    - `grep -c "export interface WvRow\|export interface BalansRow\|export interface ProefbalansRow" src/lib/reports.ts` → 3
    - `grep -c "export async function getWvEntries\|export async function getBalansEntries\|export async function getProefbalansEntries" src/lib/reports.ts` → 3
    - `grep -c "is_deleted = 0" src/lib/reports.ts` → 3 (every query excludes soft-deleted transactions)
    - `grep -c "HAVING SUM(s.amount_cents) <> 0" src/lib/reports.ts` → 3 (zero-balance accounts excluded from all three queries)
    - `grep "t.date <= \$1" src/lib/reports.ts` → exactly 1 match in getBalansEntries (cumulative, NOT BETWEEN)
    - `grep -c "t.date BETWEEN" src/lib/reports.ts` → 2 (getWvEntries and getProefbalansEntries only)
    - `grep "import.*getDb.*from.*'./db'" src/lib/reports.ts` → 1 match
    - `npx tsc --noEmit` → exits 0, no errors
  </acceptance_criteria>

  <done>
    `src/lib/reports.ts` exists and exports `WvRow`, `BalansRow`, `ProefbalansRow`, `getWvEntries`, `getBalansEntries`, `getProefbalansEntries`. TypeScript compiles without errors. All three queries filter `is_deleted = 0` and apply `HAVING SUM(s.amount_cents) <> 0`. Balans uses cumulative `t.date <= $1`; W&V and Proefbalans use period `t.date BETWEEN $1 AND $2`.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Component → reports.ts | Date strings from React state are passed as SQL params |
| reports.ts → SQLite | Parameterized queries via db.select() |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-04-P1-01 | Tampering | getBalansEntries / getWvEntries / getProefbalansEntries | mitigate | All SQL uses positional params ($1, $2) via `db.select(sql, paramsArray)` — the Tauri SQL plugin does not do string interpolation; no concatenation of user input into SQL strings |
| T-04-P1-02 | Information Disclosure | src/lib/reports.ts | accept | Local desktop app (eenmanszaak) — no network transport; financial data stays on device; no additional access control needed beyond OS file permissions |
| T-04-P1-03 | Denial of Service | All three query functions | accept | No user-controlled unbounded scans; date range bounds the result set; SQLite on local disk is not a DoS target |
</threat_model>

<verification>
```bash
# All interfaces and functions exported
grep -c "export interface\|export async function" src/lib/reports.ts
# Expected: 6

# Balans uses cumulative (<=), NOT period (BETWEEN)
grep "date <= " src/lib/reports.ts
# Expected: one line in getBalansEntries

# Period queries use BETWEEN
grep -c "BETWEEN" src/lib/reports.ts
# Expected: 2

# TypeScript clean
npx tsc --noEmit
# Expected: exit 0
```
</verification>

<success_criteria>
`src/lib/reports.ts` is importable by P2 sub-components without TypeScript errors. The three query functions return the correct types with correct SQL semantics (cumulative vs. period). All queries exclude soft-deleted transactions and zero-balance accounts.
</success_criteria>

<output>
After completion, create `.planning/phases/04-reports/04-P1-SUMMARY.md` using the template at `.github/get-shit-done/templates/summary.md`.
</output>
