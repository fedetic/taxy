# Plan: Project Scaffold & Database Layer

**Phase:** 1 — Foundation  
**Plan ID:** P1  
**Wave:** 1  
**Depends on:** none

---

## Goal

Scaffold the Tauri v2 + React + TypeScript + Vite project, configure every Rust and frontend dependency, write the full SQLite schema migration covering all phases, and implement the `getDb()` singleton that enforces the three required pragmas on every connection.

## Context

This is the first plan executed. Every later plan depends on the project existing and the DB layer being stable. Phase 1 creates **all** SQLite tables (even those used in phases 2–6) so downstream phases never need to run schema changes — they only populate tables. All money columns use `INTEGER` (eurocents); `REAL`/`FLOAT`/`NUMERIC` are forbidden. Every connection must run `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL` immediately after `Database.load()`.

## Prerequisites

- [ ] Rust toolchain installed (`rustup show` succeeds, stable toolchain active)
- [ ] Node.js 20+ installed (`node --version` → v20+)
- [ ] `npm` available
- [ ] macOS or Windows (primary targets; Linux accepted but may differ for `app_config_dir`)

---

## Tasks

### Task 1: Scaffold the Tauri v2 Project and Install All Dependencies

**Files:** Project root (new directory), `package.json`, `src-tauri/Cargo.toml`

**Action:**

Run the scaffold command and install all required packages. This creates the Tauri v2 + React + TypeScript + Vite skeleton.

```bash
# 1. Scaffold — answer prompts as shown in the comments
npm create tauri-app@latest taxy -- --template react-ts
# When prompted:
#   Project name: taxy
#   Identifier: nl.taxy.app
#   Frontend framework: React
#   UI template: TypeScript

cd taxy
```

Install all frontend dependencies:

```bash
# Tauri plugins
npm install @tauri-apps/plugin-sql@^2
npm install @tauri-apps/plugin-fs@^2
npm install @tauri-apps/plugin-dialog@^2

# Routing + forms + state
npm install react-router-dom@^7
npm install react-hook-form@^7
npm install zod@^4

# Money arithmetic (never use JS number for money)
npm install decimal.js@^10

# UI
# Tailwind CSS v4 (Vite-native plugin)
npm install -D tailwindcss@^4 @tailwindcss/vite

# shadcn/ui is added via CLI in P3 — skip here
```

> **Note:** `@tanstack/react-query` and `zustand` are in STACK.md but are NOT needed in Phase 1 (settings use direct DB calls). Do not install them now.

Now update `src-tauri/Cargo.toml` to its final Phase 1 form (replace the entire file):

```toml
[package]
name = "taxy"
version = "0.1.0"
edition = "2021"

[lib]
name = "taxy_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-sql     = { version = "2", features = ["sqlite"] }
tauri-plugin-fs      = "2"
tauri-plugin-dialog  = "2"
tauri-plugin-single-instance = "2"
serde       = { version = "1", features = ["derive"] }
serde_json  = "1"
tokio       = { version = "1", features = ["full"] }
chrono      = "0.4"

[build-dependencies]
tauri-build = { version = "2", features = [] }
```

Run `cargo fetch` inside `src-tauri/` to pre-fetch crates:

```bash
cd src-tauri && cargo fetch && cd ..
```

**Verify:** `npm list @tauri-apps/plugin-sql` prints a version. `cargo fetch` exits 0. No errors.

---

### Task 2: Configure Tauri, Vite, Capabilities

**Files:**
- `src-tauri/tauri.conf.json`
- `src-tauri/capabilities/default.json`
- `vite.config.ts`

**Action:**

**Replace** `src-tauri/tauri.conf.json` with the following (replacing whatever the scaffold generated):

```json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "Taxy",
  "version": "0.1.0",
  "identifier": "nl.taxy.app",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:1420",
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build"
  },
  "app": {
    "withGlobalTauri": false,
    "windows": [
      {
        "title": "Taxy — Boekhouding",
        "width": 1200,
        "height": 800,
        "minWidth": 900,
        "minHeight": 600,
        "resizable": true,
        "fullscreen": false
      }
    ]
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  },
  "plugins": {
    "sql": {
      "preload": ["sqlite:taxy.db"]
    }
  }
}
```

> **Why `plugins.sql.preload`:** This tells `tauri-plugin-sql` to open the database and run migrations at Tauri startup (before the frontend connects). Without it, migrations run only on the first `Database.load()` call.

**Create or replace** `src-tauri/capabilities/default.json`:

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Taxy default capability — desktop",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "sql:default",

    "fs:default",
    "fs:allow-copy-file",
    "fs:allow-mkdir",
    "fs:allow-read-dir",
    "fs:allow-remove",
    "fs:allow-write-file",
    "fs:scope-app-recursive",

    "dialog:default",
    "dialog:allow-open"
  ]
}
```

> **Why no fs scope for backup folder:** The backup command is a Rust custom command that uses `std::fs` directly, bypassing plugin-fs scope restrictions. The frontend never writes to arbitrary user paths.

**Update** `vite.config.ts` to add Tailwind v4's Vite plugin:

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

const host = process.env.TAURI_DEV_HOST

export default defineConfig(async () => ({
  plugins: [
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
}))
```

Add a `src/index.css` (or update the existing one) with the Tailwind v4 import:

```css
@import "tailwindcss";
```

Make sure `src/main.tsx` imports it:

```typescript
import './index.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

**Verify:** `npm run build` succeeds (or at least does not fail on config errors). `src-tauri/capabilities/default.json` exists.

---

### Task 3: Rust Plugin Registration, SQLite Migration, and DB Singleton

**Files:**
- `src-tauri/src/lib.rs`
- `src-tauri/src/db.rs`
- `src-tauri/migrations/001_initial_schema.sql`
- `src/lib/db.ts`
- `src/lib/settings.ts`

**Action:**

**Step 3a — Create the migrations directory and SQL file:**

```bash
mkdir -p src-tauri/migrations
```

Create `src-tauri/migrations/001_initial_schema.sql` with the full schema for ALL phases. Copy the content exactly as shown below:

```sql
-- ─────────────────────────────────────────────────────────────────────────────
-- Taxy v1 — Initial Schema (Migration 001)
-- Phase 1 creates ALL tables. Later phases only populate them.
-- RULE: Money columns are INTEGER (eurocents) throughout.
--       REAL / FLOAT / NUMERIC affinity is FORBIDDEN.
-- ─────────────────────────────────────────────────────────────────────────────

-- App settings (key-value store; D-10)
-- Keys used in Phase 1:
--   setup_complete  '1' once wizard is finished
--   bedrijfsnaam    company name
--   btw_nummer      OB/RSIN number (format NLxxxxxxxxx B01)
--   kor_enabled     '0' or '1'
--   backup_folder   absolute path to backup directory
--   schema_version  '1'
CREATE TABLE IF NOT EXISTS settings (
    key     TEXT PRIMARY KEY NOT NULL,
    value   TEXT
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Chart of Accounts (Phase 2 seeds default Dutch rekeningschema)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS accounts (
    id          INTEGER PRIMARY KEY,
    code        TEXT    NOT NULL UNIQUE,
    name        TEXT    NOT NULL,
    type        TEXT    NOT NULL
                CHECK (type IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
    parent_id   INTEGER REFERENCES accounts(id),
    is_system   INTEGER NOT NULL DEFAULT 0
                CHECK (is_system IN (0, 1)),
    is_active   INTEGER NOT NULL DEFAULT 1
                CHECK (is_active IN (0, 1)),
    description TEXT
);

CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts(type);
CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts(code);

-- ─────────────────────────────────────────────────────────────────────────────
-- Fiscal Years (Phase 2)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fiscal_years (
    id          INTEGER PRIMARY KEY,
    year        INTEGER NOT NULL UNIQUE,
    start_date  TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    end_date    TEXT    NOT NULL,
    is_closed   INTEGER NOT NULL DEFAULT 0
                CHECK (is_closed IN (0, 1))
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Journal Entries / Dagboek (Phase 2)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
    id              INTEGER PRIMARY KEY,
    date            TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    description     TEXT    NOT NULL,
    reference       TEXT,               -- factuur- of betalingskenmerk
    is_deleted      INTEGER NOT NULL DEFAULT 0
                    CHECK (is_deleted IN (0, 1)),   -- soft delete; never hard delete
    created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date       ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_is_deleted ON transactions(is_deleted);

-- ─────────────────────────────────────────────────────────────────────────────
-- Splits — double-entry legs (Phase 2)
-- Every transaction MUST have ≥ 2 splits with SUM(amount_cents) = 0.
-- Positive = debit, negative = credit.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS splits (
    id              INTEGER PRIMARY KEY,
    transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id      INTEGER NOT NULL REFERENCES accounts(id),
    amount_cents    INTEGER NOT NULL,
    memo            TEXT,
    btw_code        TEXT
                    CHECK (btw_code IN (
                        'HOOG_VERK_21',
                        'LAAG_VERK_9',
                        'GEEN_VERK_0',
                        'HOOG_INK_21',
                        'LAAG_INK_9',
                        'GEEN',
                        NULL
                    ))
);

CREATE INDEX IF NOT EXISTS idx_splits_transaction ON splits(transaction_id);
CREATE INDEX IF NOT EXISTS idx_splits_account     ON splits(account_id);
CREATE INDEX IF NOT EXISTS idx_splits_btw_code    ON splits(btw_code);

-- ─────────────────────────────────────────────────────────────────────────────
-- Invoices (Phase 3)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoices (
    id                  INTEGER PRIMARY KEY,
    direction           TEXT    NOT NULL CHECK (direction IN ('SENT', 'RECEIVED')),
    factuurnummer       TEXT    NOT NULL,
    date                TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    counterparty        TEXT    NOT NULL,   -- customer (SENT) or supplier (RECEIVED)
    excl_amount_cents   INTEGER NOT NULL,   -- ex-BTW bedrag in eurocents
    btw_amount_cents    INTEGER NOT NULL,   -- BTW bedrag in eurocents
    btw_rate_pct        INTEGER NOT NULL,   -- 0, 9, or 21
    transaction_id      INTEGER REFERENCES transactions(id),
    is_deleted          INTEGER NOT NULL DEFAULT 0
                        CHECK (is_deleted IN (0, 1)),
    created_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_date      ON invoices(date);
CREATE INDEX IF NOT EXISTS idx_invoices_direction ON invoices(direction);

-- ─────────────────────────────────────────────────────────────────────────────
-- BTW Periods (Phase 5)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS btw_periods (
    id                  INTEGER PRIMARY KEY,
    year                INTEGER NOT NULL,
    quarter             INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    -- Rubriek values (eurocents; NULL = not yet calculated)
    r1a_omzet           INTEGER,
    r1a_btw             INTEGER,
    r1b_omzet           INTEGER,
    r1b_btw             INTEGER,
    r1c_omzet           INTEGER,
    r1c_btw             INTEGER,
    r1e_omzet           INTEGER,
    r5b_voorbelasting   INTEGER,
    r5d_kor             INTEGER,
    r5e_schatting       INTEGER,
    r5a_subtotaal       INTEGER,
    r5c_subtotaal       INTEGER,
    r5f_totaal          INTEGER,
    status              TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'final', 'submitted')),
    locked_at           TEXT,
    submitted_at        TEXT,
    digipoort_ref       TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_btw_periods_year_quarter ON btw_periods(year, quarter);

-- ─────────────────────────────────────────────────────────────────────────────
-- Import Batches — audit log for e-boekhouden imports (Phase 6)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS import_batches (
    id              INTEGER PRIMARY KEY,
    imported_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    source_file     TEXT    NOT NULL,
    row_count       INTEGER NOT NULL CHECK (row_count >= 0),
    transaction_ids TEXT    NOT NULL   -- JSON array of created transaction IDs
);
```

**Step 3b — Create `src-tauri/src/db.rs`:**

```rust
// src-tauri/src/db.rs
// Migration definitions — all schema DDL lives in the SQL file.
// Adding a new migration: increment `version`, add a new Migration entry.

use tauri_plugin_sql::{Migration, MigrationKind};

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_schema_v1",
            sql: include_str!("../migrations/001_initial_schema.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
```

> **Important:** The migration SQL runs inside a `BEGIN`/`COMMIT` transaction managed by sqlx. `PRAGMA journal_mode = WAL` cannot run inside a transaction — it silently no-ops. Do NOT add pragma statements to the migration SQL. Pragmas are enforced in `getDb()` on the frontend side.

**Step 3c — Create `src-tauri/src/lib.rs`:**

Replace the entire contents of `src-tauri/src/lib.rs`:

```rust
// src-tauri/src/lib.rs

mod db;
mod backup;

use tauri_plugin_sql::Builder as SqlBuilder;

pub fn run() {
    tauri::Builder::default()
        // Single-instance enforcement must be the first plugin
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // When a second launch is attempted, focus the existing window
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            SqlBuilder::default()
                .add_migrations("sqlite:taxy.db", db::migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            backup::create_backup,
            backup::get_app_data_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

> **Note:** `backup::create_backup` and `backup::get_app_data_dir` are implemented in P2. The `mod backup;` declaration here requires `src-tauri/src/backup.rs` to exist. Create a placeholder now so the project compiles:

Create `src-tauri/src/backup.rs` with a placeholder (will be replaced in P2):

```rust
// src-tauri/src/backup.rs
// Placeholder — full implementation in P2.
use tauri::{command, AppHandle};

#[command]
pub async fn create_backup(
    _app: AppHandle,
    _backup_folder: String,
) -> Result<String, String> {
    Err("Backup not yet implemented".to_string())
}

#[command]
pub fn get_app_data_dir(_app: AppHandle) -> Result<String, String> {
    Err("Not yet implemented".to_string())
}
```

**Step 3d — Create `src/lib/db.ts`:**

```typescript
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
```

**Step 3e — Create `src/lib/settings.ts`:**

```typescript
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
```

**Step 3f — Create the required directory structure** for components and hooks (empty placeholders so TypeScript doesn't complain):

```bash
mkdir -p src/components/ui
mkdir -p src/components/layout
mkdir -p src/components/wizard
mkdir -p src/components/settings
mkdir -p src/hooks
mkdir -p src/lib
```

**Verify:** Run `npm run tauri dev` (it may fail on UI, but should not show Rust compile errors). Alternatively, run:

```bash
cd src-tauri && cargo check && cd ..
```

Confirm `cargo check` exits 0. Also lint the schema:

```bash
grep -E "REAL|FLOAT|NUMERIC" src-tauri/migrations/001_initial_schema.sql
# Expected: no output (zero matches)
```

---

## Verification

1. `cargo check` in `src-tauri/` exits 0 (no Rust compile errors)
2. `npm run build` exits 0 (frontend builds without errors)
3. Schema SQL lint: `grep -E "REAL|FLOAT|NUMERIC" src-tauri/migrations/001_initial_schema.sql` → no output
4. `src-tauri/migrations/001_initial_schema.sql` contains all 8 tables: `settings`, `accounts`, `fiscal_years`, `transactions`, `splits`, `invoices`, `btw_periods`, `import_batches`
5. `src/lib/db.ts` exports `getDb` and contains all three PRAGMA execute calls
6. `src/lib/settings.ts` exports `getSetting`, `setSetting`, `getAllSettings`, `setSettings`

## Notes

- `tauri-plugin-sql` uses `app_config_dir()` (not `app_data_dir()`). On Windows and macOS these paths are identical. D-06 is satisfied for the primary targets. Accept this behaviour — no workaround needed.
- The migration SQL is wrapped in `BEGIN`/`COMMIT` by sqlx internally. Do NOT add `PRAGMA journal_mode = WAL` to the SQL file — it will silently no-op inside a transaction.
- `backup.rs` is a placeholder in this plan. P2 replaces it with the real implementation.
- Never use JavaScript `number` for money arithmetic. Use `decimal.js` (installed in Task 1) if you need to compute. Store and retrieve amounts exclusively as `INTEGER` cents.
- The `_resetDbForTests()` export exists only for unit tests — never call it in production paths.
