# P2 Summary: Backup Rust Command

**Status:** Complete
**Commits:**
- `52cfec2` — feat(backup): implement VACUUM INTO backup command with rotation
- `707bf03` — feat(backup): add TypeScript wrapper for backup Rust commands
- `f551829` — feat(backup): wire runLaunchBackup at app startup in main.tsx

## What Was Built

Replaced the `backup.rs` placeholder with a full Rust implementation using `rusqlite`
(bundled feature) to run `VACUUM INTO` — the only WAL-safe way to snapshot a live SQLite
database. Implements timestamped backup filenames (`taxy-backup-YYYYMMDD_HHMMSS.db`),
automatic rotation keeping the last 10 backups, and the `get_app_data_dir` command so the
frontend can pre-fill the backup folder field. A TypeScript wrapper module was created and
hooked into `main.tsx` so a launch backup runs (non-fatally) whenever setup is complete.

## Key Files

| File | Action | Description |
|------|--------|-------------|
| `src-tauri/src/backup.rs` | Modified | Full VACUUM INTO + rotation implementation |
| `src-tauri/Cargo.toml` | Modified | Added `rusqlite = { version = "0.31", features = ["bundled"] }` |
| `src-tauri/Cargo.lock` | Modified | Lock file updated for rusqlite |
| `src/lib/backup.ts` | Created | TS wrapper: createBackup, getAppDataDir, runLaunchBackup, runManualBackup |
| `src/main.tsx` | Modified | Async startApp() calls runLaunchBackup if setup_complete = '1' |

## Verification

- **cargo check:** ✅ pass (`Finished dev profile` — no errors, no warnings)
- **VACUUM INTO used:** ✅ yes — `conn.execute_batch(&format!("VACUUM INTO '{}'", dest_escaped))`
- **WAL-safe approach:** ✅ yes — fresh rusqlite connection, not fs.copyFile
- **Rotation logic:** ✅ yes — keeps last 10, sorts lexicographically by filename
- **SQL injection mitigation:** ✅ single-quotes escaped via `.replace('\'', "''")`
- **Startup backup wired:** ✅ yes — `startApp()` async IIFE in main.tsx
- **Non-fatal errors:** ✅ yes — `runLaunchBackup` catches and warns, app always mounts

## Notes / Deviations

- **rusqlite vs tauri_plugin_sql::DbInstances:** `DbInstances` is not public in
  `tauri-plugin-sql v2`, so as planned in the fallback path, `rusqlite` with the
  `bundled` feature was added to Cargo.toml. This bundles SQLite statically and avoids
  any system sqlite3 dependency — consistent across macOS, Windows, Linux.
- **package-lock.json / package.json:** These appeared modified in `git status` but were
  pre-existing changes from P1; they were not staged or committed in this plan.
- **No `src-tauri/src/lib.rs` changes needed:** `backup::create_backup` and
  `backup::get_app_data_dir` were already registered in the invoke_handler from P1.
