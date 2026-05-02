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
