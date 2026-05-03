// src/lib/contacts.ts
// Helpers for the contacts table — autocomplete for invoice counterparties.
// Names are stored case-insensitively (COLLATE NOCASE); upserted on each save.

import { getDb } from './db';

/** Return all contact names sorted alphabetically. */
export async function getContacts(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ name: string }[]>(
    'SELECT name FROM contacts ORDER BY name ASC'
  );
  return rows.map(r => r.name);
}

/** Insert a contact name if it doesn't already exist (case-insensitive). */
export async function upsertContact(name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const db = await getDb();
  await db.execute(
    'INSERT OR IGNORE INTO contacts (name) VALUES ($1)',
    [trimmed]
  );
}
