// src/components/import/ImportPage.tsx
// Two-phase import orchestrator: pick → preview → commit.
//
// IMP-01: Opens and parses a CSV file (Tauri dialog + readTextFile).
// IMP-03: Preview (ImportPreview) before any DB writes.
// D-01: CSV only; Tauri file dialog scoped to .csv.
// D-03: Pre-fetch existing transaction keys for duplicate detection.
//
// Structural clone of src/components/btw/BtwPage.tsx.
// DO NOT import from App.tsx or AppShell.tsx — that is Wave 3 (P3).

import { useState, useEffect, useCallback } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { readTextFile } from '@tauri-apps/plugin-fs'
import { parseEBoekhoudenCsv, importTransactions } from '../../lib/import'
import type { ParseResult, ImportedEntry } from '../../lib/import'
import { getActiveAccounts } from '../../lib/accounts'
import type { Account } from '../../lib/accounts'
import { getFiscalYears } from '../../lib/fiscalYears'
import type { FiscalYear } from '../../lib/fiscalYears'
import { getDb } from '../../lib/db'
import { ImportPreview } from './ImportPreview'

export function ImportPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([])
  const [phase, setPhase] = useState<'pick' | 'preview'>('pick')
  const [parseResult, setParseResult] = useState<ParseResult | null>(null)
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Load accounts + fiscal years once on mount (pattern: BtwPage loadData)
  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [accts, fys] = await Promise.all([getActiveAccounts(), getFiscalYears()])
      setAccounts(accts)
      setFiscalYears(fys)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Laden van gegevens mislukt.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handlePickFile() {
    const path = await open({
      title: 'Selecteer e-boekhouden mutatie-export (CSV)',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
      multiple: false,
    })
    if (!path || typeof path !== 'string') return

    setLoading(true)
    setError(null)
    try {
      const csvText = await readTextFile(path)
      const accountMap = new Map(accounts.map(a => [a.code, a]))

      // Pre-fetch existing import keys for duplicate detection (D-03, IMP-01).
      // source_ref stores the original e-boekhouden Nr; only set for imported rows.
      const db = await getDb()
      const existing = await db.select<{ date: string; source_ref: string }[]>(
        'SELECT date, source_ref FROM transactions WHERE source_ref IS NOT NULL AND is_deleted = 0'
      )
      const existingKeys = new Set(existing.map(r => `${r.date}|${r.source_ref}`))

      const result = parseEBoekhoudenCsv(csvText, accountMap, existingKeys, fiscalYears)
      setParseResult(result)
      setSelectedFilePath(path)
      setPhase('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV verwerken mislukt.')
    } finally {
      setLoading(false)
    }
  }

  function handleCancel() {
    const confirmed = window.confirm(
      'Import annuleren? De preview wordt gesloten en er worden geen gegevens opgeslagen.'
    )
    if (!confirmed) return
    setParseResult(null)
    setSelectedFilePath(null)
    setPhase('pick')
  }

  async function handleCommit(entries: ImportedEntry[]) {
    if (!selectedFilePath) return
    try {
      const result = await importTransactions(entries, selectedFilePath)
      showToast(
        `Import voltooid: ${result.imported} boekingen geïmporteerd${
          result.skipped > 0 ? `, ${result.skipped} overgeslagen` : ''
        }.`,
        'success'
      )
      setParseResult(null)
      setSelectedFilePath(null)
      setPhase('pick')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Import mislukt — geen gegevens opgeslagen.',
        'error'
      )
    }
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-900">Importeer mutaties</h1>
      </div>

      {/* Loading / error guards — pattern from BtwPage */}
      {loading && <p className="text-gray-400 text-sm mb-4">Bezig met laden…</p>}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Pick phase */}
      {phase === 'pick' && !loading && (
        <div className="flex flex-col items-center justify-center py-24 border-2 border-dashed border-gray-200 rounded-lg gap-4">
          <p className="text-gray-500 text-sm">
            Selecteer een e-boekhouden mutatie-export (CSV)
          </p>
          <button
            onClick={handlePickFile}
            className="px-6 py-3 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Kies CSV bestand…
          </button>
          <p className="text-xs text-gray-400">Alleen .csv bestanden — geen Excel (.xlsx)</p>
        </div>
      )}

      {/* Preview phase */}
      {phase === 'preview' && parseResult && (
        <ImportPreview
          result={parseResult}
          accounts={accounts}
          onConfirm={handleCommit}
          onCancel={handleCancel}
        />
      )}

      {/* Toast — copy exactly from BtwPage.tsx */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50 ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  )
}
