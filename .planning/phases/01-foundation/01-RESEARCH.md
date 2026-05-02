# Phase 1: Foundation — Research

**Researched:** 2026-05-02  
**Domain:** Tauri v2 + SQLite scaffold, first-launch wizard, backup, settings  
**Confidence:** HIGH (all critical findings verified against GitHub source and official docs)

---

<user_constraints>
## User Constraints (from 01-CONTEXT.md)

### Locked Decisions
- **D-01:** First launch shows a single-screen setup wizard. Fields: bedrijfsnaam, BTW-nr, KOR flag, backup folder path.
- **D-02:** All wizard fields on one page — no multi-step flow.
- **D-03:** Backup folder defaults to platform AppData/AppSupport. Pre-filled, user can override with one click.
- **D-04:** All money columns use INTEGER (eurocents). REAL/FLOAT/NUMERIC affinity is forbidden.
- **D-05:** Every SQLite connection enforces `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL` on open.
- **D-06:** SQLite database file lives in the platform AppData/AppSupport directory (Tauri's `appDataDir`).
- **D-07:** One backup snapshot per app launch; last 10 snapshots retained; older deleted automatically.
- **D-08:** Backup folder is user-configurable via settings screen.
- **D-09:** Settings screen: bedrijfsnaam, BTW-nummer, KOR flag (checkbox), backup folder path (with file-picker), "backup now" button.
- **D-10:** Settings stored in SQLite `settings` key-value table, not a separate config file.

### the agent's Discretion
- Window behavior (single window vs. system tray) — single-window behavior for v1.
- Tauri window title, icon, and app metadata.

### Deferred Ideas (OUT OF SCOPE)
- Multi-tenancy / multiple administrations per install.
- Cloud sync or multi-device backup.
- System tray / minimize-to-tray behavior.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | App automatically creates a local backup snapshot of the SQLite database file to a user-configurable backup folder | Sections 5 (backup) and 7 (permissions) cover the complete implementation |
</phase_requirements>

---

## Summary

Phase 1 establishes the Tauri v2 React/TypeScript/Vite project scaffold, a crash-safe SQLite database with full schema (all tables for all phases), a first-launch setup wizard, per-launch backup with 10-snapshot retention, and a settings screen. The critical technical findings are: (1) `@tauri-apps/plugin-sql` stores the DB in `app_config_dir()` (which equals AppData on Windows and macOS — D-06 is satisfied on those platforms); (2) the plugin provides no built-in per-connection pragma hook, so pragmas must be run immediately after `Database.load()` on the frontend; (3) safe WAL-mode backup is achieved via SQLite's `VACUUM INTO` command, which produces an atomic, consistent snapshot even while WAL mode is active.

**Primary recommendation:** Scaffold with `npm create tauri-app@latest`, register all three pragmas in a `initDb()` helper called at app startup, put all table DDL in a single Migration v1, and implement backup as a Tauri custom Rust command that calls `VACUUM INTO` then manages the 10-file rotation via `std::fs`.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| DB initialization + pragmas | Rust backend (startup command) | Frontend (Database.load hook) | Pragmas must run on the same connection that opens the pool; Rust owns the pool via plugin |
| Schema migrations | Rust backend (plugin migration builder) | — | `tauri_plugin_sql::Builder::add_migrations()` runs on startup before frontend connects |
| First-launch detection | Frontend (React) | — | Check `settings` table for `setup_complete` key after DB load; simple TS query |
| Backup execution | Rust backend (custom command) | Frontend (trigger) | `VACUUM INTO` is a SQLite operation; Rust can also manage file rotation without plugin-fs scope issues |
| Backup file rotation | Rust backend | — | File system ops on arbitrary user folder; easier to scope-whitelist in Rust |
| Settings CRUD | Frontend (React + plugin-sql) | — | Standard key-value reads/writes via `db.select` / `db.execute` |
| Folder picker dialog | Frontend (plugin-dialog) | — | `open({ directory: true })` is a frontend JS call |
| Setup wizard UI | Frontend (React + shadcn/ui) | — | Pure UI, reads/writes settings table |

---

## 1. Tauri v2 Scaffold

### Create Command

```bash
npm create tauri-app@latest taxy -- --template react-ts
cd taxy
```

This generates a project with Vite + React + TypeScript + Tauri v2. [VERIFIED: npm registry, create-tauri-app v4.6.2]

**Interactive prompts answers:**
- Project name: `taxy`
- Identifier: `nl.taxy.app`
- Frontend framework: React
- UI template: TypeScript

### `src-tauri/tauri.conf.json` — Key Settings

```json
{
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
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"]
  },
  "plugins": {
    "sql": {
      "preload": ["sqlite:taxy.db"]
    }
  }
}
```

> **`plugins.sql.preload`**: This is required to trigger migrations on startup before the frontend connects. [VERIFIED: tauri-plugin-sql v2 README, GitHub plugins-workspace]

### Recommended Directory Structure

```
taxy/
├── src/                          # React frontend
│   ├── components/
│   │   ├── ui/                   # shadcn/ui generated components
│   │   ├── layout/               # AppShell, Sidebar, etc.
│   │   ├── wizard/               # SetupWizard.tsx
│   │   └── settings/             # SettingsScreen.tsx
│   ├── lib/
│   │   ├── db.ts                 # Database.load() singleton + pragma init
│   │   ├── settings.ts           # getSetting / setSetting helpers
│   │   └── backup.ts             # triggerBackup() invoke wrapper
│   ├── hooks/
│   │   └── useSettings.ts        # React hook for settings state
│   ├── App.tsx                   # Root: wizard gate or main layout
│   └── main.tsx
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs                # Plugin registration, custom commands
│   │   ├── db.rs                 # Migration definitions (all DDL here)
│   │   └── backup.rs             # VACUUM INTO + file rotation command
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── capabilities/
│       └── default.json          # Permissions granted to the webview
├── package.json
└── vite.config.ts
```

### `src-tauri/Cargo.toml` — Minimum Dependencies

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
chrono      = "0.4"   # for backup timestamp formatting

[build-dependencies]
tauri-build = { version = "2", features = [] }
```

> **Crate versions verified:** tauri-plugin-sql 2.4.0, tauri-plugin-fs 2.5.1, tauri-plugin-single-instance 2.4.2 on crates.io [VERIFIED: crates.io API]

---

## 2. SQLite Plugin Setup

### Installation

```bash
# Frontend
npm install @tauri-apps/plugin-sql@^2      # 2.4.0 on npm [VERIFIED: npm registry]
npm install @tauri-apps/plugin-fs@^2       # 2.5.1
npm install @tauri-apps/plugin-dialog@^2   # 2.7.1

# Rust — handled in Cargo.toml above
```

### Rust-Side Registration (`src-tauri/src/lib.rs`)

```rust
use tauri_plugin_sql::{Builder as SqlBuilder, Migration, MigrationKind};

mod db;      // migration definitions
mod backup;  // backup command

pub fn run() {
    tauri::Builder::default()
        // Single instance MUST be first
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // Focus existing window when a second launch is attempted
            let _ = app.get_webview_window("main")
                .map(|w| { let _ = w.set_focus(); });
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

### Migration Definitions (`src-tauri/src/db.rs`)

```rust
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

> **How migrations work:** The plugin tracks applied migrations in a `_sqlx_migrations` table (sqlx standard). `version` must be unique and incrementing. Each migration is a single SQL string — multiple statements separated by `;` are fine. [VERIFIED: tauri-plugin-sql v2 lib.rs source, plugins-workspace GitHub]

> **WAL pragma cannot be in a migration:** sqlx wraps migrations in BEGIN/COMMIT. `PRAGMA journal_mode = WAL` cannot execute inside an active SQLite transaction — it will silently no-op or error. Run `journal_mode` and `synchronous` pragmas AFTER `Database.load()` instead.

### Connection String Format (v2)

```
sqlite:taxy.db
```

The path is **relative to `app_config_dir()`** — the plugin resolves it automatically. [VERIFIED: tauri-plugin-sql v2 wrapper.rs source]

> ⚠️ **D-06 vs plugin behavior:** D-06 specifies `appDataDir`, but the plugin uses `app_config_dir()`. On **Windows** and **macOS** these resolve to the identical path (`%APPDATA%\nl.taxy.app\` and `~/Library/Application Support/nl.taxy.app/`). On Linux, `app_config_dir` → `~/.config/nl.taxy.app/` and `app_data_dir` → `~/.local/share/nl.taxy.app/`. Since the primary targets are Windows and macOS, D-06 is effectively satisfied. No workaround needed — accept plugin's `app_config_dir()` as canonical.

### Pragma Enforcement Pattern (D-05)

The plugin provides **no built-in per-connection pragma hook**. The pool is created via `Pool::connect()` with default options. [VERIFIED: plugins-workspace wrapper.rs source]

**Solution — run pragmas immediately after `Database.load()`:**

```typescript
// src/lib/db.ts
import Database from '@tauri-apps/plugin-sql';

let _db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (_db) return _db;
  
  _db = await Database.load('sqlite:taxy.db');
  
  // D-05: Enforce all three pragmas on every (re-)connect.
  // journal_mode and synchronous persist to the DB file header after first set.
  // foreign_keys does NOT persist — must be set per connection.
  await _db.execute('PRAGMA journal_mode = WAL');
  await _db.execute('PRAGMA synchronous = NORMAL');
  await _db.execute('PRAGMA foreign_keys = ON');
  
  return _db;
}
```

> **Why this is safe:** plugin-sql uses a sqlx connection pool. SQLite pools for a single-file DB typically maintain 1 connection (max_connections defaults to (cpu_count) but SQLite serializes writes). Once `journal_mode = WAL` is set, it persists in the DB header across restarts. `foreign_keys = ON` must be re-set on each `Database.load()` call — this pattern covers that.

> **Belt-and-suspenders:** Also expose a `initialize_db` Tauri command that gets the pool and executes pragmas on each connection via `pool.execute()`. This can be added if tests reveal FK violations despite the frontend call.

---

## 3. Schema DDL

**Create `src-tauri/migrations/001_initial_schema.sql`:**

```sql
-- ─────────────────────────────────────────────────────────────────────────────
-- Taxy v1 — Initial Schema
-- Phase 1 creates ALL tables. Later phases populate them.
-- Money columns: INTEGER (eurocents) throughout. REAL/FLOAT/NUMERIC: FORBIDDEN.
-- ─────────────────────────────────────────────────────────────────────────────

-- App settings (key-value store; D-10)
-- Seeded on first launch by setup wizard.
CREATE TABLE IF NOT EXISTS settings (
    key     TEXT PRIMARY KEY NOT NULL,
    value   TEXT
);
-- Keys used in Phase 1:
--   setup_complete    TEXT  '1' once wizard is finished
--   bedrijfsnaam      TEXT  company name
--   btw_nummer        TEXT  OB/RSIN number (format NLxxxxxxxxx B01)
--   kor_enabled       TEXT  '0' or '1'
--   backup_folder     TEXT  absolute path to backup directory
--   schema_version    TEXT  '1' (for future migration reference)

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
-- Journal Entries (dagboek)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
    id              INTEGER PRIMARY KEY,
    date            TEXT    NOT NULL,   -- ISO-8601 YYYY-MM-DD
    description     TEXT    NOT NULL,
    reference       TEXT,               -- factuur- of betalingskenmerk
    is_deleted      INTEGER NOT NULL DEFAULT 0
                    CHECK (is_deleted IN (0, 1)),  -- soft delete
    created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date      ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_is_deleted ON transactions(is_deleted);

-- ─────────────────────────────────────────────────────────────────────────────
-- Splits (double-entry legs; every transaction has ≥ 2 splits, SUM = 0)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS splits (
    id              INTEGER PRIMARY KEY,
    transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id      INTEGER NOT NULL REFERENCES accounts(id),
    -- Signed eurocents: positive = debit, negative = credit
    -- SUM(amount_cents) per transaction_id MUST = 0
    amount_cents    INTEGER NOT NULL,
    memo            TEXT,
    btw_code        TEXT
                    CHECK (btw_code IN (
                        'HOOG_VERK_21',   -- 21% omzet (rubriek 1a)
                        'LAAG_VERK_9',    -- 9% omzet (rubriek 1b)
                        'GEEN_VERK_0',    -- 0%/vrijgesteld (rubriek 1e)
                        'HOOG_INK_21',    -- 21% inkoop/voorbelasting (rubriek 5b)
                        'LAAG_INK_9',     -- 9% inkoop/voorbelasting (rubriek 5b)
                        'GEEN',           -- no BTW
                        NULL
                    ))
);

CREATE INDEX IF NOT EXISTS idx_splits_transaction ON splits(transaction_id);
CREATE INDEX IF NOT EXISTS idx_splits_account     ON splits(account_id);
CREATE INDEX IF NOT EXISTS idx_splits_btw_code    ON splits(btw_code);

-- ─────────────────────────────────────────────────────────────────────────────
-- BTW Periods (quarterly; Phase 5 writes aggregate values)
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
    -- Calculated totals
    r5a_subtotaal       INTEGER,
    r5c_subtotaal       INTEGER,
    r5f_totaal          INTEGER,
    -- State
    status              TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'final', 'submitted')),
    locked_at           TEXT,
    submitted_at        TEXT,
    digipoort_ref       TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_btw_periods_year_quarter ON btw_periods(year, quarter);

-- ─────────────────────────────────────────────────────────────────────────────
-- Import Batches (audit log for e-boekhouden imports; Phase 6)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS import_batches (
    id              INTEGER PRIMARY KEY,
    imported_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    source_file     TEXT    NOT NULL,
    row_count       INTEGER NOT NULL
                    CHECK (row_count >= 0),
    transaction_ids TEXT    NOT NULL   -- JSON array of created transaction IDs
);
```

> **INTEGER enforcement note:** SQLite uses type affinity. Declaring a column `INTEGER` is sufficient to store integers, but SQLite will NOT reject a text value inserted into an INTEGER column. The schema above does not add CHECK constraints for numeric ranges on money columns because: (a) amounts can be negative (credits), (b) range validation belongs in the application layer. The critical protection is that the TypeScript layer always converts euro amounts via `Math.round(euros * 100)` before inserting. [ASSUMED — CHECK constraint approach; application-layer enforcement is the practical norm]

---

## 4. First-Launch Detection

### Recommended Approach: Settings Table Check

```typescript
// src/App.tsx — simplified
import { getDb } from './lib/db';

type Setting = { value: string | null };

export default function App() {
  const [isSetup, setIsSetup] = useState<boolean | null>(null);

  useEffect(() => {
    async function checkSetup() {
      const db = await getDb();
      const rows = await db.select<Setting[]>(
        "SELECT value FROM settings WHERE key = 'setup_complete'"
      );
      setIsSetup(rows.length > 0 && rows[0].value === '1');
    }
    checkSetup();
  }, []);

  if (isSetup === null) return <SplashScreen />;
  if (!isSetup) return <SetupWizard onComplete={() => setIsSetup(true)} />;
  return <MainLayout />;
}
```

**Why settings table (not file-exists check):**
- DB file always exists after `Database.load()` — checking file existence tells you nothing about wizard completion
- `setup_complete` key is set atomically in the same transaction that saves wizard data
- Works correctly if the user quits mid-wizard — the key won't be set, so wizard re-shows

**Wizard save logic:**

```typescript
async function completeWizard(data: WizardFormData) {
  const db = await getDb();
  const settings = [
    ['bedrijfsnaam', data.bedrijfsnaam],
    ['btw_nummer', data.btwNummer],
    ['kor_enabled', data.korEnabled ? '1' : '0'],
    ['backup_folder', data.backupFolder],
    ['schema_version', '1'],
    ['setup_complete', '1'],  // LAST — marks completion atomically
  ];
  for (const [key, value] of settings) {
    await db.execute(
      'INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)',
      [key, value]
    );
  }
}
```

---

## 5. Backup Implementation

### Safe Backup with WAL Mode: `VACUUM INTO`

**`VACUUM INTO 'path'`** is the correct approach for WAL-mode SQLite backup. [VERIFIED: SQLite official docs — https://www.sqlite.org/lang_vacuum.html]

- Creates a full, consistent, defragmented copy atomically
- Works while WAL mode is active (reads from the WAL checkpoint state)
- Does NOT require stopping writes or closing the DB
- The resulting backup file is NOT in WAL mode (it's a clean rollback-journal DB)
- No external tools or file copying needed

> ⚠️ **Do NOT use `fs.copyFile()` for a live WAL-mode database.** A file copy can race with WAL writes and produce a corrupt backup. `VACUUM INTO` is the only safe approach.

### Backup Command (`src-tauri/src/backup.rs`)

```rust
use std::fs;
use std::path::{Path, PathBuf};
use chrono::Local;
use tauri::{command, AppHandle, Manager};

/// Called from frontend on every app launch (and on "backup now" button).
/// Returns the path of the newly created backup file.
#[command]
pub async fn create_backup(
    app: AppHandle,
    backup_folder: String,
) -> Result<String, String> {
    // Ensure backup directory exists
    let backup_dir = PathBuf::from(&backup_folder);
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Cannot create backup directory: {e}"))?;

    // Generate timestamped filename
    let timestamp = Local::now().format("%Y%m%d_%H%M%S");
    let backup_filename = format!("taxy-backup-{timestamp}.db");
    let backup_path = backup_dir.join(&backup_filename);

    // Get the DB pool from app state and run VACUUM INTO
    let db_instances = app.state::<tauri_plugin_sql::DbInstances>();
    let instances = db_instances.0.read().await;
    let pool = instances
        .get("sqlite:taxy.db")
        .ok_or("Database not loaded")?;

    let backup_path_str = backup_path
        .to_str()
        .ok_or("Invalid backup path encoding")?;

    // VACUUM INTO is WAL-safe and atomic
    match pool {
        tauri_plugin_sql::DbPool::Sqlite(sqlite_pool) => {
            sqlx::query(&format!("VACUUM INTO '{backup_path_str}'"))
                .execute(sqlite_pool)
                .await
                .map_err(|e| format!("VACUUM INTO failed: {e}"))?;
        }
        _ => return Err("Expected SQLite pool".to_string()),
    }

    // Rotate: keep only last 10 backups
    rotate_backups(&backup_dir, 10)?;

    Ok(backup_path.to_string_lossy().to_string())
}

fn rotate_backups(backup_dir: &Path, keep: usize) -> Result<(), String> {
    let mut backups: Vec<PathBuf> = fs::read_dir(backup_dir)
        .map_err(|e| format!("Cannot read backup dir: {e}"))?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with("taxy-backup-") && n.ends_with(".db"))
                .unwrap_or(false)
        })
        .collect();

    // Sort by name (timestamp is ISO-sortable)
    backups.sort();

    // Delete oldest beyond `keep` limit
    while backups.len() > keep {
        let oldest = backups.remove(0);
        fs::remove_file(&oldest)
            .map_err(|e| format!("Cannot delete old backup {:?}: {e}", oldest))?;
    }

    Ok(())
}

/// Returns the platform AppData path for use as the default backup folder
#[command]
pub fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| format!("{e}"))
}
```

> **Note:** The `DbInstances` state and `DbPool` are exported from `tauri_plugin_sql` as public types. Access to the pool from a custom command is supported via `app.state::<tauri_plugin_sql::DbInstances>()`. [VERIFIED: tauri-plugin-sql lib.rs — `pub use wrapper::DbPool;` and `pub struct DbInstances`]

### Frontend Backup Trigger

```typescript
// src/lib/backup.ts
import { invoke } from '@tauri-apps/api/core';
import { getSetting } from './settings';

export async function runLaunchBackup(): Promise<void> {
  const backupFolder = await getSetting('backup_folder');
  if (!backupFolder) return; // setup not complete yet
  
  await invoke<string>('create_backup', { backupFolder });
}

export async function runManualBackup(): Promise<string> {
  const backupFolder = await getSetting('backup_folder');
  if (!backupFolder) throw new Error('Backup folder not configured');
  
  return invoke<string>('create_backup', { backupFolder });
}
```

```typescript
// src/main.tsx — call backup on launch
import { runLaunchBackup } from './lib/backup';

runLaunchBackup().catch(console.error); // non-blocking
```

### Backup File Naming Convention

```
taxy-backup-YYYYMMDD_HHMMSS.db
```

Examples:
- `taxy-backup-20261231_093045.db`
- `taxy-backup-20270101_083000.db`

ISO-8601-like format ensures lexicographic sort = chronological sort (no date parsing needed for rotation).

---

## 6. Settings Screen

### shadcn/ui Components

```bash
npx shadcn@latest init
# Select: TypeScript, Vite, CSS variables, default theme
```

Components needed for wizard + settings:

```bash
npx shadcn@latest add form input label checkbox button card separator toast
```

| Component | Use |
|-----------|-----|
| `Form` + `useForm` (react-hook-form) | Wizard and settings form wrapper |
| `Input` | bedrijfsnaam, BTW-nummer text fields |
| `Checkbox` | KOR flag |
| `Button` | Save, "Backup Now", folder picker trigger |
| `Card` | Wizard container, settings section containers |
| `Separator` | Visual grouping in settings |
| `Toast` | Success/error feedback |

### Folder Picker (native dialog)

```typescript
// src/components/settings/FolderPickerField.tsx
import { open } from '@tauri-apps/plugin-dialog';

async function pickFolder(currentPath: string): Promise<string | null> {
  const selected = await open({
    directory: true,           // directory picker, not file picker
    multiple: false,
    defaultPath: currentPath,  // pre-open at current backup folder
    title: 'Kies back-upmap',
  });
  return selected as string | null;
}
```

### State Management

**Use `useState` + direct DB calls — no React Query, no Zustand for Phase 1.**

Rationale: Settings are read once on mount, written on form submit. No async server state, no cache invalidation needed. React Query is explicitly excluded in STACK.md for this project.

```typescript
// src/hooks/useSettings.ts
import { useState, useEffect } from 'react';
import { getDb } from '../lib/db';

type Settings = {
  bedrijfsnaam: string;
  btwNummer: string;
  korEnabled: boolean;
  backupFolder: string;
};

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  
  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  return { settings, saveSettings };
}

async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select<{ key: string; value: string }[]>(
    'SELECT key, value FROM settings'
  );
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    bedrijfsnaam: map['bedrijfsnaam'] ?? '',
    btwNummer: map['btw_nummer'] ?? '',
    korEnabled: map['kor_enabled'] === '1',
    backupFolder: map['backup_folder'] ?? '',
  };
}

async function saveSettings(data: Settings): Promise<void> {
  const db = await getDb();
  const entries: [string, string][] = [
    ['bedrijfsnaam', data.bedrijfsnaam],
    ['btw_nummer', data.btwNummer],
    ['kor_enabled', data.korEnabled ? '1' : '0'],
    ['backup_folder', data.backupFolder],
  ];
  for (const [key, value] of entries) {
    await db.execute(
      'INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)',
      [key, value]
    );
  }
}
```

---

## 7. Permissions & Capabilities

### `src-tauri/capabilities/default.json`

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

> **`fs:scope-app-recursive`** allows recursive read/write inside the app-specific dirs (AppData/AppSupport). For the backup folder in an arbitrary user-chosen location, file operations are handled from the **Rust command** (`create_backup`) — Rust `std::fs` bypasses the plugin-fs scope restrictions entirely. The frontend never touches arbitrary paths directly.

> **`dialog:allow-open`** enables the native folder picker (`open({ directory: true })`). No additional scope needed — dialog permissions are about what dialogs can appear, not where files end up. [VERIFIED: plugins-workspace dialog/permissions/default.toml]

### Why Rust for Backup (not plugin-fs)

`plugin-fs` requires the target path to be in a declared `scope`. A user-chosen arbitrary backup folder cannot be statically declared in capabilities JSON. Two options:
1. Dynamically add scope at runtime (complex, unstable API in v2)
2. **Use Rust `std::fs` in a custom command** — Rust has unrestricted file access; no scope needed

**Recommendation:** Option 2. The `create_backup` Rust command handles all file I/O for backup.

---

## 8. Open Questions

### Q1: Pool Connection Count for `PRAGMA foreign_keys`

**What we know:** The plugin uses `Pool::connect()` with default pool options. SQLite sqlx pools may maintain multiple connections (default max is typically 5 or cpu_count).

**What's unclear:** If the pool creates >1 connection, `PRAGMA foreign_keys = ON` set on connection 0 may not be active on connection 1.

**Recommendation:** Accept the risk for Phase 1 — WAL mode is single-writer by design, and FK violations are caught at the application layer for Phase 1's limited schema. For Phase 2, consider a Tauri command that wraps writes and explicitly enforces FK checks in Rust.

**Mitigation:** After Phase 2 (when FK relationships exist), add a startup verification: `PRAGMA foreign_key_check;` — returns rows only if FK violations exist in stored data.

### Q2: `DbInstances` Public API Stability

**What we know:** `tauri_plugin_sql::DbInstances` and `tauri_plugin_sql::DbPool` are marked `pub` in the v2 source.

**What's unclear:** Whether this is a guaranteed stable public API or an implementation detail that might be restricted in future minor versions.

**Recommendation:** Wrap the VACUUM INTO call in the custom backup command as shown. If the API changes, fall back to running `VACUUM INTO` via `db.execute()` from the frontend (plugin-sql execute supports VACUUM INTO as a SQL statement — it just returns rows_affected=0).

**Alternative backup approach (simpler, no pool access needed):**

```typescript
// Frontend alternative — no Rust pool access required
const db = await getDb();
await db.execute(`VACUUM INTO '${backupPath}'`);
```

This works because `db.execute()` can run any SQL including VACUUM INTO. The file rotation still needs a Rust command or plugin-fs scope. Recommend the hybrid: VACUUM INTO from TS, rotation from Rust.

### Q3: Migration SQL Multi-Statement Handling

**What we know:** The migration `sql` field is a `&'static str`. sqlx runs migrations by splitting on `;` and executing each statement.

**What's unclear:** Whether sqlx SQLite handles all SQLite statement types (CREATE INDEX, CREATE UNIQUE INDEX, CHECK constraints) correctly when semicolon-splitting.

**Recommendation:** Test migration on first launch in dev. If any DDL fails, split into multiple `Migration` entries (one per table). The version numbers just need to be monotonically increasing.

### Q4: Wizard Default Backup Folder

The wizard should pre-fill the backup folder with the platform AppData path. This path is retrieved via the `get_app_data_dir` Tauri command (implemented in backup.rs above). Call this on wizard mount:

```typescript
const defaultBackupFolder = await invoke<string>('get_app_data_dir');
```

---

## 9. Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest (bundled with Vite; no separate install for unit tests) |
| Config file | `vite.config.ts` (add `test` block) |
| Quick run command | `npm run test` |
| Rust tests | `cargo test` in `src-tauri/` |
| E2E | Manual QA checklist (no WebDriver setup needed for Phase 1) |

### Phase 1 Requirements → Test Map

| Req | Behavior | Test Type | Command |
|-----|----------|-----------|---------|
| DATA-01 | Backup file created on launch | Manual QA | Launch app, check backup dir |
| DATA-01 | Last 10 retained, older deleted | Unit (Rust) | `cargo test -- test_rotate_backups` |
| D-04 | No REAL/FLOAT in schema | Schema lint | `grep -E "REAL\|FLOAT\|NUMERIC" migrations/001_initial_schema.sql` → expect 0 matches |
| D-05 | Pragmas active after load | Unit (TS) | Mock DB.load, verify execute called 3x |
| D-10 | Settings round-trip | Unit (TS) | Insert → select → assert equality |
| D-07 | Backup naming format | Unit (Rust) | Assert filename matches `taxy-backup-\d{8}_\d{6}\.db` |

### Wave 0 Test Gaps (must create before implementation)

- [ ] `src-tauri/src/backup.rs` — `test_rotate_backups` unit test
- [ ] `src/lib/__tests__/db.test.ts` — pragma enforcement test (mock Database)
- [ ] `src/lib/__tests__/settings.test.ts` — getSetting/setSetting round-trip
- [ ] Schema SQL lint script in `package.json` scripts

### Manual QA Checklist (Phase 1 Gate)

Before marking DATA-01 done:
1. Fresh install: wizard appears on first launch ✓
2. Fill wizard, save: main layout appears on next launch (no wizard) ✓
3. Check `app_config_dir/taxy.db` exists and opens in DB Browser for SQLite ✓
4. Run `PRAGMA foreign_keys;` → returns `1` ✓
5. Run `PRAGMA journal_mode;` → returns `wal` ✓
6. Check backup folder: `taxy-backup-YYYYMMDD_HHMMSS.db` exists ✓
7. Launch 11 times: only 10 backups retained ✓
8. Settings screen: change bedrijfsnaam, restart, verify it persists ✓
9. "Backup now" button creates a new file ✓
10. Folder picker opens native OS dialog ✓

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | SQLite pool in plugin-sql maintains ≤ 1 active connection in practice for a single-file desktop DB | §2 (pragma enforcement) | FK violations could go undetected on additional pool connections |
| A2 | `tauri_plugin_sql::DbInstances` / `DbPool` public API will remain stable in v2.x | §5 (backup Rust command) | Must fall back to frontend `db.execute("VACUUM INTO ...")` |
| A3 | sqlx handles multi-statement migration SQL correctly for all SQLite DDL used | §3 (schema DDL) | May need to split schema into multiple Migration entries |
| A4 | Application-layer enforcement of eurocent integers is sufficient (no CHECK constraint needed) | §3 (schema DDL) | Incorrect values could be stored if TypeScript layer has a bug |
| A5 | `open({ directory: true })` from plugin-dialog returns an absolute path string usable directly in VACUUM INTO | §6 (folder picker) | May need path normalization on Windows (backslash vs. forward slash) |

---

## Sources

### Primary (HIGH confidence — verified via source code or official docs)
- `tauri-plugin-sql v2` — `lib.rs`, `wrapper.rs` source on GitHub (plugins-workspace refs/heads/v2)
- `tauri-plugin-fs v2` — README, `guest-js/index.ts` source
- `tauri-plugin-dialog v2` — README, `guest-js/index.ts`, `permissions/default.toml`
- `tauri-plugin-single-instance v2` — plugins-workspace README
- SQLite official docs — `VACUUM INTO` documentation (https://www.sqlite.org/lang_vacuum.html)
- `.planning/research/ARCHITECTURE.md` — schema DDL and data model (pre-verified)
- `.planning/research/STACK.md` — stack decisions (pre-verified)
- `.planning/research/PITFALLS.md` — INTEGER money, WAL mode, single-instance

### Secondary (MEDIUM confidence)
- npm registry — package versions for `@tauri-apps/plugin-sql` (2.4.0), `@tauri-apps/plugin-fs` (2.5.1), `@tauri-apps/plugin-dialog` (2.7.1)
- crates.io API — `tauri-plugin-single-instance` 2.4.2, `tauri-plugin-sql` 2.4.0

---

## Metadata

**Confidence breakdown:**
- Scaffold & plugin setup: HIGH — verified against GitHub source
- Pragma enforcement pattern: HIGH (mechanism) / MEDIUM (pool-size assumption)
- Schema DDL: HIGH — verified against ARCHITECTURE.md
- Backup via VACUUM INTO: HIGH — SQLite official docs
- Capabilities/permissions: HIGH — verified against plugin permission TOMLs
- Rust custom command pool access: MEDIUM — public API stability not guaranteed

**Research date:** 2026-05-02  
**Valid until:** 2026-08-01 (Tauri v2 plugins move fast; re-check plugin versions before implementation)
