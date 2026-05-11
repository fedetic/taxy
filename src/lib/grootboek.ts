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

/**
 * Return the all-time cumulative book balance (in eurocents) for account 1010
 * (Betaalrekening), from first transaction to today. Returns null when no
 * splits exist yet.
 *
 * ⚠️ Joins through accounts table and filters by a.code = '1010',
 * NOT s.account_id = 1010. Account rowid ≠ account code.
 */
export async function getAccount1010Balance(): Promise<number | null> {
  const db = await getDb();
  const rows = await db.select<{ balance_cents: number | null }[]>(
    `SELECT SUM(s.amount_cents) AS balance_cents
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     JOIN accounts     a ON s.account_id     = a.id
     WHERE a.code = '1010'
       AND t.is_deleted = 0`,
    [],
  );
  return rows[0]?.balance_cents ?? null;
}

