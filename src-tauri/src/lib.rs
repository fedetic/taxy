// src-tauri/src/lib.rs

mod db;
mod backup;

use tauri::Manager;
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
        .plugin(tauri_plugin_opener::init())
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
