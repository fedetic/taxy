# Phase 4: Reports — Pattern Map

**Mapped:** 2026-05-03  
**Files analyzed:** 7 (5 new, 2 modified)  
**Analogs found:** 7 / 7

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/reports.ts` | data-layer service | request-response (SQL → typed rows) | `src/lib/grootboek.ts` | exact |
| `src/components/rapporten/RapportenPage.tsx` | page component | request-response + local state | `src/components/grootboek/GrootboekPage.tsx` | exact |
| `src/components/rapporten/WvReport.tsx` | sub-component (grouped table) | request-response (props in) | `src/components/accounts/AccountsPage.tsx` (ViewRow sub-component pattern) | role-match |
| `src/components/rapporten/BalansReport.tsx` | sub-component (grouped table) | request-response (props in) | `src/components/accounts/AccountsPage.tsx` (ViewRow sub-component pattern) | role-match |
| `src/components/rapporten/ProefbalansReport.tsx` | sub-component (flat table) | request-response (props in) | `src/components/grootboek/GrootboekPage.tsx` (table section) | role-match |
| `src/App.tsx` | config / routing | — | `src/App.tsx` itself | self |
| `src/components/layout/AppShell.tsx` | layout / config | — | `src/components/layout/AppShell.tsx` itself | self |

---

## Pattern Assignments

---

### `src/lib/reports.ts` (data-layer service, request-response)

**Analog:** `src/lib/grootboek.ts`  
**Differs from analog:** Three query functions instead of one; different SQL (GROUP BY aggregation + HAVING, vs. window function); no `running_balance` column.

**Imports pattern** (`src/lib/grootboek.ts` lines 1–5):
```typescript
// src/lib/grootboek.ts — entire imports block
import { getDb } from './db';
```
> `reports.ts` copies the same single import. No extra imports needed.

**Interface declaration pattern** (`src/lib/grootboek.ts` lines 7–14):
```typescript
export interface GrootboekEntry {
  split_id: number;
  date: string;            // ISO-8601 YYYY-MM-DD
  reference: string | null;
  omschrijving: string;
  amount_cents: number;    // signed: positive = debit, negative = credit
  running_balance: number; // cumulative signed balance up to and including this row
}
```
> `reports.ts` declares three parallel interfaces: `WvRow`, `BalansRow`, `ProefbalansRow`. Same field-comment style.

**Core query function pattern** (`src/lib/grootboek.ts` lines 20–45):
```typescript
export async function getGrootboekEntries(
  accountId: number,
  from: string, // ISO-8601 YYYY-MM-DD
  to: string,   // ISO-8601 YYYY-MM-DD
): Promise<GrootboekEntry[]> {
  const db = await getDb();
  return db.select<GrootboekEntry[]>(
    `SELECT
       s.id          AS split_id,
       t.date,
       t.reference,
       t.description AS omschrijving,
       s.amount_cents,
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
> Copy the `getDb()` → `db.select<T[]>(sql, params)` skeleton exactly. Replace the SQL with the three report queries from RESEARCH.md §1.

**Three SQL queries to use** (from `04-RESEARCH.md` §1):

*W&V* (`getWvRows(from, to)`):
```sql
SELECT
  a.id            AS account_id,
  a.code,
  a.name,
  a.type,
  SUM(s.amount_cents) AS total_cents
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
JOIN accounts a     ON s.account_id     = a.id
WHERE a.type IN ('INCOME', 'EXPENSE')
  AND t.is_deleted = 0
  AND t.date BETWEEN $1 AND $2
GROUP BY a.id, a.code, a.name, a.type
HAVING SUM(s.amount_cents) <> 0
ORDER BY a.code
```

*Balans* (`getBalansRows(asOf)`) — cumulative, `<= $1`:
```sql
SELECT
  a.id            AS account_id,
  a.code,
  a.name,
  a.type,
  SUM(s.amount_cents) AS cumulative_cents
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
JOIN accounts a     ON s.account_id     = a.id
WHERE a.type IN ('ASSET', 'LIABILITY', 'EQUITY')
  AND t.is_deleted = 0
  AND t.date <= $1
GROUP BY a.id, a.code, a.name, a.type
HAVING SUM(s.amount_cents) <> 0
ORDER BY a.code
```

*Proefbalans* (`getProefbalansRows(from, to)`):
```sql
SELECT
  a.id   AS account_id,
  a.code,
  a.name,
  a.type,
  SUM(CASE WHEN s.amount_cents > 0 THEN  s.amount_cents ELSE 0 END)  AS debet_cents,
  SUM(CASE WHEN s.amount_cents < 0 THEN -s.amount_cents ELSE 0 END)  AS credit_cents,
  SUM(s.amount_cents)                                                  AS saldo_cents
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
JOIN accounts a     ON s.account_id     = a.id
WHERE t.is_deleted = 0
  AND t.date BETWEEN $1 AND $2
GROUP BY a.id, a.code, a.name, a.type
HAVING SUM(s.amount_cents) <> 0
ORDER BY a.code
```

**Error handling:** None in `grootboek.ts` — errors propagate to callers (caught in component `useEffect`). Copy same pattern: no try/catch in the lib function.

---

### `src/components/rapporten/RapportenPage.tsx` (page component, request-response)

**Analog:** `src/components/grootboek/GrootboekPage.tsx`  
**Differs from analog:** No `useParams`/`useNavigate`; adds tab state; calls three different query functions depending on active tab; Balans uses single `asOf` date instead of `from`/`to`.

**Imports pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 11–17):
```typescript
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { getGrootboekEntries, type GrootboekEntry } from '@/lib/grootboek';
import { getPresetRange, type DatePreset } from '@/lib/datePresets';
import { getAccounts } from '@/lib/accounts';
import { formatCents } from '@/lib/format';
```
> `RapportenPage.tsx` drops `useParams`, `useNavigate`, `getAccounts`. Adds imports for sub-report components and the three query functions from `@/lib/reports`.

**Tab state pattern** — new; add alongside date filter state:
```typescript
type ReportTab = 'wv' | 'balans' | 'proefbalans';
const [activeTab, setActiveTab] = useState<ReportTab>('wv');
```

**Date filter state pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 35–37):
```typescript
const [preset, setPreset] = useState<DatePreset | null>('year');
const [from, setFrom] = useState('');
const [to, setTo] = useState('');
```
> `RapportenPage.tsx` copies this block verbatim. Also adds `const [asOf, setAsOf] = useState('')` for the Balans tab.

**Fiscal year initialisation pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 46–52):
```typescript
useEffect(() => {
  if (!activeFiscalYear) return;
  const range = getPresetRange('year', activeFiscalYear);
  setPreset('year');
  setFrom(range.from);
  setTo(range.to);
}, [activeFiscalYear]);
```
> Copy verbatim. Additionally set `setAsOf(activeFiscalYear.end_date)` in the same effect.

**Data fetch pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 68–82):
```typescript
useEffect(() => {
  if (!isValidId || !from || !to) return;
  setLoading(true);
  setError(null);
  getGrootboekEntries(accountId, from, to)
    .then(data => {
      setEntries(data);
    })
    .catch(err => {
      setError(err instanceof Error ? err.message : 'Fout bij laden van boekingen.');
    })
    .finally(() => {
      setLoading(false);
    });
}, [accountId, from, to, isValidId]);
```
> Copy the `.then` / `.catch(err instanceof Error)` / `.finally` skeleton. Remove `isValidId`; deps become `[activeTab, from, to, asOf, activeFiscalYear]`.

**Preset button handler pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 85–91):
```typescript
function handlePreset(p: DatePreset) {
  if (!activeFiscalYear) return;
  const range = getPresetRange(p, activeFiscalYear);
  setPreset(p);
  setFrom(range.from);
  setTo(range.to);
}
```
> Copy verbatim into `RapportenPage.tsx`.

**Custom date handler pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 94–102):
```typescript
function handleCustomFrom(value: string) {
  setPreset(null);
  setFrom(value);
}
function handleCustomTo(value: string) {
  setPreset(null);
  setTo(value);
}
```
> Copy verbatim.

**No-fiscal-year guard pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 114–120):
```typescript
if (!activeFiscalYear) {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
    </div>
  );
}
```
> Copy verbatim.

**Preset button JSX pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 144–159):
```tsx
<div className="flex items-center gap-2">
  {(['year', 'quarter', 'month'] as DatePreset[]).map(p => (
    <button
      key={p}
      onClick={() => handlePreset(p)}
      className={`px-3 py-1.5 text-sm rounded border ${
        preset === p
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
      }`}
    >
      {PRESET_LABELS[p]}
    </button>
  ))}
</div>
```
> Copy verbatim for the W&V / Proefbalans filter bar.

**Date input JSX pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 162–177):
```tsx
<div className="flex items-center gap-2">
  <label className="text-sm text-gray-600">Van</label>
  <input
    type="date"
    value={from}
    onChange={e => handleCustomFrom(e.target.value)}
    className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
  />
  <label className="text-sm text-gray-600">t/m</label>
  <input
    type="date"
    value={to}
    onChange={e => handleCustomTo(e.target.value)}
    className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
  />
</div>
```
> Copy for W&V + Proefbalans. For Balans tab, replace with a single `<input type="date" value={asOf} onChange={...}>` labelled "Per datum".

**Loading / error JSX pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 181–186):
```tsx
{loading && (
  <p className="text-sm text-gray-500 mb-4">Laden…</p>
)}
{error && (
  <p className="text-sm text-red-600 mb-4">{error}</p>
)}
```
> Copy verbatim.

**Tab bar JSX** — new pattern (no analog); wrap entire tab + filter zone in `<div className="print:hidden">`:
```tsx
<div className="print:hidden">
  {/* Tab buttons */}
  <div className="flex gap-1 mb-4">
    {(['wv', 'balans', 'proefbalans'] as ReportTab[]).map(tab => (
      <button
        key={tab}
        onClick={() => setActiveTab(tab)}
        className={`px-4 py-2 text-sm rounded-t border-b-2 ${
          activeTab === tab
            ? 'border-blue-600 text-blue-700 font-semibold'
            : 'border-transparent text-gray-500 hover:text-gray-700'
        }`}
      >
        {TAB_LABELS[tab]}
      </button>
    ))}
  </div>

  {/* Date filter — shown/hidden per tab */}
  {activeTab !== 'balans' && (/* preset + from/to inputs */)}
  {activeTab === 'balans'  && (/* single asOf date input */)}

  {/* Afdrukken button */}
  <button onClick={() => window.print()} className="...">
    Afdrukken
  </button>
</div>
```

**Print CSS additions** (from RESEARCH.md §3 — apply to `AppShell.tsx`):
```tsx
// AppShell.tsx BEFORE:
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">
<main className="flex-1 overflow-y-auto">

// AppShell.tsx AFTER:
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">
<main className="flex-1 overflow-y-auto print:w-full print:overflow-visible">
```

---

### `src/components/rapporten/WvReport.tsx` (sub-component, grouped table)

**Analog:** `src/components/accounts/AccountsPage.tsx` (sub-component pattern, lines 48–82)  
**Differs from analog:** Props-driven read-only (no edit/delete); grouped sections with subtotal rows; sign-negation for INCOME rows.

**Props interface pattern** (modelled on `ViewRowProps`, `AccountsPage.tsx` lines 50–55):
```typescript
// AccountsPage.tsx sub-component props pattern
interface ViewRowProps {
  account: Account;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onNavigate: () => void;
}
```
> `WvReport.tsx` declares:
```typescript
import type { WvRow } from '@/lib/reports';
import { formatCents } from '@/lib/format';

interface WvReportProps {
  rows: WvRow[];
}

export function WvReport({ rows }: WvReportProps) { ... }
```

**TYPE_LABELS constant pattern** (`src/components/accounts/AccountsPage.tsx` lines 23–29):
```typescript
const TYPE_LABELS: Record<AccountType, string> = {
  ASSET: 'Activa',
  LIABILITY: 'Passiva',
  EQUITY: 'Eigen vermogen',
  INCOME: 'Omzet',
  EXPENSE: 'Kosten',
};
```
> Re-use `INCOME → 'Omzet'`, `EXPENSE → 'Kosten'` for section headers. Defined in `AccountsPage.tsx` — do NOT duplicate; import `AccountType` from `@/lib/accounts` and use same labels inline or as a local constant in the sub-component.

**Sign-convention logic to apply** (from RESEARCH.md §2.1):
```typescript
// Inside WvReport component, before render:
const incomeRows  = rows.filter(r => r.type === 'INCOME');
const expenseRows = rows.filter(r => r.type === 'EXPENSE');

const totaalOmzet  = incomeRows.reduce((sum, r)  => sum + (-r.total_cents), 0);
const totaalKosten = expenseRows.reduce((sum, r) => sum + r.total_cents, 0);
const nettoResultaat = totaalOmzet - totaalKosten;

// Display helpers:
const displayOmzet  = (r: WvRow) => -r.total_cents;  // negate INCOME
const displayKosten = (r: WvRow) =>  r.total_cents;  // EXPENSE as-is
```

**Table structure pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 191–246 — table wrapper + thead):
```tsx
<div className="border border-gray-200 rounded-lg overflow-hidden">
  <table className="w-full text-sm">
    <thead className="bg-gray-50 border-b border-gray-200">
      <tr>
        <th className="px-4 py-3 text-left font-medium text-gray-600">Code</th>
        <th className="px-4 py-3 text-left font-medium text-gray-600">Naam</th>
        <th className="px-4 py-3 text-right font-medium text-gray-600">Bedrag</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-gray-100">
      {/* section header row */}
      <tr className="bg-gray-50">
        <td colSpan={3} className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Omzet
        </td>
      </tr>
      {/* account rows */}
      {incomeRows.map(r => (
        <tr key={r.account_id} className="hover:bg-gray-50">
          <td className="px-4 py-2.5 font-mono text-xs text-gray-700">{r.code}</td>
          <td className="px-4 py-2.5 text-gray-900">{r.name}</td>
          <td className="px-4 py-2.5 text-right font-mono text-sm text-gray-900">
            {formatCents(displayOmzet(r))}
          </td>
        </tr>
      ))}
      {/* subtotal row */}
      <tr className="bg-gray-50 border-t border-gray-200 font-semibold">
        <td colSpan={2} className="px-4 py-2 text-sm text-gray-700">Totaal Omzet</td>
        <td className="px-4 py-2 text-right font-mono text-sm text-gray-900">
          {formatCents(totaalOmzet)}
        </td>
      </tr>
      {/* ... repeat for Kosten ... */}
      {/* Netto Resultaat */}
      <tr className={`border-t-2 border-gray-300 font-bold ${nettoResultaat < 0 ? 'text-red-600' : 'text-gray-900'}`}>
        <td colSpan={2} className="px-4 py-3 text-sm">Netto Resultaat</td>
        <td className="px-4 py-3 text-right font-mono text-sm">
          {formatCents(nettoResultaat)}
        </td>
      </tr>
    </tbody>
  </table>
</div>
```

**Empty state pattern** (`src/components/grootboek/GrootboekPage.tsx` lines 202–207):
```tsx
{rows.length === 0 ? (
  <tr>
    <td colSpan={3} className="px-4 py-8 text-center text-sm text-gray-400">
      Geen boekingen gevonden voor deze periode.
    </td>
  </tr>
) : ( /* normal rows */ )}
```

---

### `src/components/rapporten/BalansReport.tsx` (sub-component, grouped table)

**Analog:** Same as `WvReport.tsx` — `src/components/accounts/AccountsPage.tsx` sub-component pattern  
**Differs:** Two sections (Activa / Passiva & EV) instead of two + bottom line; `cumulative_cents` field; balance-check warning row.

**Props interface:**
```typescript
import type { BalansRow } from '@/lib/reports';
import { formatCents } from '@/lib/format';

interface BalansReportProps {
  rows: BalansRow[];
}

export function BalansReport({ rows }: BalansReportProps) { ... }
```

**Sign-convention logic** (from RESEARCH.md §2.2):
```typescript
const assetRows     = rows.filter(r => r.type === 'ASSET');
const passEVRows    = rows.filter(r => r.type === 'LIABILITY' || r.type === 'EQUITY');

const totaalActiva    = assetRows.reduce((sum, r)  => sum + r.cumulative_cents, 0);
const totaalPassivaEV = passEVRows.reduce((sum, r) => sum + (-r.cumulative_cents), 0);
const isBalanced      = totaalActiva === totaalPassivaEV;

const displayActiva   = (r: BalansRow) =>  r.cumulative_cents;
const displayPassivaEV = (r: BalansRow) => -r.cumulative_cents;
```

**Table structure:** Identical wrapper/thead pattern from `GrootboekPage.tsx` lines 191–196. Two section blocks (Activa, Passiva & Eigen Vermogen) each with subtotal rows. Add balance-check indicator:
```tsx
{!isBalanced && (
  <tr className="bg-yellow-50">
    <td colSpan={3} className="px-4 py-2 text-xs text-yellow-700 text-center">
      ⚠ Balans klopt niet — controleer uw boekingen.
    </td>
  </tr>
)}
```

---

### `src/components/rapporten/ProefbalansReport.tsx` (sub-component, flat table)

**Analog:** `src/components/grootboek/GrootboekPage.tsx` table section (lines 191–246) — flat row-per-entry, multiple numeric columns  
**Differs:** 5 columns (Code | Naam | Debet | Credit | Saldo) instead of 5 (date | omschrijving | debet | credit | saldo); no running balance; flat, no sections.

**Props interface:**
```typescript
import type { ProefbalansRow } from '@/lib/reports';
import { formatCents } from '@/lib/format';

interface ProefbalansReportProps {
  rows: ProefbalansRow[];
}

export function ProefbalansReport({ rows }: ProefbalansReportProps) { ... }
```

**Table header pattern** (adapted from `GrootboekPage.tsx` lines 193–200):
```tsx
<thead className="bg-gray-50 border-b border-gray-200">
  <tr>
    <th className="px-4 py-3 text-left font-medium text-gray-600 whitespace-nowrap">Code</th>
    <th className="px-4 py-3 text-left font-medium text-gray-600">Naam</th>
    <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Debet</th>
    <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Credit</th>
    <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Saldo</th>
  </tr>
</thead>
```

**Row pattern** (adapted from `GrootboekPage.tsx` lines 209–243):
```tsx
{rows.map(r => {
  const saldoClass = r.saldo_cents >= 0 ? 'text-gray-900' : 'text-red-600';
  return (
    <tr key={r.account_id} className="hover:bg-gray-50">
      <td className="px-4 py-2.5 font-mono text-xs text-gray-700">{r.code}</td>
      <td className="px-4 py-2.5 text-gray-900">{r.name}</td>
      <td className="px-4 py-2.5 text-right font-mono text-sm text-gray-900">
        {formatCents(r.debet_cents)}
      </td>
      <td className="px-4 py-2.5 text-right font-mono text-sm text-gray-900">
        {formatCents(r.credit_cents)}
      </td>
      <td className={`px-4 py-2.5 text-right font-mono text-sm ${saldoClass}`}>
        {formatCents(r.saldo_cents)}
      </td>
    </tr>
  );
})}
```
> Copy `text-red-600` for negative saldo exactly as `GrootboekPage.tsx` uses for negative `running_balance`.

**Totals footer row** (new; no analog — add a `<tfoot>` after `<tbody>`):
```tsx
<tfoot className="border-t-2 border-gray-300 bg-gray-50 font-semibold text-sm">
  <tr>
    <td colSpan={2} className="px-4 py-2 text-gray-700">Totaal</td>
    <td className="px-4 py-2 text-right font-mono text-gray-900">
      {formatCents(rows.reduce((s, r) => s + r.debet_cents, 0))}
    </td>
    <td className="px-4 py-2 text-right font-mono text-gray-900">
      {formatCents(rows.reduce((s, r) => s + r.credit_cents, 0))}
    </td>
    <td className="px-4 py-2 text-right font-mono text-gray-900">
      {formatCents(rows.reduce((s, r) => s + r.saldo_cents, 0))}
    </td>
  </tr>
</tfoot>
```

---

### `src/App.tsx` (MODIFY — add route)

**Analog:** `src/App.tsx` itself (lines 44–61)

**Current routes block** (`src/App.tsx` lines 48–57):
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="facturen"               element={<FacturenPage />} />
  <Route path="instellingen"           element={<SettingsPage />} />
</Route>
```

**Change:** Add one `<Route>` line between `facturen` and `instellingen`, and add one import at top:
```tsx
// Add import (follow existing import ordering — page components grouped together):
import { RapportenPage } from './components/rapporten/RapportenPage'

// Add route:
<Route path="rapporten" element={<RapportenPage />} />
```

---

### `src/components/layout/AppShell.tsx` (MODIFY — nav item + print CSS)

**Analog:** `src/components/layout/AppShell.tsx` itself (lines 14–19, 38–41, 108)

**Current navItems array** (`src/App.tsx` lines 14–19):
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Instellingen', to: '/instellingen' },
]
```

**Change 1 — insert nav item** between Facturen and Instellingen:
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },   // ← ADD
  { label: 'Instellingen', to: '/instellingen' },
]
```

**Change 2 — print CSS on `<aside>` and `<main>`** (RESEARCH.md §3.3):
```tsx
// BEFORE (AppShell.tsx line 41):
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">

// AFTER:
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">

// BEFORE (AppShell.tsx line 108):
<main className="flex-1 overflow-y-auto">

// AFTER:
<main className="flex-1 overflow-y-auto print:w-full print:overflow-visible">
```

---

## Shared Patterns

### Money formatting
**Source:** `src/lib/format.ts` lines 52–60  
**Apply to:** All report sub-components (`WvReport`, `BalansReport`, `ProefbalansReport`) and `RapportenPage`
```typescript
import { formatCents } from '@/lib/format';
// Usage: formatCents(amountInCents) → "€ 1.234,56"
// Always pass integer eurocents; function handles Dutch locale + EUR symbol.
// Negative amounts display as "€ -0,50" — no special handling needed.
```

### FiscalYear context
**Source:** `src/components/grootboek/GrootboekPage.tsx` lines 28, 46–52  
**Apply to:** `RapportenPage.tsx`
```typescript
import { useFiscalYear } from '@/contexts/FiscalYearContext';
// ...
const { activeFiscalYear } = useFiscalYear();
// Guard: if (!activeFiscalYear) return <p>Selecteer een boekjaar in de zijbalk.</p>
// Default date range: activeFiscalYear.start_date / end_date
// Default asOf: activeFiscalYear.end_date
```

### Date preset helpers
**Source:** `src/lib/datePresets.ts` lines 6–23  
**Apply to:** `RapportenPage.tsx` W&V and Proefbalans filter bars
```typescript
import { getPresetRange, type DatePreset } from '@/lib/datePresets';
// getPresetRange('year', activeFiscalYear) → { from, to }
// getPresetRange('quarter', activeFiscalYear) → { from, to }
// getPresetRange('month', activeFiscalYear) → { from, to }
```

### DB query pattern
**Source:** `src/lib/grootboek.ts` lines 25–26  
**Apply to:** `src/lib/reports.ts` all three functions
```typescript
const db = await getDb();
return db.select<T[]>(sql, params);
// No try/catch — errors propagate to callers.
// Params use positional $1, $2, $3 placeholders (Tauri SQLite plugin convention).
```

### Error state pattern
**Source:** `src/components/grootboek/GrootboekPage.tsx` lines 77–78  
**Apply to:** `RapportenPage.tsx` fetch effects
```typescript
.catch(err => {
  setError(err instanceof Error ? err.message : 'Fout bij laden.');
})
```

### Tailwind print utilities
**Source:** RESEARCH.md §3 (Tailwind v4 confirmed in `src/index.css`)  
**Apply to:** `AppShell.tsx` (`print:hidden` on `<aside>`, `print:w-full` on `<main>`), `RapportenPage.tsx` (`print:hidden` wrapper div for tabs/filter/button)
```tsx
// No custom CSS needed — Tailwind v4 print: variants work out of the box.
// Wrap entire tab+filter+print-button section in:
<div className="print:hidden"> ... </div>
```

### Path aliases
**Source:** `src/components/grootboek/GrootboekPage.tsx` lines 13–17  
**Apply to:** All new files in `src/components/rapporten/` and `src/lib/reports.ts`
```typescript
// Use @/ alias for all project imports:
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { formatCents } from '@/lib/format';
// etc.
```

---

## No Analog Found

All seven files have close analogs in the codebase. No entries in this section.

---

## Metadata

**Analog search scope:** `src/lib/`, `src/components/grootboek/`, `src/components/accounts/`, `src/components/layout/`, `src/App.tsx`  
**Files scanned:** 9 (`grootboek.ts`, `GrootboekPage.tsx`, `accounts.ts`, `AccountsPage.tsx`, `AppShell.tsx`, `App.tsx`, `format.ts`, `datePresets.ts`, `fiscalYears.ts`)  
**Pattern extraction date:** 2026-05-03
