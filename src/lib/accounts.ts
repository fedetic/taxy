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
