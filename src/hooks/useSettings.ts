// src/hooks/useSettings.ts
//
// Loads all four user-editable settings from the DB on mount.
// Provides a saveSettings function that persists changes.
//
// Pattern: useState + direct DB calls (no React Query — settings are read once,
// written on form submit, no cache invalidation needed for Phase 1).

import { useState, useEffect, useCallback } from 'react'
import { getAllSettings, setSettings } from '@/lib/settings'

export interface SettingsValues {
  bedrijfsnaam: string
  btwNummer: string
  korEnabled: boolean
  backupFolder: string
}

interface UseSettingsReturn {
  settings: SettingsValues | null  // null = still loading
  isLoading: boolean
  save: (values: SettingsValues) => Promise<void>
  reload: () => void
}

export function useSettings(): UseSettingsReturn {
  const [settings, setSettingsState] = useState<SettingsValues | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    setIsLoading(true)
    getAllSettings()
      .then((map: Record<string, string>) => {
        setSettingsState({
          bedrijfsnaam: map['bedrijfsnaam'] ?? '',
          btwNummer:    map['btw_nummer'] ?? '',
          korEnabled:   map['kor_enabled'] === '1',
          backupFolder: map['backup_folder'] ?? '',
        })
      })
      .catch((err: unknown) => {
        console.error('[Taxy] Failed to load settings:', err)
      })
      .finally(() => {
        setIsLoading(false)
      })
  }, [reloadTick])

  const save = useCallback(async (values: SettingsValues) => {
    await setSettings([
      ['bedrijfsnaam', values.bedrijfsnaam],
      ['btw_nummer',   values.btwNummer],
      ['kor_enabled',  values.korEnabled ? '1' : '0'],
      ['backup_folder', values.backupFolder],
    ])
    // Update local state immediately (optimistic update)
    setSettingsState(values)
  }, [])

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  return { settings, isLoading, save, reload }
}
