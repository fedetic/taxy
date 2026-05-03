// src/lib/db.ts
// Single Database instance for the entire app.
// Uses a promise-based singleton to prevent a race condition where concurrent
// callers could each enter the init branch before the first resolves, creating
// multiple Database instances (two pools → SQLITE_BUSY).

import Database from '@tauri-apps/plugin-sql';

// Store the *promise* — not the resolved value — so concurrent callers all
// await the same initialization, not their own separate Database.load() call.
let _dbPromise: Promise<Database> | null = null;

/**
 * Returns the singleton Database instance, initialising it on first call.
 * Concurrent callers share the same initialization promise (no race).
 *
 * Pragmas set on every (re-)open:
 *   PRAGMA journal_mode = WAL      — persisted; concurrent readers + writer OK
 *   PRAGMA busy_timeout = 5000     — retry 5 s on SQLITE_BUSY instead of failing
 *   PRAGMA synchronous = NORMAL    — persisted; safe to re-run
 *   PRAGMA foreign_keys = ON       — per-connection; must run every open
 */
export async function getDb(): Promise<Database> {
  if (!_dbPromise) {
    _dbPromise = (async () => {
      const db = await Database.load('sqlite:taxy.db');
      await db.execute('PRAGMA journal_mode = WAL');
      await db.execute('PRAGMA busy_timeout = 5000');
      await db.execute('PRAGMA synchronous = NORMAL');
      await db.execute('PRAGMA foreign_keys = ON');
      return db;
    })();
  }
  return _dbPromise;
}

/**
 * Reset the singleton (for testing only — do not call in production code).
 */
export function _resetDbForTests(): void {
  _dbPromise = null;
}
