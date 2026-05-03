// src/lib/db.ts
// Single Database instance for the entire app.
// Uses a promise-based singleton to prevent a race condition where concurrent
// callers could each enter the init branch before the first resolves, creating
// multiple Database instances (two pools → SQLITE_BUSY).
//
// Critical: tauri-plugin-sql wraps sqlx's SQLite connection pool (default 10
// connections). PRAGMA busy_timeout is per-connection — if set on only one
// pool connection, other connections still have timeout=0 and fail instantly
// on any lock. Fix: SerializedDb wraps the Database and runs all operations
// through a sequential Promise queue, so only one DB call is ever in-flight
// at a time, eliminating all lock contention.

import Database, { type QueryResult } from '@tauri-apps/plugin-sql';

// ─── Async queue ──────────────────────────────────────────────────────────────

/** Runs tasks one at a time, in order.  Any number of callers may enqueue. */
class AsyncQueue {
  private _tail: Promise<unknown> = Promise.resolve();

  run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this._tail.then(fn, fn); // always run, even if prev failed
    this._tail = result.then(noop, noop);   // advance queue tail
    return result;
  }
}

function noop() {}

const _queue = new AsyncQueue();

// ─── Serialized DB wrapper ────────────────────────────────────────────────────

/**
 * Proxy that routes every select/execute call through a shared AsyncQueue.
 * Callers get back a type-compatible object — no changes needed at call sites.
 */
class SerializedDb {
  constructor(private _db: Database) {}

  select<T>(query: string, bindValues?: unknown[]): Promise<T> {
    return _queue.run(() => this._db.select<T>(query, bindValues));
  }

  execute(query: string, bindValues?: unknown[]): Promise<QueryResult> {
    return _queue.run(() => this._db.execute(query, bindValues));
  }

  close(db?: string): Promise<boolean> {
    return this._db.close(db);
  }

  get path(): string { return this._db.path; }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

let _dbPromise: Promise<SerializedDb> | null = null;

/**
 * Returns the singleton (serialized) Database, initialising it on first call.
 * All select/execute calls are queued — only one ever runs at a time.
 *
 * Pragmas set on open:
 *   PRAGMA journal_mode = WAL      — persisted; concurrent readers + writer OK
 *   PRAGMA busy_timeout = 5000     — safety net (pool now serialized via queue)
 *   PRAGMA synchronous = NORMAL    — persisted; safe to re-run
 *   PRAGMA foreign_keys = ON       — per-connection; must run every open
 */
export async function getDb(): Promise<SerializedDb> {
  if (!_dbPromise) {
    _dbPromise = (async () => {
      const db = await Database.load('sqlite:taxy.db');
      await db.execute('PRAGMA journal_mode = WAL');
      await db.execute('PRAGMA busy_timeout = 5000');
      await db.execute('PRAGMA synchronous = NORMAL');
      await db.execute('PRAGMA foreign_keys = ON');
      return new SerializedDb(db);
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
