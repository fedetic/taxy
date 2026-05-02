// src-tauri/src/backup.rs
// Real backup implementation using rusqlite VACUUM INTO (WAL-safe).

use std::path::Path;
use tauri::{command, AppHandle, Manager};

/// Create a timestamped backup of taxy.db into `backup_folder`.
/// Uses SQLite's VACUUM INTO which is safe while WAL mode is active.
/// Rotates old backups, keeping only the last `KEEP_BACKUPS`.
#[command]
pub async fn create_backup(
    app: AppHandle,
    backup_folder: String,
) -> Result<String, String> {
    // Locate the live database file
    let db_path = app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("taxy.db");

    // Ensure the backup directory exists
    let backup_dir = Path::new(&backup_folder);
    std::fs::create_dir_all(backup_dir).map_err(|e| e.to_string())?;

    // Build a timestamped filename
    let timestamp = chrono::Local::now().format("%Y%m%d_%H%M%S");
    let filename = format!("taxy-backup-{}.db", timestamp);
    let dest = backup_dir.join(&filename);
    let dest_str = dest.to_str().ok_or("Backup destination path is not valid UTF-8")?;

    // Escape single-quotes in the path so it is safe to embed in SQL
    let dest_escaped = dest_str.replace('\'', "''");

    // Open the source DB with rusqlite and run VACUUM INTO
    // (a new connection is intentionally used so the WAL checkpoint is not
    // disturbed and we get a clean, consistent snapshot)
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    conn.execute_batch(&format!("VACUUM INTO '{}'", dest_escaped))
        .map_err(|e| e.to_string())?;

    // Rotate old backups — keep only the most recent 10
    rotate_backups(&backup_folder, 10)?;

    Ok(filename)
}

/// Delete the oldest taxy-backup-*.db files so that only `keep` remain.
fn rotate_backups(backup_folder: &str, keep: usize) -> Result<(), String> {
    let dir = Path::new(backup_folder);
    let mut entries: Vec<_> = std::fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| {
            let name = e.file_name();
            let s = name.to_string_lossy();
            s.starts_with("taxy-backup-") && s.ends_with(".db")
        })
        .collect();

    // Lexicographic sort — timestamp format YYYYMMDD_HHMMSS sorts chronologically
    entries.sort_by_key(|e| e.file_name());

    if entries.len() > keep {
        for entry in &entries[..entries.len() - keep] {
            // Best-effort removal; ignore errors for individual files
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

/// Return the platform-specific app config directory path.
/// The frontend uses this to pre-fill the backup folder field.
#[command]
pub fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .app_config_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}
