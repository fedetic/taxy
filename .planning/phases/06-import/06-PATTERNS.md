# Phase 6: Import — Pattern Map

**Mapped:** 2025-06-21
**Files analyzed:** 7 (4 new, 3 modified)
**Analogs found:** 7 / 7

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/import.ts` | lib (interfaces + pure fns + DB fns) | transform + CRUD | `src/lib/btw.ts` + `src/lib/transactions.ts` | exact (split analog) |
| `src/lib/import.test.ts` | test | transform | `src/lib/btw.test.ts` | exact |
| `src/components/import/ImportPage.tsx` | component (page orchestrator) | request-response | `src/components/btw/BtwPage.tsx` | exact |
| `src/components/import/ImportPreview.tsx` | component (table + actions) | request-response | `src/components/btw/AangifteForm.tsx` | exact |
| `src/App.tsx` *(modify)* | config (route registration) | — | `src/App.tsx` (self) | self |
| `src/components/layout/AppShell.tsx` *(modify)* | config (nav item) | — | `src/components/layout/AppShell.tsx` (self) | self |
| `package.json` *(modify)* | config (dependency) | — | — | no analog needed |

---

## Pattern Assignments

---

### `src/lib/import.ts` (lib, transform + CRUD)

**Primary analog:** `src/lib/btw.ts`
**Secondary analog:** `src/lib/transactions.ts` (for the DB commit layer)

The file follows the exact three-section structure of `btw.ts`:
1. Interfaces block
2. Pure function block (no DB, unit-testable)
3. DB functions block (`getDb()` calls, `BEGIN`/`COMMIT` transactions)

---

#### Imports pattern — copy from `src/lib/btw.ts` lines 7-7 and `src/lib/transactions.ts` lines 13-13

```typescript
// src/lib/import.ts
import { getDb } from './db'
import Papa from 'papaparse'
import type { Account } from './accounts'
import type { SplitInput } from './transactions'
```

*Note: `papaparse` is the only new import. Everything else matches the existing lib pattern.*

---

#### Interface block pattern — copy structure from `src/lib/btw.ts` lines 12-45

```typescript
// ─────────────────────────────────────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────────────────────────────────────

/** Raw row as parsed from e-boekhouden CSV by papaparse. Field names assumed — validate against real export. */
export interface EBoekhoudenRow {
  Datum: string           // [ASSUMED] "DD-MM-YYYY"
  Soort: string           // [ASSUMED] MutatieSoort enum value
  Rekening: string        // [ASSUMED] account code, e.g. "1300"
  Omschrijving: string    // [ASSUMED] free text
  Debet: string           // [ASSUMED] Dutch decimal string "1.234,56" or ""
  Credit: string          // [ASSUMED] Dutch decimal string "1.234,56" or ""
  BTWCode: string         // [ASSUMED] "HOOG_VERK_21" / "LAAG_VERK_9" / "GEEN" etc.
  Factuurnummer: string   // [ASSUMED] reference / invoice number
}

/** MutatieSoort enum values from e-boekhouden (VERIFIED via Python API client). */
export type MutatieSoort =
  | 'FactuurVerstuurd'
  | 'FactuurOntvangen'
  | 'FactuurbetalingVerstuurd'
  | 'FactuurbetalingOntvangen'
  | 'MemoriaalPost'
  | 'Kas'
  | 'Pinnen'

/** A mapped journal entry ready for preview — not yet committed to DB. */
export interface ImportedEntry {
  rowIndex: number
  date: string                  // ISO-8601 YYYY-MM-DD
  reference: string | null
  description: string
  fiscal_year_id: number | null // resolved at parse time
  splits: SplitInput[]
  btw_code: string | null
  /** null = resolved; string = error reason */
  unresolvedAccountCode: string | null
  /** Account id override chosen by user in preview */
  remappedAccountId: number | null
}

/** Result from parseEBoekhoudenCsv(). */
export interface ParseResult {
  entries: ImportedEntry[]
  skippedRows: { rowIndex: number; reason: string }[]
  duplicateCount: number
}

/** Result from importTransactions(). */
export interface ImportResult {
  imported: number
  skipped: number
}
```

---

#### Pure function block pattern — copy structure from `src/lib/btw.ts` lines 63-197

The key pure functions are:

**`mapBtwCode(code, date)` — date-based BTW code mapper**
```typescript
// ─────────────────────────────────────────────────────────────────────────────
// Pure functies (geen DB — volledig unit-testbaar)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mapt een e-boekhouden BTW-code naar de Taxy btw_code, rekening houdend met de historische tariefswijzigingen.
 *
 * Tariefgrenzen (D-06):
 *   LAAG_VERK  → vóór 2019-01-01 → LAAG_VERK_9 (6% periode)
 *   LAAG_VERK_9 → altijd → LAAG_VERK_9
 *   HOOG_VERK  → vóór 2012-10-01 → HOOG_VERK_21 (19% periode)
 *   HOOG_VERK_21 → altijd → HOOG_VERK_21
 *   GEEN / null → GEEN
 */
export function mapBtwCode(code: string | null, date: string): string {
  if (!code || code === 'GEEN') return 'GEEN'
  const d = new Date(date)
  if (code === 'LAAG_VERK') {
    return 'LAAG_VERK_9'                     // both periods → same Taxy code
  }
  if (code === 'HOOG_VERK') {
    return 'HOOG_VERK_21'                    // both periods → same Taxy code
  }
  return code                                // LAAG_VERK_9, HOOG_VERK_21 pass through
}
```

*Note: The actual historical rate (6% vs 9%, 19% vs 21%) is informational only — stored btw_code doesn't encode it; rate is derived at report time by date boundary.*

**`parseDutchDate(str)` — date parsing helper**
```typescript
/** Zet "DD-MM-YYYY" (e-boekhouden formaat [ASSUMED]) om naar ISO-8601 "YYYY-MM-DD". */
export function parseDutchDate(str: string): string {
  // Pattern: "31-12-2023" → "2023-12-31"
  const [day, month, year] = str.split('-')
  if (!day || !month || !year) throw new Error(`Ongeldige datum: "${str}"`)
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}
```

**`isOpeningBalance(row)` — beginsaldo detection heuristic**
```typescript
/** Detecteert openingsbalans-rijen (D-07, IMP-04). Heuristic — bevestig tegen echte CSV. */
export function isOpeningBalance(row: EBoekhoudenRow): boolean {
  const soort = (row.Soort ?? '').toLowerCase()
  const omschr = (row.Omschrijving ?? '').toLowerCase()
  return (
    soort === 'memoriaalpost' &&
    (omschr.includes('beginsaldo') || omschr.includes('opening balance'))
  )
}
```

**`parseEBoekhoudenCsv(csvText, accountMap, existingKeys, fiscalYears)` — main parser**
- Uses `Papa.parse(csvText, { header: true, delimiter: ';', skipEmptyLines: true })` 
- For each row: parse date → resolve account → map BTW → detect duplicate → build `ImportedEntry`
- Returns `ParseResult` with entries + skipped rows + duplicate count
- Pattern: same `try/catch` per-row strategy as `btw.ts` `mapRowsToRubrieken` (skip bad rows, count them)

---

#### DB function block pattern — copy from `src/lib/transactions.ts` lines 92-136

`importTransactions()` is a **bulk** version of `createJournalEntry()`. It opens a single `BEGIN`/`COMMIT` and loops inside:

```typescript
/**
 * Importeert een reeks gemaakte boekingen in één atomische DB-transactie (IMP-03).
 * Gooit bij élke fout een ROLLBACK — geen gedeeltelijke import.
 *
 * @param entries  Alleen entries zonder unresolvedAccountCode (na user remapping).
 */
export async function importTransactions(entries: ImportedEntry[]): Promise<ImportResult> {
  const db = await getDb()
  let imported = 0
  let skipped = 0

  await db.execute('BEGIN', [])
  try {
    for (const entry of entries) {
      // Skip still-unresolved after remapping
      const resolvedSplits = entry.splits.map(s => ({
        ...s,
        account_id: entry.remappedAccountId ?? s.account_id,
      }))
      if (resolvedSplits.some(s => !s.account_id)) { skipped++; continue }

      // Generate sequential reference within fiscal year (same as createJournalEntry D-14)
      const refRows = await db.select<{ next_ref: number }[]>(
        `SELECT COALESCE(MAX(CAST(reference AS INTEGER)), 0) + 1 AS next_ref
         FROM transactions WHERE fiscal_year_id = $1 AND is_deleted = 0`,
        [entry.fiscal_year_id]
      )
      const reference = entry.reference ?? String(refRows[0]?.next_ref ?? 1)

      await db.execute(
        `INSERT INTO transactions (date, description, reference, fiscal_year_id, is_deleted)
         VALUES ($1, $2, $3, $4, 0)`,
        [entry.date, entry.description, reference, entry.fiscal_year_id]
      )

      const txRows = await db.select<{ id: number }[]>('SELECT last_insert_rowid() AS id')
      const transactionId = txRows[0].id

      for (const split of resolvedSplits) {
        await db.execute(
          `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
           VALUES ($1, $2, $3, $4, $5)`,
          [transactionId, split.account_id, split.amount_cents, split.memo ?? null, split.btw_code ?? null]
        )
      }
      imported++
    }

    await db.execute('COMMIT', [])
  } catch (err) {
    await db.execute('ROLLBACK', [])
    throw err
  }

  return { imported, skipped }
}
```

*Pattern source: `src/lib/transactions.ts` lines 92–136 (createJournalEntry BEGIN/COMMIT structure, last_insert_rowid, split loop). Extended to loop over multiple entries.*

---

### `src/lib/import.test.ts` (test, transform)

**Analog:** `src/lib/btw.test.ts`

**File header + imports pattern** (btw.test.ts lines 1-11):
```typescript
// src/lib/import.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
import { describe, it, expect } from 'vitest'
import {
  mapBtwCode,
  parseDutchDate,
  isOpeningBalance,
} from './import'
```

**Test structure pattern** (btw.test.ts lines 13-66):
```typescript
describe('mapBtwCode', () => {
  it('LAAG_VERK voor 2019 → LAAG_VERK_9', () => {
    expect(mapBtwCode('LAAG_VERK', '2018-12-31')).toBe('LAAG_VERK_9')
  })
  it('LAAG_VERK_9 → LAAG_VERK_9 (pass-through)', () => {
    expect(mapBtwCode('LAAG_VERK_9', '2020-01-01')).toBe('LAAG_VERK_9')
  })
  it('HOOG_VERK voor 2012-10-01 → HOOG_VERK_21', () => {
    expect(mapBtwCode('HOOG_VERK', '2012-09-30')).toBe('HOOG_VERK_21')
  })
  it('GEEN → GEEN', () => {
    expect(mapBtwCode('GEEN', '2023-01-01')).toBe('GEEN')
  })
  it('null → GEEN', () => {
    expect(mapBtwCode(null, '2023-01-01')).toBe('GEEN')
  })
})

describe('parseDutchDate', () => {
  it('"31-12-2023" → "2023-12-31"', () => {
    expect(parseDutchDate('31-12-2023')).toBe('2023-12-31')
  })
  it('gooit bij ongeldig formaat', () => {
    expect(() => parseDutchDate('not-a-date')).toThrow()
  })
})

describe('isOpeningBalance', () => {
  it('detecteert MemoriaalPost met "beginsaldo" in omschrijving', () => {
    expect(isOpeningBalance({ Soort: 'MemoriaalPost', Omschrijving: 'Beginsaldo 2020' } as any)).toBe(true)
  })
  it('FactuurVerstuurd → false', () => {
    expect(isOpeningBalance({ Soort: 'FactuurVerstuurd', Omschrijving: 'Factuur 1' } as any)).toBe(false)
  })
})
```

*Rule (from btw.test.ts line 3): Only pure functions are tested — DB functions require Tauri runtime and are manual-test only.*

---

### `src/components/import/ImportPage.tsx` (component, request-response orchestrator)

**Analog:** `src/components/btw/BtwPage.tsx`

**Imports pattern** (BtwPage.tsx lines 8-26):
```tsx
// src/components/import/ImportPage.tsx
import { useState, useEffect, useCallback } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { readTextFile } from '@tauri-apps/plugin-fs'
import { parseEBoekhoudenCsv, importTransactions, type ParseResult, type ImportedEntry } from '../../lib/import'
import { getActiveAccounts } from '../../lib/accounts'
import { getFiscalYears } from '../../lib/fiscalYears'
import { ImportPreview } from './ImportPreview'
import type { Account } from '../../lib/accounts'
```

**State shape pattern** (BtwPage.tsx lines 30-37):
```tsx
// Mirrors BtwPage: loading, error, toast, plus phase state
const [accounts, setAccounts] = useState<Account[]>([])
const [phase, setPhase] = useState<'pick' | 'preview'>('pick')
const [parseResult, setParseResult] = useState<ParseResult | null>(null)
const [loading, setLoading] = useState(false)
const [error, setError] = useState<string | null>(null)
const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
```

**loadData / useEffect pattern** (BtwPage.tsx lines 44-82):
```tsx
// Load accounts once on mount — same pattern as BtwPage loading BtwPeriod on every quarter change
const loadAccounts = useCallback(async () => {
  setLoading(true)
  setError(null)
  try {
    const accts = await getActiveAccounts()
    setAccounts(accts)
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Laden van rekeningen mislukt.')
  } finally {
    setLoading(false)
  }
}, [])

useEffect(() => { loadAccounts() }, [loadAccounts])
```

**window.confirm guard pattern** (BtwPage.tsx lines 84-110):
```tsx
// Annuleren — mirrors handleLock confirm guard
function handleCancel() {
  const confirmed = window.confirm('Import annuleren? Alle geïmporteerde gegevens worden weggegooid.')
  if (!confirmed) return
  setParseResult(null)
  setPhase('pick')
}
```

**File picker → parse flow** (new — Tauri dialog + fs pattern):
```tsx
async function handlePickFile() {
  const path = await open({ filters: [{ name: 'CSV', extensions: ['csv'] }] })
  if (!path || typeof path !== 'string') return
  setLoading(true)
  setError(null)
  try {
    const csvText = await readTextFile(path)
    // Build account map {code → account}
    const accountMap = new Map(accounts.map(a => [a.code, a]))
    // TODO: build existingKeys Set from DB before parsing (D-03 duplicate detection)
    const result = await parseEBoekhoudenCsv(csvText, accountMap, new Set(), [])
    setParseResult(result)
    setPhase('preview')
  } catch (err) {
    setError(err instanceof Error ? err.message : 'CSV verwerken mislukt.')
  } finally {
    setLoading(false)
  }
}
```

**Toast helper pattern** (BtwPage.tsx lines 39-42):
```tsx
function showToast(message: string, type: 'success' | 'error') {
  setToast({ message, type })
  setTimeout(() => setToast(null), 3000)
}
```

**JSX return structure** (mirrors BtwPage.tsx lines 115-188):
```tsx
return (
  <div className="max-w-5xl mx-auto p-6">
    {/* 1. Header */}
    <div className="flex items-center justify-between mb-4">
      <h1 className="text-xl font-bold text-gray-900">Importeer mutaties</h1>
    </div>

    {/* 2. Loading / error guards */}
    {loading && <p className="text-gray-400 text-sm mb-4">Bezig…</p>}
    {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

    {/* 3. Phase: pick or preview */}
    {phase === 'pick' && !loading && (
      <button onClick={handlePickFile} className="...">
        Kies CSV bestand
      </button>
    )}
    {phase === 'preview' && parseResult && (
      <ImportPreview
        result={parseResult}
        accounts={accounts}
        onConfirm={handleCommit}
        onCancel={handleCancel}
      />
    )}

    {/* 4. Toast (copy exactly from BtwPage.tsx lines 177-185) */}
    {toast && (
      <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50 ${
        toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
      }`}>
        {toast.message}
      </div>
    )}
  </div>
)
```

---

### `src/components/import/ImportPreview.tsx` (component, table + actions)

**Analog:** `src/components/btw/AangifteForm.tsx`

**Props + busy-state pattern** (AangifteForm.tsx lines 8-30):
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
```

**Confirm action with busy-guard** (AangifteForm.tsx lines 18-29):
```tsx
  async function handleConfirm() {
    if (busy) return
    const unresolvedCount = result.entries.filter(
      e => e.unresolvedAccountCode && !remaps[e.rowIndex]
    ).length
    if (unresolvedCount > 0) {
      if (!window.confirm(`${unresolvedCount} rijen hebben nog een onbekende rekening en worden overgeslagen. Doorgaan?`)) return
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
```

**Summary bar** (new — no exact analog, but follows AangifteForm section-header pattern):
```tsx
  // Summary bar: N rijen · M overgeslagen · K onbekende rekeningen (D-08)
  const unknownCount = result.entries.filter(e => e.unresolvedAccountCode && !remaps[e.rowIndex]).length

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="flex gap-6 text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded px-4 py-2">
        <span>{result.entries.length} rijen te importeren</span>
        <span>{result.skippedRows.length + result.duplicateCount} overgeslagen</span>
        {unknownCount > 0 && (
          <span className="text-amber-700 font-medium">{unknownCount} onbekende rekeningen</span>
        )}
      </div>
```

**Table pattern** (copy from AangifteForm.tsx lines 38-147 — `<table>` with `<thead>`/`<tbody>` + `divide-y divide-gray-100`):
```tsx
      {/* Preview table */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Datum</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Ref.</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Omschrijving</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">Bedrag</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">BTW</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Rekening</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {result.entries.map(entry => (
              <tr key={entry.rowIndex} className={`hover:bg-gray-50 ${entry.unresolvedAccountCode ? 'bg-amber-50' : ''}`}>
                {/* ... cells ... */}
                <td className="px-4 py-2">
                  {entry.unresolvedAccountCode ? (
                    // Inline AccountPicker for remapping (D-02)
                    <AccountPicker
                      accounts={accounts}
                      value={remaps[entry.rowIndex] ?? null}
                      onChange={id => setRemaps(prev => ({ ...prev, [entry.rowIndex]: id }))}
                      placeholder={`Onbekend: ${entry.unresolvedAccountCode}`}
                    />
                  ) : (
                    <span className="text-gray-700">{/* resolved account name */}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
```

**Action buttons pattern** (AangifteForm.tsx lines 149-175):
```tsx
      {/* Action buttons — mirrors AangifteForm button row */}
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
          disabled={busy}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Bezig…' : 'Importeer'}
        </button>
      </div>
    </div>
  )
}
```

*`AccountPicker` props: `accounts` (pre-loaded array), `value` (account id or null), `onChange` (id callback), `placeholder`. Pattern from `src/components/accounts/AccountPicker.tsx` lines 11-17.*

---

### `src/App.tsx` *(modify — add /import route)*

**Pattern source:** `src/App.tsx` lines 1-65 (self)

**Route registration pattern** (lines 51-59 — copy exactly, add one line):
```tsx
// Add import at top:
import { ImportPage } from './components/import/ImportPage'

// Add route inside <Routes> after btw-aangifte:
<Route path="import" element={<ImportPage />} />
```

Full routes block after modification:
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="facturen"               element={<FacturenPage />} />
  <Route path="rapporten"              element={<RapportenPage />} />
  <Route path="btw-aangifte"           element={<BtwPage />} />
  <Route path="instellingen"           element={<SettingsPage />} />
  <Route path="import"                 element={<ImportPage />} />  {/* ← ADD */}
</Route>
```

---

### `src/components/layout/AppShell.tsx` *(modify — add nav item)*

**Pattern source:** `src/components/layout/AppShell.tsx` lines 14-21 (self)

**navItems array pattern** (lines 14-21 — add one entry):
```tsx
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },      // ← ADD (D-09: between Instellingen and bottom)
]
```

*No other changes needed — NavLink rendering loop (lines 55-69) handles new items automatically.*

---

### `package.json` *(modify — add papaparse)*

No codebase analog. Add to `dependencies` (runtime, not devDependency — papaparse runs in browser bundle):

```json
"papaparse": "^5.5.3"
```

Add to `devDependencies`:
```json
"@types/papaparse": "^5.5.2"
```

Install command: `npm install papaparse && npm install --save-dev @types/papaparse`

---

## Shared Patterns

### `getDb()` — DB Singleton
**Source:** `src/lib/db.ts`
**Apply to:** `src/lib/import.ts` (DB functions only)
```typescript
import { getDb } from './db'
// All DB access: const db = await getDb()
// Never hold db reference across await boundaries outside a transaction
```

### `BEGIN` / `COMMIT` / `ROLLBACK` Transaction Pattern
**Source:** `src/lib/transactions.ts` lines 100-135
**Apply to:** `importTransactions()` in `src/lib/import.ts`
```typescript
await db.execute('BEGIN', [])
try {
  // ... all inserts ...
  await db.execute('COMMIT', [])
} catch (err) {
  await db.execute('ROLLBACK', [])
  throw err
}
```

### `formatCents()` — Money Display
**Source:** `src/lib/format.ts` lines 52-60
**Apply to:** `ImportPreview.tsx` for all currency cells
```typescript
import { formatCents } from '../../lib/format'
// formatCents(123456) → "€ 1.234,56"
```

### `parseDutchAmountToCents()` — Amount Parsing
**Source:** `src/lib/format.ts` lines 19-43
**Apply to:** `src/lib/import.ts` `parseEBoekhoudenCsv()` for Debet/Credit columns
```typescript
import { parseDutchAmountToCents } from './format'
// parseDutchAmountToCents("1.234,56") → 123456
```

### `window.confirm()` Guard Pattern
**Source:** `src/components/btw/AangifteForm.tsx` lines 18-22 / `BtwPage.tsx` lines 85-90
**Apply to:** `ImportPage.tsx` handleCancel, `ImportPreview.tsx` handleConfirm (when unresolved accounts remain)
```typescript
if (!window.confirm('...bevestigingstekst...')) return
```

### Toast Pattern
**Source:** `src/components/btw/BtwPage.tsx` lines 37-42 + 177-185
**Apply to:** `ImportPage.tsx`
```typescript
const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

function showToast(message: string, type: 'success' | 'error') {
  setToast({ message, type })
  setTimeout(() => setToast(null), 3000)
}

// JSX:
{toast && (
  <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50 ${
    toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
  }`}>
    {toast.message}
  </div>
)}
```

### `useCallback` + `useEffect` Load Pattern
**Source:** `src/components/btw/BtwPage.tsx` lines 44-82
**Apply to:** `ImportPage.tsx` (account loading on mount)
```typescript
const loadData = useCallback(async () => {
  setLoading(true)
  setError(null)
  try {
    // ... DB calls ...
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Onbekende fout.')
  } finally {
    setLoading(false)
  }
}, [])

useEffect(() => { loadData() }, [loadData])
```

### Error catch pattern
**Source:** `src/lib/accounts.ts` lines 82, 127 / `src/lib/transactions.ts` lines 95-98
**Apply to:** all DB functions in `src/lib/import.ts`
```typescript
// Dutch error messages, thrown as Error objects
throw new Error('Boeking is niet in balans: saldo is ${sum} cent.')
// UI layer: err instanceof Error ? err.message : 'Onbekende fout.'
```

### Sign Convention (D-15)
**Source:** `src/lib/transactions.ts` lines 3-6
**Apply to:** `src/lib/import.ts` when building `SplitInput[]`
```typescript
// Debit = positive cents, Credit = negative cents (D-15)
// e-boekhouden Debet column → positive amount_cents
// e-boekhouden Credit column → negative amount_cents
```

### `AccountPicker` Props Pattern
**Source:** `src/components/accounts/AccountPicker.tsx` lines 10-17
**Apply to:** `ImportPreview.tsx` inline account remapping (D-02)
```tsx
<AccountPicker
  accounts={accounts}          // pre-loaded Account[] from parent
  value={remaps[rowIndex] ?? null}
  onChange={(id) => setRemaps(prev => ({ ...prev, [rowIndex]: id }))}
  placeholder={`Onbekend: ${entry.unresolvedAccountCode}`}
/>
```

---

## No Analog Found

| File / Concern | Role | Data Flow | Reason |
|---|---|---|---|
| Tauri `dialog.open()` + `readTextFile()` pipeline | utility | file-I/O | No existing file-picker flow in codebase; use RESEARCH.md pattern (`@tauri-apps/plugin-dialog` + `@tauri-apps/plugin-fs`) |
| `papaparse` CSV parsing | utility | transform | No CSV parsing currently exists; RESEARCH.md specifies `Papa.parse(text, { header: true, delimiter: ';', skipEmptyLines: true })` |
| Import batch audit log (import_batches table) | DB write | CRUD | Table exists in schema per RESEARCH.md but no lib functions wrap it yet; planner to decide if Phase 6 writes to it |

---

## Metadata

**Analog search scope:** `src/lib/`, `src/components/btw/`, `src/components/accounts/`, `src/App.tsx`, `src/components/layout/`
**Files scanned:** 12
**Pattern extraction date:** 2025-06-21
