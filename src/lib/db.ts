// src/lib/db.ts
// Single Database instance for the entire app.
// Enforces all three pragmas required by D-05 on every (re-)connect.

import Database from '@tauri-apps/plugin-sql';

let _db: Database | null = null;

/**
 * Returns the singleton Database instance, initialising it on first call.
 *
 * D-05: Every connection must run these pragmas:
 *   PRAGMA foreign_keys = ON       — NOT persisted in DB header; must run every open
 *   PRAGMA journal_mode = WAL      — persisted after first set; safe to re-run
 *   PRAGMA synchronous = NORMAL    — persisted after first set; safe to re-run
 *
 * Migrations (schema DDL) run automatically via tauri.conf.json `plugins.sql.preload`
 * before this function is ever called.
 */
export async function getDb(): Promise<Database> {
  if (_db) return _db;

  _db = await Database.load('sqlite:taxy.db');

  // Enforce pragmas immediately after loading — order matters:
  // WAL + synchronous first so they are in effect before any query runs.
  await _db.execute('PRAGMA journal_mode = WAL');
  await _db.execute('PRAGMA synchronous = NORMAL');
  await _db.execute('PRAGMA foreign_keys = ON');

  return _db;
}

/**
 * Reset the singleton (for testing only — do not call in production code).
 */
export function _resetDbForTests(): void {
  _db = null;
}
