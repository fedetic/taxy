// src/lib/reports.ts
// Report query helpers for W&V, Balans, and Proefbalans.
// Sign convention (D-15 Phase 2): positive amount_cents = debit; negative = credit.
// Raw signed values are returned — components are responsible for display negation.
import { getDb } from './db';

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

/**
 * Return W&V (Winst & Verlies) entries for a given period.
 * Only INCOME and EXPENSE accounts with a nonzero balance in the period are returned.
 */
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

/**
 * Return Balans entries cumulative up to and including asOf.
 * Only ASSET, LIABILITY, and EQUITY accounts with a nonzero cumulative balance are returned.
 * Uses t.date <= $1 (NOT BETWEEN) — this is a balance sheet, not a period report.
 */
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

/**
 * Return Proefbalans entries for a given period with debet/credit split.
 * All account types are included. Zero-balance accounts are excluded.
 */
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
