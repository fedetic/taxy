# Phase 8: Bank Balance Reconciliation — Pattern Map

**Mapped:** 2026-05-11
**Files analyzed:** 6
**Analogs found:** 6 / 6

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/lib/grootboek.ts` (add function) | service/db | request-response | `src/lib/grootboek.ts` itself + `src/lib/btw.ts` | exact (self-extension) |
| `src/lib/format.ts` (verify only) | utility | transform | `src/lib/format.ts` itself | exact (already complete) |
| `src/lib/format.test.ts` (NEW) | test | — | `src/lib/btw.test.ts` | exact |
| `src/components/afstemming/AfstemmingPage.tsx` (NEW) | component/page | request-response | `src/components/btw/BtwPage.tsx` | exact |
| `src/components/layout/AppShell.tsx` (modify) | layout | — | `src/components/layout/AppShell.tsx` itself | exact (self-modification) |
| `src/App.tsx` (modify) | router | — | `src/App.tsx` itself | exact (self-modification) |

---

## Pattern Assignments

---

### `src/lib/grootboek.ts` — add `getAccount1010Balance()`
**(service/db, request-response)**

**Analog:** `src/lib/grootboek.ts` (existing `getGrootboekEntries` — remove date filter, use SUM, join by code) + `src/lib/btw.ts` (`getKorOmzetAnnual` for the `COALESCE(SUM(...), 0)` one-row pattern)

**⚠️ Critical finding from RESEARCH.md:** Account 1010 is **NOT** `s.account_id = 1010`. The `id` column is auto-incremented; you must join through `accounts` and filter `a.code = '1010'`.

**Imports pattern** — `src/lib/grootboek.ts` lines 1–5:
```typescript
// src/lib/grootboek.ts
// Grootboek (general ledger) query helper.
import { getDb } from './db';
```

**Core DB call pattern** — `src/lib/grootboek.ts` lines 25–44 (use `db.select<T[]>(sql, params)`):
```typescript
export async function getGrootboekEntries(
  accountId: number,
  from: string,
  to: string,
): Promise<GrootboekEntry[]> {
  const db = await getDb();
  return db.select<GrootboekEntry[]>(
    `SELECT
       s.id          AS split_id,
       ...
       SUM(s.amount_cents) OVER (
         ORDER BY t.date ASC, s.id ASC
         ROWS UNBOUNDED PRECEDING
       ) AS running_balance
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     WHERE s.account_id = $1
       AND t.is_deleted = 0
       AND t.date BETWEEN $2 AND $3
     ORDER BY t.date ASC, s.id ASC`,
    [accountId, from, to],
  );
}
```

**One-row SUM pattern** — `src/lib/btw.ts` lines 312–321 (use for new `getAccount1010Balance()`):
```typescript
export async function getKorOmzetAnnual(year: number): Promise<number> {
  const db = await getDb()
  const rows = await db.select<{ total: number }[]>(
    `SELECT COALESCE(SUM(r1a_omzet), 0) + COALESCE(SUM(r1b_omzet), 0) AS total
     FROM btw_periods
     WHERE year=$1 AND status != 'draft'`,
    [year],
  )
  return rows[0]?.total ?? 0
}
```

**New function to write** (combining both patterns):
```typescript
/**
 * Return the all-time cumulative book balance (in eurocents) for account 1010
 * (Betaalrekening), from first transaction to today. Returns null when no
 * splits exist yet.
 */
export async function getAccount1010Balance(): Promise<number | null> {
  const db = await getDb();
  const rows = await db.select<{ total: number | null }[]>(
    `SELECT SUM(s.amount_cents) AS total
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     JOIN accounts     a ON s.account_id     = a.id
     WHERE a.code = '1010'
       AND t.is_deleted = 0`,
    [],
  );
  return rows[0]?.total ?? null;
}
```

---

### `src/lib/format.ts` — verify `parseDutchAmountToCents` exists
**(utility, transform — NO CHANGES NEEDED)**

**Finding:** `parseDutchAmountToCents` is fully implemented at lines 19–43. `formatCents` is at lines 52–60. **No edits required.**

**`parseDutchAmountToCents` signature** — `src/lib/format.ts` lines 19–43:
```typescript
export function parseDutchAmountToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Bedrag is verplicht');

  // Remove thousands-separator dots
  const withoutThousands = trimmed.replace(/\.(?=\d{3}(?:[,]|$))/g, '');

  // Replace decimal comma with dot
  const normalized = withoutThousands.replace(',', '.');

  let d: Decimal;
  try {
    d = new Decimal(normalized);
  } catch {
    throw new Error(`Ongeldig bedrag: "${input}"`);
  }

  if (d.isNegative()) throw new Error('Bedrag moet positief zijn');
  if (d.isNaN()) throw new Error(`Ongeldig bedrag: "${input}"`);

  return d.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}
```

**`formatCents` signature** — `src/lib/format.ts` lines 52–60:
```typescript
export function formatCents(cents: number): string {
  const euros = cents / 100;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euros);
}
```

---

### `src/lib/format.test.ts` — NEW unit tests
**(test — pure functions only; DB functions untestable without Tauri runtime)**

**Analog:** `src/lib/btw.test.ts` (exact structure match) + `src/lib/import.test.ts` (throws pattern)

**File header + import pattern** — `src/lib/btw.test.ts` lines 1–11:
```typescript
// src/lib/btw.test.ts
// RED: These tests fail until P1 creates src/lib/btw.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
import { describe, it, expect } from 'vitest'
import {
  mapRowsToRubrieken,
  getQuarterDateRange,
  ...
} from './btw'
```

**`describe` / `it` / `expect` pattern** — `src/lib/btw.test.ts` lines 13–21:
```typescript
describe('mapRowsToRubrieken', () => {
  it('zet HOOG_VERK_21 INCOME om naar r1a_omzet (ABS van negatief creditbedrag)', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'INCOME', total_cents: -100000 },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r1a_omzet).toBe(100000)
  })
```

**Throws pattern** — `src/lib/import.test.ts` lines 16–18:
```typescript
  it('throws on invalid format', () => {
    expect(() => parseDutchDate('not-a-date')).toThrow()
  })
```

**Test cases to write for `format.test.ts`:**
```typescript
// src/lib/format.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
import { describe, it, expect } from 'vitest'
import { parseDutchAmountToCents, formatCents } from './format'

describe('parseDutchAmountToCents', () => {
  it('"1234,56" → 123456', () => {
    expect(parseDutchAmountToCents('1234,56')).toBe(123456)
  })
  it('"1.234,56" → 123456 (thousands separator)', () => {
    expect(parseDutchAmountToCents('1.234,56')).toBe(123456)
  })
  it('"0,00" → 0', () => {
    expect(parseDutchAmountToCents('0,00')).toBe(0)
  })
  it('"4.500,00" → 450000', () => {
    expect(parseDutchAmountToCents('4.500,00')).toBe(450000)
  })
  it('throws on empty string', () => {
    expect(() => parseDutchAmountToCents('')).toThrow()
  })
  it('throws on negative amount', () => {
    expect(() => parseDutchAmountToCents('-10,00')).toThrow()
  })
  it('throws on non-numeric input', () => {
    expect(() => parseDutchAmountToCents('abc')).toThrow()
  })
})

describe('formatCents', () => {
  it('123456 → "€ 1.234,56"', () => {
    expect(formatCents(123456)).toBe('€ 1.234,56')
  })
  it('0 → "€ 0,00"', () => {
    expect(formatCents(0)).toBe('€ 0,00')
  })
  it('-50 → "€ -0,50"', () => {
    expect(formatCents(-50)).toBe('€ -0,50')
  })
})
```

---

### `src/components/afstemming/AfstemmingPage.tsx` — NEW full page
**(component/page, request-response)**

**Analog:** `src/components/btw/BtwPage.tsx` — identical useEffect+useState pattern, same loading/error guards, same Tailwind layout shell

**Imports pattern** — `src/components/btw/BtwPage.tsx` lines 1–25:
```typescript
import { useState, useEffect, useCallback } from 'react'
import {
  calcRubriekenLive,
  ...
} from '../../lib/btw'
```
→ For AfstemmingPage use:
```typescript
import { useState, useEffect } from 'react'
import { getAccount1010Balance } from '../../lib/grootboek'
import { formatCents, parseDutchAmountToCents } from '../../lib/format'
```

**State declarations pattern** — `src/components/btw/BtwPage.tsx` lines 30–37:
```typescript
const [loading, setLoading] = useState<boolean>(true)
const [error, setError]     = useState<string | null>(null)
```
→ For AfstemmingPage (simpler — no `useCallback` needed; no re-fire triggers):
```typescript
const [bookBalance, setBookBalance] = useState<number | null>(null)
const [loading, setLoading]         = useState<boolean>(true)
const [error, setError]             = useState<string | null>(null)
const [bankInput, setBankInput]     = useState<string>('')
const [bankCents, setBankCents]     = useState<number | null>(null)
const [parseError, setParseError]   = useState<boolean>(false)
```

**`useEffect` fetch-on-mount pattern** — `src/components/btw/BtwPage.tsx` lines 44–82:
```typescript
const loadData = useCallback(async (y: number, q: 1 | 2 | 3 | 4) => {
  setLoading(true)
  setError(null)
  try {
    await ensureBtwPeriod(y, q)
    ...
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Onbekende fout bij laden BTW-gegevens.')
  } finally {
    setLoading(false)
  }
}, [])

useEffect(() => {
  loadData(year, quarter)
}, [year, quarter, loadData])
```
→ For AfstemmingPage (no params — fire once on mount):
```typescript
useEffect(() => {
  let cancelled = false
  async function load() {
    setLoading(true)
    setError(null)
    try {
      const balance = await getAccount1010Balance()
      if (!cancelled) setBookBalance(balance)
    } catch (err) {
      if (!cancelled) setError(err instanceof Error ? err.message : 'Saldo ophalen mislukt. Probeer het opnieuw.')
    } finally {
      if (!cancelled) setLoading(false)
    }
  }
  load()
  return () => { cancelled = true }
}, [])
```

**Loading/error guard JSX pattern** — `src/components/btw/BtwPage.tsx` lines 163–164:
```tsx
{loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
{error && <p className="text-red-600 text-sm mb-4">{error}</p>}
```

**Page shell JSX pattern** — `src/components/btw/BtwPage.tsx` line 116:
```tsx
<div className="max-w-5xl mx-auto p-6">
  <h1 className="text-xl font-bold text-gray-900">BTW Aangifte</h1>
  ...
</div>
```
→ For AfstemmingPage (h1 is `font-semibold` per UI-SPEC, not `font-bold`):
```tsx
<div className="max-w-5xl mx-auto p-6">
  <h1 className="text-xl font-semibold text-gray-900 mb-6">Afstemming</h1>
  {loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
  {error   && <p className="text-red-600 text-sm mb-4">{error}</p>}
  {!loading && !error && ( /* card */ )}
</div>
```

**Conditional color pattern** — `src/components/grootboek/GrootboekPage.tsx` (referenced in CONTEXT.md):
```tsx
entry.running_balance >= 0 ? 'text-gray-900' : 'text-red-600'
```

**Full card + input + difference JSX** — from UI-SPEC `08-UI-SPEC.md` lines 146–193 (authoritative):
```tsx
<div className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">

  {/* Account label */}
  <p className="text-sm font-semibold text-gray-700">1010 · Betaalrekening</p>

  {/* Book balance row */}
  <div className="flex items-center justify-between">
    <span className="text-sm text-gray-600">Boeksaldo</span>
    <span className={`text-sm font-semibold ${bookBalance >= 0 ? 'text-gray-900' : 'text-red-600'}`}>
      {formatCents(bookBalance)}
    </span>
  </div>

  <hr className="border-gray-100" />

  {/* Bank balance input row */}
  <div className="flex items-center justify-between gap-4">
    <label htmlFor="banksaldo" className="text-sm text-gray-600 shrink-0">
      Banksaldo
    </label>
    <input
      id="banksaldo"
      type="text"
      inputMode="decimal"
      placeholder="0,00"
      value={bankInput}
      onChange={e => setBankInput(e.target.value)}
      className="w-40 border border-gray-300 rounded px-3 py-2 text-sm text-right font-mono
                 focus:outline-none focus:ring-2 focus:ring-blue-500"
    />
  </div>

  {/* Inline parse error */}
  {parseError && (
    <p className="text-xs text-red-600 text-right">Ongeldig bedrag</p>
  )}

  {/* Difference row — only when bankCents is valid */}
  {bankCents !== null && (
    <div className="flex items-center justify-between pt-1 border-t border-gray-100">
      <span className="text-sm font-semibold text-gray-700">Verschil</span>
      <span className={`text-sm font-semibold ${difference === 0 ? 'text-green-600' : 'text-amber-600'}`}>
        {differenceLabel}
      </span>
    </div>
  )}

</div>
```

**Difference computation** — from UI-SPEC `08-UI-SPEC.md` lines 212–219:
```typescript
const difference = bookBalance - bankCents          // eurocents integer
const differenceLabel =
  difference === 0
    ? formatCents(0)                                 // "€ 0,00"
    : difference > 0
      ? '+' + formatCents(difference)               // "+€ 32,10"
      : '−' + formatCents(Math.abs(difference))    // "−€ 32,10"
```

**`onChange` parse pattern** (derive `bankCents` from `bankInput` on every change):
```typescript
function handleBankInput(value: string) {
  setBankInput(value)
  if (value.trim() === '') {
    setBankCents(null)
    setParseError(false)
    return
  }
  try {
    setBankCents(parseDutchAmountToCents(value))
    setParseError(false)
  } catch {
    setBankCents(null)
    setParseError(true)
  }
}
```

---

### `src/components/layout/AppShell.tsx` — add nav item
**(layout, self-modification)**

**Analog:** `src/components/layout/AppShell.tsx` itself — lines 14–22

**`navItems` array** — current state (lines 14–22):
```typescript
const navItems: NavItem[] = [
  { label: 'Mutaties',     to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },
]
```

**Insert after `BTW Aangifte`, before `Instellingen`** (per UI-SPEC line 233):
```typescript
const navItems: NavItem[] = [
  { label: 'Mutaties',     to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  { label: 'Afstemming',   to: '/afstemming' },   // ← NEW
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },
]
```

**No other changes to AppShell.tsx.** The `NavLink` active-state logic (lines 57–69) applies automatically.

---

### `src/App.tsx` — add route
**(router, self-modification)**

**Analog:** `src/App.tsx` itself — existing import block (lines 1–18) and Routes block (lines 51–62)

**Import pattern** — lines 8–16 (add one import line following the existing alphabetical/feature order):
```typescript
import { BtwPage }        from './components/btw/BtwPage'
import { ImportPage }     from './components/import/ImportPage'
// ADD:
import { AfstemmingPage } from './components/afstemming/AfstemmingPage'
```

**Route registration pattern** — lines 51–62 (add one `<Route>` inside the `AppShell` outlet):
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="facturen"               element={<FacturenPage />} />
  <Route path="rapporten"              element={<RapportenPage />} />
  <Route path="btw-aangifte"           element={<BtwPage />} />
  <Route path="afstemming"             element={<AfstemmingPage />} />  {/* NEW */}
  <Route path="instellingen"           element={<SettingsPage />} />
  <Route path="import"                 element={<ImportPage />} />
</Route>
```

---

## Shared Patterns

### DB Access (all lib files)
**Source:** `src/lib/db.ts` (via `getDb()`)
**Apply to:** `src/lib/grootboek.ts` (new function)
```typescript
import { getDb } from './db';

// Inside any async DB function:
const db = await getDb();
const rows = await db.select<RowType[]>(SQL, [param1, param2]);
// or:
await db.execute(SQL, [param1, param2]);
```
**Note:** No `invoke()`, no direct Tauri IPC. Always use the `db.select()` / `db.execute()` abstraction.

### Error Handling (page components)
**Source:** `src/components/btw/BtwPage.tsx` lines 73–77
**Apply to:** `AfstemmingPage.tsx`
```typescript
} catch (err) {
  setError(err instanceof Error ? err.message : 'Saldo ophalen mislukt. Probeer het opnieuw.')
} finally {
  setLoading(false)
}
```

### Loading / Error Display Guard
**Source:** `src/components/btw/BtwPage.tsx` lines 163–164
**Apply to:** `AfstemmingPage.tsx`
```tsx
{loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
{error   && <p className="text-red-600 text-sm mb-4">{error}</p>}
```

### Dutch Amount Parsing (throws on invalid)
**Source:** `src/lib/format.ts` lines 19–43
**Apply to:** `AfstemmingPage.tsx` (onChange handler for bank balance input)
```typescript
try {
  setBankCents(parseDutchAmountToCents(value))
  setParseError(false)
} catch {
  setBankCents(null)
  setParseError(true)
}
```

### Test file structure
**Source:** `src/lib/btw.test.ts` lines 1–11
**Apply to:** `src/lib/format.test.ts`
```typescript
import { describe, it, expect } from 'vitest'
import { functionName } from './moduleName'
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
```

---

## No Analog Found

All files in Phase 8 have close analogs. None require RESEARCH.md-only patterns.

---

## Metadata

**Analog search scope:** `src/lib/`, `src/components/btw/`, `src/components/layout/`, `src/App.tsx`
**Files scanned:** 8 (grootboek.ts, btw.ts, format.ts, btw.test.ts, import.test.ts, BtwPage.tsx, AppShell.tsx, App.tsx)
**Pattern extraction date:** 2026-05-11
