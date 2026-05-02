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
