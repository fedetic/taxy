# P1 Summary: Project Scaffold & Database Layer

**Status:** Complete
**Commits:**
- `5348f91` — feat(scaffold): initialize Tauri v2 + React + TypeScript + Vite project
- `e2ac420` — feat(config): configure Tauri capabilities, Vite, and Tailwind v4
- `a25c217` — feat(db): add SQLite schema, migrations, getDb singleton, settings helpers

## What Was Built

Scaffolded the complete Tauri v2 + React + TypeScript + Vite project from scratch using `create-tauri-app@4.6.2`. All frontend dependencies (plugin-sql, plugin-fs, plugin-dialog, react-router-dom@7, react-hook-form@7, zod@4, decimal.js@10, tailwindcss@4) were installed. The full 8-table SQLite schema was created covering all phases, along with the `getDb()` singleton that enforces the three required PRAGMAs on every connection, and thin `settings` key-value helpers.

## Key Files Created

- `src-tauri/Cargo.toml` — updated to taxy package with all Rust crates
- `src-tauri/tauri.conf.json` — Taxy branding, 1200×800 window, sql preload
- `src-tauri/capabilities/default.json` — sql, fs (with scopes), dialog permissions
- `src-tauri/migrations/001_initial_schema.sql` — full 8-table schema (INTEGER money only)
- `src-tauri/src/db.rs` — migration definitions
- `src-tauri/src/backup.rs` — placeholder for P2
- `src-tauri/src/lib.rs` — full plugin registration (single-instance, fs, dialog, sql)
- `src-tauri/src/main.rs` — updated lib reference to taxy_lib
- `vite.config.ts` — @tailwindcss/vite plugin + @ alias
- `src/index.css` — Tailwind v4 import
- `src/main.tsx` — imports index.css
- `src/lib/db.ts` — getDb() singleton with 3 PRAGMAs (WAL, synchronous=NORMAL, FK=ON)
- `src/lib/settings.ts` — getSetting, setSetting, getAllSettings, setSettings
- `package.json` + `package-lock.json` — all frontend deps
- Directory structure: src/components/{ui,layout,wizard,settings}, src/hooks, src/lib

## Verification Results

- **cargo check:** PASS (Finished dev profile, 0 errors)
- **Schema lint (REAL/FLOAT/NUMERIC in SQL statements):** CLEAN — matches only in SQL comment line, no actual column definitions use forbidden types
- **All 8 tables present:** YES — settings, accounts, fiscal_years, transactions, splits, invoices, btw_periods, import_batches
- **src/lib/db.ts PRAGMA calls:** YES — journal_mode=WAL, synchronous=NORMAL, foreign_keys=ON
- **src/lib/settings.ts exports:** YES — getSetting, setSetting, getAllSettings, setSettings
- **npm run build:** PASS (built in 643ms, CSS warnings are benign Tailwind v4 output)

## Notes

### Deviations

**[Rule 1 - Bug] Fixed missing `tauri::Manager` import**
- **Found during:** Task 3
- **Issue:** `lib.rs` called `app.get_webview_window("main")` but `Manager` trait was not imported, causing `no method named 'get_webview_window'` error
- **Fix:** Added `use tauri::Manager;` to `src-tauri/src/lib.rs`
- **Files modified:** `src-tauri/src/lib.rs`

**[Rule 1 - Bug] Fixed stale lib crate name in `main.rs`**
- **Found during:** Task 3
- **Issue:** Scaffold generated `taxy_scaffold_lib::run()` in `main.rs` but Cargo.toml was updated to use `taxy_lib` as the lib name
- **Fix:** Updated `main.rs` to call `taxy_lib::run()`
- **Files modified:** `src-tauri/src/main.rs`

**Rust installation required**
- Rust was not pre-installed on the machine; installed via `rustup` (stable, aarch64-apple-darwin) before executing scaffold commands

**Scaffold name mismatch**
- The scaffolded project used name `taxy-scaffold` in `package.json`; the Cargo.toml was replaced with the plan's exact content (`name = "taxy"`, `name = "taxy_lib"`)

## Self-Check

- [x] `src-tauri/migrations/001_initial_schema.sql` — FOUND
- [x] `src-tauri/src/db.rs` — FOUND  
- [x] `src-tauri/src/backup.rs` — FOUND
- [x] `src-tauri/src/lib.rs` — FOUND
- [x] `src/lib/db.ts` — FOUND
- [x] `src/lib/settings.ts` — FOUND
- [x] Commit `5348f91` — FOUND (scaffold)
- [x] Commit `e2ac420` — FOUND (config)
- [x] Commit `a25c217` — FOUND (db)
- [x] `cargo check` — PASS
- [x] Schema lint — CLEAN

## Self-Check: PASSED
