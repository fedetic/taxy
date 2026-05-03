// src/lib/backup.ts
// TypeScript wrapper for the Rust backup commands (P2).
// Errors from createBackup / runLaunchBackup are NON-FATAL — callers
// should log with console.warn and never crash the app.

import { invoke } from '@tauri-apps/api/core';
import { getSetting } from './settings';

/**
 * Create a timestamped backup of taxy.db in the given folder.
 * Returns the filename of the newly created backup (e.g. "taxy-backup-20260501_143022.db").
 */
export async function createBackup(backupFolder: string): Promise<string> {
    return invoke<string>('create_backup', { backupFolder });
}

/**
 * Return the platform app-config directory (where taxy.db lives).
 * The setup wizard uses this to pre-fill the backup folder field.
 */
export async function getAppDataDir(): Promise<string> {
    return invoke<string>('get_app_data_dir');
}

/**
 * Run a backup using the `backup_folder` setting stored in the DB.
 * If no backup folder is configured, this is a no-op.
 * All errors are swallowed and logged — this must never crash the app.
 */
export async function runLaunchBackup(): Promise<void> {
    try {
        const folder = await getSetting('backup_folder');
        if (!folder) return; // No backup folder configured yet
        await createBackup(folder);
    } catch (err) {
        console.warn('Launch backup failed (non-fatal):', err);
    }
}

/**
 * Run a manual backup to the given folder.
 * Unlike runLaunchBackup, errors are propagated so the UI can show them.
 */
export async function runManualBackup(backupFolder: string): Promise<void> {
    await createBackup(backupFolder);
}
