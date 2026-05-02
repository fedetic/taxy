// src/lib/fiscalYears.ts
// Helpers for the fiscal_years table.
// D-14: Seeds current calendar year if none exists (called from main.tsx on startup).
// D-15: Active fiscal year is React state — this file only handles DB reads/writes.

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
 * D-14: Seeds the current year if no fiscal years exist.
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
