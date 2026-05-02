// src/lib/settings.ts
// Thin helpers for reading and writing the `settings` key-value table (D-10).
// All settings are stored as TEXT values; callers cast as needed.

import { getDb } from './db';

type SettingRow = { value: string | null };

/**
 * Read a single setting. Returns null if the key does not exist.
 */
export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<SettingRow[]>(
    'SELECT value FROM settings WHERE key = $1',
    [key]
  );
  return rows.length > 0 ? rows[0].value : null;
}

/**
 * Write a single setting (upsert).
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)',
    [key, value]
  );
}

/**
 * Read all settings at once as a plain object.
 */
export async function getAllSettings(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.select<{ key: string; value: string }[]>(
    'SELECT key, value FROM settings'
  );
  return Object.fromEntries(rows.map(r => [r.key, r.value ?? '']));
}

/**
 * Write multiple settings in sequence (not a transaction — each is an upsert).
 */
export async function setSettings(entries: [string, string][]): Promise<void> {
  for (const [key, value] of entries) {
    await setSetting(key, value);
  }
}
