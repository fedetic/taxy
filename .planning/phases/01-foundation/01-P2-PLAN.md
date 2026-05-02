# Plan: Backup Rust Command

**Phase:** 1 — Foundation  
**Plan ID:** P2  
**Wave:** 2  
**Depends on:** P1

---

## Goal

Implement the `create_backup` Tauri Rust command that uses `VACUUM INTO` for crash-safe WAL-mode backups, manages 10-file rotation, and expose a TypeScript `backup.ts` wrapper that triggers the backup automatically on every app launch (after setup is complete).

## Context

`VACUUM INTO 'path'` is the **only** safe backup method for a WAL-mode SQLite database. File-copying (`fs.copyFile`) is forbidden — it can race with WAL writes and produce a corrupt backup. The Rust command handles all file system operations for the backup folder because the backup folder is an arbitrary user-chosen path that cannot be declared in the static plugin-fs capabilities scope. The frontend never touches this path directly.

The startup backup call must be non-blocking (fire-and-forget). If setup has not been completed yet (no `backup_folder` setting), the backup is silently skipped.

## Prerequisites

- [ ] P1 is complete: `src-tauri/src/lib.rs`, `src/lib/db.ts`, and `src/lib/settings.ts` exist
- [ ] `src-tauri/src/backup.rs` exists (the placeholder from P1) — this plan replaces it

---

## Tasks

### Task 1: Implement the Backup Rust Command

**Files:** `src-tauri/src/backup.rs`

**Action:**

Replace the placeholder `src-tauri/src/backup.rs` entirely with the following:

```rust
// src-tauri/src/backup.rs
//
// Provides two Tauri commands:
//   - create_backup(backup_folder): WAL-safe backup via VACUUM INTO + 10-file rotation
//   - get_app_data_dir():           Returns the platform AppData/AppSupport path for default backup folder
//
// Why Rust (not frontend plugin-fs):
//   The backup folder is a user-chosen arbitrary path. plugin-fs requires static scope
//   declarations in capabilities JSON — impossible for runtime user paths.
//   Rust std::fs has unrestricted file system access.

use std::fs;
use std::path::{Path, PathBuf};
use chrono::Local;
use tauri::{command, AppHandle, Manager};

/// Create a backup of the active SQLite database.
///
/// Uses VACUUM INTO for WAL-safe atomic backup.
/// Manages rotation: keeps only the last `BACKUP_KEEP` snapshots.
///
/// D-07: one backup per app launch; last 10 retained; older deleted automatically.
/// D-08: backup folder is user-configurable (the `backup_folder` argument).
///
/// Returns the absolute path of the newly created backup file.
#[command]
pub async fn create_backup(
    app: AppHandle,
    backup_folder: String,
) -> Result<String, String> {
    const BACKUP_KEEP: usize = 10;

    // 1. Resolve and create the backup directory
    let backup_dir = PathBuf::from(&backup_folder);
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Cannot create backup directory '{}': {e}", backup_dir.display()))?;

    // 2. Generate a timestamped filename (lexicographic = chronological)
    //    Format: taxy-backup-YYYYMMDD_HHMMSS.db
    let timestamp = Local::now().format("%Y%m%d_%H%M%S");
    let backup_filename = format!("taxy-backup-{timestamp}.db");
    let backup_path = backup_dir.join(&backup_filename);

    // 3. Run VACUUM INTO via the plugin-sql pool
    //    VACUUM INTO is atomic and WAL-safe: it reads the current checkpoint state
    //    and writes a clean, compacted copy to the destination path.
    //    The resulting backup file is in rollback-journal mode (not WAL) — safe to copy.
    let backup_path_str = backup_path
        .to_str()
        .ok_or_else(|| "Backup path contains non-UTF-8 characters".to_string())?;

    // Access the plugin-sql DB pool from app state.
    // tauri_plugin_sql::DbInstances is a public type wrapping an RwLock<HashMap<String, DbPool>>.
    let db_instances = app.state::<tauri_plugin_sql::DbInstances>();
    let instances = db_instances.0.read().await;
    let pool = instances
        .get("sqlite:taxy.db")
        .ok_or_else(|| "Database 'sqlite:taxy.db' is not loaded".to_string())?;

    match pool {
        tauri_plugin_sql::DbPool::Sqlite(sqlite_pool) => {
            sqlx::query(&format!("VACUUM INTO '{backup_path_str}'"))
                .execute(sqlite_pool)
                .await
                .map_err(|e| format!("VACUUM INTO failed: {e}"))?;
        }
        _ => return Err("Expected an SQLite pool — other DB types are not supported".to_string()),
    }

    // 4. Rotate: delete oldest files if more than BACKUP_KEEP exist
    rotate_backups(&backup_dir, BACKUP_KEEP)?;

    Ok(backup_path.to_string_lossy().to_string())
}

/// Delete oldest taxy-backup-*.db files beyond the `keep` limit.
///
/// Files are sorted by filename (ISO timestamp in name → lexicographic = chronological).
/// The oldest (lowest sort order) are removed first.
fn rotate_backups(backup_dir: &Path, keep: usize) -> Result<(), String> {
    let mut backups: Vec<PathBuf> = fs::read_dir(backup_dir)
        .map_err(|e| format!("Cannot read backup directory '{}': {e}", backup_dir.display()))?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .map(|name| name.starts_with("taxy-backup-") && name.ends_with(".db"))
                .unwrap_or(false)
        })
        .collect();

    // Sort ascending by filename — oldest first
    backups.sort();

    // Remove oldest entries until we are within the limit
    while backups.len() > keep {
        let oldest = backups.remove(0);
        fs::remove_file(&oldest)
            .map_err(|e| format!("Cannot delete old backup '{}': {e}", oldest.display()))?;
    }

    Ok(())
}

/// Return the platform-native AppData/AppSupport directory path.
///
/// Used to pre-fill the default backup folder in the setup wizard (D-03).
/// On Windows:  C:\Users\<user>\AppData\Roaming\nl.taxy.app
/// On macOS:    /Users/<user>/Library/Application Support/nl.taxy.app
/// On Linux:    /home/<user>/.local/share/nl.taxy.app
#[command]
pub fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| format!("Could not resolve AppData directory: {e}"))
}

// ─────────────────────────────────────────────────────────────────────────────
// Unit Tests
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn make_fake_backup(dir: &Path, timestamp: &str) {
        let filename = format!("taxy-backup-{timestamp}.db");
        fs::write(dir.join(filename), b"fake").unwrap();
    }

    #[test]
    fn test_rotate_keeps_newest_10() {
        let tmp = TempDir::new().unwrap();
        let dir = tmp.path();

        // Create 13 fake backups with ascending timestamps
        for i in 1..=13u32 {
            make_fake_backup(dir, &format!("2026010{i}_120000"));
        }

        rotate_backups(dir, 10).unwrap();

        let remaining: Vec<_> = fs::read_dir(dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .collect();

        assert_eq!(remaining.len(), 10, "Should retain exactly 10 backups");
    }

    #[test]
    fn test_rotate_no_op_when_under_limit() {
        let tmp = TempDir::new().unwrap();
        let dir = tmp.path();

        for i in 1..=5u32 {
            make_fake_backup(dir, &format!("2026010{i}_120000"));
        }

        rotate_backups(dir, 10).unwrap();

        let remaining: Vec<_> = fs::read_dir(dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .collect();

        assert_eq!(remaining.len(), 5, "Should retain all 5 when under limit");
    }

    #[test]
    fn test_rotate_ignores_non_backup_files() {
        let tmp = TempDir::new().unwrap();
        let dir = tmp.path();

        // 12 real backup files
        for i in 1..=12u32 {
            make_fake_backup(dir, &format!("2026010{i}_120000"));
        }
        // 2 unrelated files that must NOT be deleted
        fs::write(dir.join("README.txt"), b"keep").unwrap();
        fs::write(dir.join("other.sqlite"), b"keep").unwrap();

        rotate_backups(dir, 10).unwrap();

        assert!(dir.join("README.txt").exists(), "README.txt must not be deleted");
        assert!(dir.join("other.sqlite").exists(), "other.sqlite must not be deleted");

        let backup_count = fs::read_dir(dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| {
                e.file_name()
                    .to_str()
                    .map(|n| n.starts_with("taxy-backup-"))
                    .unwrap_or(false)
            })
            .count();

        assert_eq!(backup_count, 10, "Exactly 10 backup files should remain");
    }
}
```

> **Dependency note:** The unit tests use the `tempfile` crate. Add it to `src-tauri/Cargo.toml` under `[dev-dependencies]`:

```toml
[dev-dependencies]
tempfile = "3"
```

Run the Rust tests to confirm rotation logic is correct:

```bash
cd src-tauri && cargo test -- test_rotate && cd ..
```

All three tests must pass.

**Verify:** `cd src-tauri && cargo check && cd ..` exits 0. Three `test_rotate_*` tests pass.

---

### Task 2: TypeScript Backup Wrapper and Startup Trigger

**Files:**
- `src/lib/backup.ts`
- `src/main.tsx`

**Action:**

**Step 2a — Create `src/lib/backup.ts`:**

```typescript
// src/lib/backup.ts
//
// Frontend wrapper around the `create_backup` and `get_app_data_dir` Rust commands.
//
// D-07: one backup per app launch; triggered from main.tsx at startup.
// D-08: backup folder is read from the `backup_folder` settings key.

import { invoke } from '@tauri-apps/api/core';
import { getSetting } from './settings';

/**
 * Trigger the launch backup (called once at app startup, fire-and-forget).
 *
 * Silently skips if setup is not yet complete (no backup_folder configured).
 * Errors are logged to console but do NOT crash the app.
 */
export async function runLaunchBackup(): Promise<void> {
  const backupFolder = await getSetting('backup_folder');
  if (!backupFolder) {
    // Setup wizard has not been completed yet — skip backup silently.
    return;
  }

  const path = await invoke<string>('create_backup', { backupFolder });
  console.info(`[Taxy] Backup created: ${path}`);
}

/**
 * Manually trigger a backup (called by the "Nu backup maken" button in settings).
 *
 * Returns the path of the created backup file.
 * Throws if backup_folder is not configured or backup fails.
 */
export async function runManualBackup(): Promise<string> {
  const backupFolder = await getSetting('backup_folder');
  if (!backupFolder) {
    throw new Error('Backup-map is niet ingesteld. Sla de instellingen op en probeer opnieuw.');
  }

  return invoke<string>('create_backup', { backupFolder });
}

/**
 * Fetch the platform AppData/AppSupport path for use as the default backup folder.
 * Called by the setup wizard to pre-fill the backup folder field (D-03).
 */
export async function getDefaultBackupFolder(): Promise<string> {
  return invoke<string>('get_app_data_dir');
}
```

**Step 2b — Update `src/main.tsx` to trigger launch backup:**

Replace (or update) `src/main.tsx` with the following. The backup call is non-blocking — it runs in the background and does not delay the UI from rendering.

```typescript
// src/main.tsx
import './index.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { runLaunchBackup } from './lib/backup.ts'

// Fire-and-forget: backup runs in the background.
// Errors are logged but never shown to the user — the app must not fail to launch
// because of a backup issue. If setup is incomplete, runLaunchBackup() is a no-op.
runLaunchBackup().catch((err) => {
  console.error('[Taxy] Launch backup failed:', err)
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

**Verify:**
- `cargo check` exits 0
- `npm run build` exits 0 (TypeScript compiles without errors)
- Three Rust tests pass: `cd src-tauri && cargo test -- test_rotate`

---

## Verification

1. **Rust compile:** `cd src-tauri && cargo check` exits 0
2. **Rust tests:** `cd src-tauri && cargo test -- test_rotate` — all 3 pass
3. **TypeScript compile:** `npm run build` exits 0
4. **File existence check:**
   - `src-tauri/src/backup.rs` — contains `create_backup`, `rotate_backups`, `get_app_data_dir`
   - `src/lib/backup.ts` — exports `runLaunchBackup`, `runManualBackup`, `getDefaultBackupFolder`
   - `src/main.tsx` — calls `runLaunchBackup().catch(...)` before `ReactDOM.createRoot`

## Notes

- **`DbInstances` API stability (assumption A2):** If `tauri_plugin_sql::DbInstances` becomes private in a future patch, fall back to running VACUUM INTO from the TypeScript side: `const db = await getDb(); await db.execute("VACUUM INTO '" + backupPath + "'")`. File rotation would still need Rust or a plugin-fs scope workaround.
- **Windows path separators:** SQLite's `VACUUM INTO` requires forward slashes or escaped backslashes in the path string. `backup_path_str` in the Rust command uses the system path — on Windows, `std::path::PathBuf::to_str()` may return backslashes. If VACUUM INTO fails on Windows, normalize the path: `backup_path_str.replace('\\', "/")`.
- **Backup timing:** The backup runs at JS module evaluation time (before `ReactDOM.createRoot`). This means it starts before the React tree renders, but it is async and non-blocking — the UI renders immediately. The backup completes in the background.
- **`tempfile` dev-dependency:** Required only for `cargo test`. It is not linked into the release binary.
