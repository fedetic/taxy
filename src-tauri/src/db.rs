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
        Migration {
            version: 2,
            description: "ledger_core_columns",
            sql: include_str!("../migrations/002_ledger_core.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "seed_rekeningschema",
            sql: include_str!("../migrations/003_seed_rekeningschema.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "btw_income_account_codes",
            sql: include_str!("../migrations/004_btw_income_account_codes.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "contacts",
            sql: include_str!("../migrations/005_contacts.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "invoice_attachment",
            sql: include_str!("../migrations/006_invoice_attachment.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_source_ref",
            sql: include_str!("../migrations/007_add_source_ref.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "invoice_grootboekrekening",
            sql: include_str!("../migrations/008_invoice_grootboekrekening.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
