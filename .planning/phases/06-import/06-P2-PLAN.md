---
phase: 06-import
plan: P2
type: execute
wave: 2
depends_on:
  - 06-P1
files_modified:
  - src/components/import/ImportPreview.tsx
  - src/components/import/ImportPage.tsx
autonomous: true
requirements:
  - IMP-01
  - IMP-03
  - IMP-04

must_haves:
  truths:
    - "ImportPreview renders a summary bar: N rijen te importeren · M overgeslagen · K onbekende rekeningen"
    - "Rows with unresolvedAccountCode are highlighted amber with an inline AccountPicker dropdown for remapping"
    - "Importeer button calls onConfirm; Annuleren button calls onCancel (no DB writes on cancel)"
    - "ImportPage shows a file picker in 'pick' phase and ImportPreview in 'preview' phase"
    - "File selection uses dialog.open() + readTextFile() (Tauri file I/O pattern)"
    - "Accounts and fiscal years are loaded once on mount via getActiveAccounts() + getFiscalYears()"
    - "Existing transaction keys (date|reference) are fetched for duplicate detection per D-03"
    - "npm run build passes with zero TypeScript errors"
  artifacts:
    - path: "src/components/import/ImportPreview.tsx"
      provides: "Full-page preview table with summary bar, inline account remapping, Importeer/Annuleren buttons"
    - path: "src/components/import/ImportPage.tsx"
      provides: "Page orchestrator: pick → preview → commit phases, toast notifications"
  key_links:
    - from: "src/components/import/ImportPage.tsx"
      to: "src/lib/import.ts"
      via: "parseEBoekhoudenCsv + importTransactions imports"
      pattern: "from '../../lib/import'"
    - from: "src/components/import/ImportPreview.tsx"
      to: "src/components/accounts/AccountPicker.tsx"
      via: "inline account remapping (D-02)"
      pattern: "AccountPicker"
    - from: "src/components/import/ImportPage.tsx"
      to: "@tauri-apps/plugin-dialog"
      via: "open() for CSV file selection (D-01)"
      pattern: "from '@tauri-apps/plugin-dialog'"
---

<objective>
Build the two UI components that make up the import feature: `ImportPreview.tsx` (the preview table with summary bar, inline account remapping, and action buttons) and `ImportPage.tsx` (the two-phase orchestrator that manages file selection, parsing, preview display, and commit).

Purpose: IMP-03 requires a full preview before any DB writes. These components implement the pick→preview→commit flow with a cancel path that writes nothing.

Output: Two new components in `src/components/import/`. Build must pass with no TypeScript errors.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/phases/06-import/06-PATTERNS.md
@.planning/phases/06-import/06-P1-SUMMARY.md

<interfaces>
<!-- Contracts this plan consumes — extracted from codebase and P1 output. -->

From src/lib/import.ts (created in P1):
```typescript
export interface EBoekhoudenRow { /* field names per confirmed RESEARCH.md */ }
export interface ImportedEntry {
  rowIndex: number
  date: string                  // ISO-8601
  reference: string | null
  description: string
  fiscal_year_id: number | null
  splits: SplitInput[]
  btw_code: string | null
  unresolvedAccountCode: string | null  // null = resolved; string = error reason
  remappedAccountId: number | null      // user override from preview
}
export interface ParseResult {
  entries: ImportedEntry[]
  skippedRows: { rowIndex: number; reason: string }[]
  duplicateCount: number
}
export interface ImportResult { imported: number; skipped: number }
export function parseEBoekhoudenCsv(
  csvText: string,
  accountMap: Map<string, Account>,
  existingKeys: Set<string>,
  fiscalYears: FiscalYear[]
): ParseResult
export function importTransactions(
  entries: ImportedEntry[],
  sourceFile: string
): Promise<ImportResult>
```

From src/lib/accounts.ts:
```typescript
export interface Account { id: number; code: string; name: string; type: AccountType; /* ... */ }
export function getActiveAccounts(): Promise<Account[]>
```

From src/lib/fiscalYears.ts:
```typescript
export interface FiscalYear { id: number; year: number; start_date: string; end_date: string }
export function getFiscalYears(): Promise<FiscalYear[]>
```

From src/lib/format.ts:
```typescript
export function formatCents(cents: number): string
```

From src/lib/db.ts (for duplicate key pre-fetch):
```typescript
export function getDb(): Promise<Database>
// Usage: db.select<{date:string;reference:string}[]>(
//   'SELECT date, reference FROM transactions WHERE is_deleted = 0'
// )
```

From src/components/accounts/AccountPicker.tsx (confirmed from codebase):
```typescript
// Props: accounts, value (account id | null), onChange (id: number) => void, placeholder?: string
// Pattern: mousedown listener for click-outside close
import { AccountPicker } from '../accounts/AccountPicker'
```

From @tauri-apps/plugin-dialog and @tauri-apps/plugin-fs (already installed):
```typescript
import { open } from '@tauri-apps/plugin-dialog'
import { readTextFile } from '@tauri-apps/plugin-fs'
// open({ filters: [{ name: 'CSV', extensions: ['csv'] }] }) → string | null
// readTextFile(path) → string (raw CSV text)
```

Existing BTW page pattern reference:
- src/components/btw/BtwPage.tsx — state shape, loadData, useEffect, toast, error guard
- src/components/btw/AangifteForm.tsx — busy-state pattern, window.confirm guard, action buttons
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: ImportPreview.tsx — preview table with summary bar and inline remapping</name>
  <files>src/components/import/ImportPreview.tsx</files>
  <action>
Create `src/components/import/ImportPreview.tsx`. This is a structural clone of `src/components/btw/AangifteForm.tsx` extended with a summary bar and inline AccountPicker for unresolved accounts. Follow the exact AangifteForm pattern for: busy-state guard, window.confirm before action, button row.

```tsx
// src/components/import/ImportPreview.tsx
import { useState } from 'react'
import type { ParseResult, ImportedEntry } from '../../lib/import'
import type { Account } from '../../lib/accounts'
import { formatCents } from '../../lib/format'
import { AccountPicker } from '../accounts/AccountPicker'

interface ImportPreviewProps {
  result: ParseResult
  accounts: Account[]
  onConfirm: (entries: ImportedEntry[]) => Promise<void>
  onCancel: () => void
}

export function ImportPreview({ result, accounts, onConfirm, onCancel }: ImportPreviewProps) {
  const [busy, setBusy] = useState(false)
  const [remaps, setRemaps] = useState<Record<number, number>>({}) // rowIndex → accountId

  const unknownCount = result.entries.filter(
    e => e.unresolvedAccountCode && !remaps[e.rowIndex]
  ).length

  async function handleConfirm() {
    if (busy) return
    if (unknownCount > 0) {
      const ok = window.confirm(
        `${unknownCount} rijen hebben nog een onbekende rekening en worden overgeslagen. Doorgaan?`
      )
      if (!ok) return
    }
    setBusy(true)
    try {
      const resolved = result.entries.map(e => ({
        ...e,
        remappedAccountId: remaps[e.rowIndex] ?? e.remappedAccountId,
      }))
      await onConfirm(resolved)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Summary bar — D-08 */}
      <div className="flex flex-wrap gap-6 text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded px-4 py-2">
        <span>{result.entries.length} rijen te importeren</span>
        <span>{result.skippedRows.length + result.duplicateCount} overgeslagen</span>
        {result.duplicateCount > 0 && (
          <span className="text-gray-500">{result.duplicateCount} duplicaten</span>
        )}
        {unknownCount > 0 && (
          <span className="text-amber-700 font-medium">{unknownCount} onbekende rekeningen</span>
        )}
      </div>

      {/* Preview table */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Datum</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Ref.</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Omschrijving</th>
                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">Bedrag</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">BTW</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide min-w-48">Rekening</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {result.entries.map(entry => {
                const totalCents = entry.splits
                  .filter(s => s.amount_cents > 0)
                  .reduce((sum, s) => sum + s.amount_cents, 0)
                const isUnresolved = !!entry.unresolvedAccountCode && !remaps[entry.rowIndex]

                return (
                  <tr
                    key={entry.rowIndex}
                    className={`hover:bg-gray-50 ${isUnresolved ? 'bg-amber-50' : ''}`}
                  >
                    <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{entry.date}</td>
                    <td className="px-4 py-2 text-gray-500 text-xs">{entry.reference ?? '—'}</td>
                    <td className="px-4 py-2 text-gray-700 max-w-xs truncate" title={entry.description}>
                      {entry.description}
                    </td>
                    <td className="px-4 py-2 text-right text-gray-700 whitespace-nowrap">
                      {formatCents(totalCents)}
                    </td>
                    <td className="px-4 py-2 text-gray-500 text-xs whitespace-nowrap">
                      {entry.btw_code ?? 'GEEN'}
                    </td>
                    <td className="px-4 py-2">
                      {entry.unresolvedAccountCode ? (
                        <AccountPicker
                          accounts={accounts}
                          value={remaps[entry.rowIndex] ?? null}
                          onChange={id => setRemaps(prev => ({ ...prev, [entry.rowIndex]: id }))}
                          placeholder={`Onbekend: ${entry.unresolvedAccountCode}`}
                        />
                      ) : (
                        <span className="text-gray-700 text-xs">
                          {/* resolved account name from splits */}
                          {entry.splits[0]?.account_id ? `rekening #${entry.splits[0].account_id}` : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Skipped rows list — D-04 */}
      {result.skippedRows.length > 0 && (
        <details className="text-sm">
          <summary className="text-gray-500 cursor-pointer hover:text-gray-700">
            {result.skippedRows.length} overgeslagen rijen — klik om te bekijken
          </summary>
          <ul className="mt-2 space-y-1 pl-4">
            {result.skippedRows.map(row => (
              <li key={row.rowIndex} className="text-red-600">
                Rij {row.rowIndex}: {row.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Action buttons — mirrors AangifteForm button row exactly */}
      <div className="flex gap-3 justify-end mt-4">
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          Annuleren
        </button>
        <button
          onClick={handleConfirm}
          disabled={busy || result.entries.length === 0}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Bezig…' : `Importeer ${result.entries.length} boekingen`}
        </button>
      </div>
    </div>
  )
}
```

Note: The account name display in the resolved rows shows `rekening #id` as a placeholder — the executor should enhance this to look up the actual account name from the `accounts` prop if the entry's splits carry account_id. The `AccountPicker` is imported from `../accounts/AccountPicker` — confirm the exact path exists before writing.
  </action>
  <verify>
    <automated>npm run build 2>&1 | grep -E "ImportPreview|error TS" | head -10</automated>
  </verify>
  <done>ImportPreview.tsx compiles with no TypeScript errors. It exports ImportPreview accepting { result, accounts, onConfirm, onCancel }. Summary bar, table, skipped rows details, and action buttons are all present.</done>
</task>

<task type="auto">
  <name>Task 2: ImportPage.tsx — two-phase orchestrator (pick → preview → commit)</name>
  <files>src/components/import/ImportPage.tsx</files>
  <action>
Create `src/components/import/ImportPage.tsx`. Structural clone of `src/components/btw/BtwPage.tsx`. Implements the full pick→preview→commit flow.

```tsx
// src/components/import/ImportPage.tsx
import { useState, useEffect, useCallback } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { readTextFile } from '@tauri-apps/plugin-fs'
import {
  parseEBoekhoudenCsv,
  importTransactions,
  type ParseResult,
  type ImportedEntry,
} from '../../lib/import'
import { getActiveAccounts } from '../../lib/accounts'
import { getFiscalYears } from '../../lib/fiscalYears'
import { getDb } from '../../lib/db'
import { ImportPreview } from './ImportPreview'
import type { Account } from '../../lib/accounts'
import type { FiscalYear } from '../../lib/fiscalYears'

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

  useEffect(() => { loadData() }, [loadData])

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

      // Pre-fetch existing transaction keys for duplicate detection (D-03)
      const db = await getDb()
      const existing = await db.select<{ date: string; reference: string }[]>(
        'SELECT date, reference FROM transactions WHERE is_deleted = 0'
      )
      const existingKeys = new Set(existing.map(r => `${r.date}|${r.reference}`))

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
        `Import voltooid: ${result.imported} boekingen geïmporteerd${result.skipped > 0 ? `, ${result.skipped} overgeslagen` : ''}.`,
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
          <p className="text-gray-500 text-sm">Selecteer een e-boekhouden mutatie-export (CSV)</p>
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
```

Verify FiscalYear type import path: check `src/lib/fiscalYears.ts` exports FiscalYear interface — if not exported, add the export.
  </action>
  <verify>
    <automated>npm run build 2>&1 | grep -E "ImportPage|error TS" | head -10</automated>
  </verify>
  <done>ImportPage.tsx compiles with no TypeScript errors. It exports ImportPage with pick/preview phases, file picker via dialog.open(), parseEBoekhoudenCsv call, importTransactions commit, cancel with window.confirm guard, and toast notifications.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user→file dialog | User selects file via OS-native dialog; path scoped automatically by plugin-dialog |
| preview→commit | No DB writes until user clicks Importeer; cancel path is side-effect free |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-06-P2-01 | Tampering | window.confirm cancel guard | mitigate | handleCancel requires window.confirm before discarding preview state — prevents accidental data loss |
| T-06-P2-02 | Tampering | Partial import on error | mitigate | importTransactions() uses single BEGIN/COMMIT — any error triggers full ROLLBACK; no partial state possible |
| T-06-P2-03 | Denial of Service | Large ParseResult (10k+ entries) rendering | accept | React renders list synchronously; for v1 import volumes (years of history) this is acceptable; can add virtualization in v2 |
| T-06-P2-04 | Repudiation | User sees wrong preview | mitigate | ParseResult built from same entries that importTransactions receives; remaps applied in handleConfirm before passing to commit |
</threat_model>

<verification>
```bash
# Both components compile cleanly
npm run build 2>&1 | grep -E "error TS|ImportPage|ImportPreview" | head -20

# Component files exist
ls src/components/import/

# No 'any' type leakage in key props (optional quality check)
grep -n ": any" src/components/import/ImportPreview.tsx src/components/import/ImportPage.tsx | grep -v "@ts-expect"
```
</verification>

<success_criteria>
- `src/components/import/ImportPage.tsx` and `src/components/import/ImportPreview.tsx` both exist
- `npm run build` passes with zero TypeScript errors
- ImportPage has: pick phase with file picker button, preview phase with ImportPreview, toast, cancel with window.confirm
- ImportPreview has: summary bar (N rijen · M overgeslagen · K onbekende), table, skipped rows details section, inline AccountPicker for unresolved accounts, Importeer + Annuleren buttons
- No DB writes occur until user clicks "Importeer" (onConfirm callback)
</success_criteria>

<output>
After completion, create `.planning/phases/06-import/06-P2-SUMMARY.md`
</output>
