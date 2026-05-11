// src/lib/invoices.ts
// Invoice CRUD — SENT (verzonden) and RECEIVED (ontvangen).
// invoices table fully defined in 001_initial_schema.sql — no further migrations needed.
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
  attachment_path: string | null;
  grootboekrekening_id: number | null;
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
  attachment_path?: string | null;
  grootboekrekening_id?: number | null;
}

export interface UpdateInvoiceInput {
  factuurnummer?: string;
  date?: string;
  counterparty?: string;
  excl_amount_cents?: number;
  btw_amount_cents?: number;
  btw_rate_pct?: 0 | 9 | 21;
  attachment_path?: string | null;
  /** Use 'transaction_id' in input (not !== undefined) to allow explicit null (D-11). */
  transaction_id?: number | null;
}

/**
 * Return all non-deleted invoices that have not yet been linked to a
 * payment transaction (transaction_id IS NULL), for the given direction.
 * Used to populate the "open posten" picker in the Mutaties form.
 */
export async function getOpenInvoices(direction: InvoiceDirection): Promise<Invoice[]> {
  const db = await getDb();
  const cols = `id, direction, factuurnummer, date, counterparty,
                excl_amount_cents, btw_amount_cents, btw_rate_pct,
                transaction_id, attachment_path, grootboekrekening_id, is_deleted, created_at`;
  return db.select<Invoice[]>(
    `SELECT ${cols} FROM invoices
     WHERE direction = $1 AND is_deleted = 0 AND transaction_id IS NULL
     ORDER BY date DESC, id DESC`,
    [direction],
  );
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
                transaction_id, attachment_path, grootboekrekening_id, is_deleted, created_at`;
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
        excl_amount_cents, btw_amount_cents, btw_rate_pct, transaction_id, attachment_path,
        grootboekrekening_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      input.direction,
      input.factuurnummer,
      input.date,
      input.counterparty,
      input.excl_amount_cents,
      input.btw_amount_cents,
      input.btw_rate_pct,
      input.transaction_id ?? null,
      input.attachment_path ?? null,
      input.grootboekrekening_id ?? null,
    ],
  );
  if (result.lastInsertId === undefined) throw new Error('Invoice aanmaken mislukt: geen lastInsertId teruggegeven');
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
  if (input.attachment_path   !== undefined) { sets.push(`attachment_path = $${idx++}`);   params.push(input.attachment_path ?? null); }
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
