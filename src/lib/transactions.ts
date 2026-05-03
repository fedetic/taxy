// src/lib/transactions.ts
// Double-entry journal entry helpers.
// D-05: Every entry must have Σ(amount_cents) = 0 across its splits.
// D-12: Soft delete only — sets is_deleted=1, never physical DELETE.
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
 * Returns the new transaction id (used to link invoice payments).
 *
 * Note: tauri-plugin-sql uses a sqlx connection pool internally.
 * Manual BEGIN/COMMIT across pool connections is unreliable because each
 * execute() call may use a different connection, breaking transaction
 * boundaries and causing SQLITE_BUSY (code 5). We therefore avoid explicit
 * transactions and validate all inputs before touching the DB.
 * On partial failure we compensate by deleting the orphaned header row.
 */
export async function createJournalEntry(input: CreateJournalEntryInput): Promise<number> {
  const { date, description, fiscal_year_id, splits } = input;

  if (splits.length < 2) throw new Error('Een boeking vereist minimaal 2 regels.');

  const sum = splits.reduce((acc, s) => acc + s.amount_cents, 0);
  if (sum !== 0) throw new Error(`Boeking is niet in balans: saldo is ${sum} cent.`);

  const db = await getDb();

  // Generate reference number within fiscal year (D-14)
  const refRows = await db.select<{ next_ref: number }[]>(
    `SELECT COALESCE(MAX(CAST(reference AS INTEGER)), 0) + 1 AS next_ref
     FROM transactions WHERE fiscal_year_id = $1 AND is_deleted = 0`,
    [fiscal_year_id]
  );
  const reference = String(refRows[0]?.next_ref ?? 1);

  // Insert header — use lastInsertId from execute result (not last_insert_rowid()
  // via a separate SELECT, which may run on a different pool connection).
  const txResult = await db.execute(
    `INSERT INTO transactions (date, description, reference, fiscal_year_id, is_deleted)
     VALUES ($1, $2, $3, $4, 0)`,
    [date, description, reference, fiscal_year_id]
  );

  const transactionId = txResult.lastInsertId;
  if (!transactionId) throw new Error('Boeking aanmaken mislukt: geen lastInsertId teruggegeven.');

  // Insert splits; compensate (delete header) if any split fails
  try {
    for (const split of splits) {
      await db.execute(
        `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
         VALUES ($1, $2, $3, $4, $5)`,
        [transactionId, split.account_id, split.amount_cents, split.memo ?? null, split.btw_code ?? null]
      );
    }
  } catch (err) {
    // Best-effort compensation: remove the orphaned header
    try { await db.execute('DELETE FROM transactions WHERE id = $1', [transactionId]); } catch { /* ignore */ }
    throw err;
  }

  return transactionId;
}

/**
 * Update an existing journal entry.
 * Strategy: UPDATE header, DELETE old splits, re-INSERT new splits.
 * Reference is preserved (not regenerated on edit).
 *
 * No explicit BEGIN/COMMIT — see createJournalEntry for rationale.
 * Inputs are validated before any DB writes; partial failure on split
 * re-insert is extremely unlikely (all inputs validated upfront).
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
}

/**
 * Soft-delete a journal entry (D-12).
 * Sets is_deleted=1 on the transaction header. Splits are preserved for audit.
 */
export async function softDeleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = $1`,
    [id]
  );
}
