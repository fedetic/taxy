# Phase 5: BTW Engine — Pattern Map

**Mapped:** 2026-05-02  
**Files analyzed:** 11  
**Analogs found:** 10 / 11 (vitest.config.ts has no analog — new infrastructure)

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/btw.ts` | service/lib | CRUD + batch aggregation | `src/lib/reports.ts` | exact |
| `src/lib/btw.test.ts` | test | batch | n/a — no test infra exists | none |
| `src/components/btw/BtwPage.tsx` | component (page) | request-response | `src/components/rapporten/RapportenPage.tsx` | exact |
| `src/components/btw/AangifteForm.tsx` | component (display) | request-response | `src/components/rapporten/WvReport.tsx` | exact |
| `src/components/btw/KorIndicator.tsx` | component (indicator) | request-response | `src/components/rapporten/BalansReport.tsx` (inline warning) | role-match |
| `src/components/btw/PeriodSelector.tsx` | component (nav control) | request-response | `src/components/grootboek/GrootboekPage.tsx` (date filter row) | role-match |
| `src/components/btw/KorIndicator.test.tsx` | test | batch | n/a — no test infra exists | none |
| `src/App.tsx` | config/router | request-response | `src/App.tsx` (self — modify) | self |
| `src/components/layout/AppShell.tsx` | layout | request-response | `src/components/layout/AppShell.tsx` (self — modify) | self |
| `vitest.config.ts` | config | n/a | `vite.config.ts` (structural reference only) | partial |
| `src-tauri/migrations/004_btw_account_codes.sql` | migration | batch | `src-tauri/migrations/003_seed_rekeningschema.sql` | role-match |

---

## Pattern Assignments

---

### `src/lib/btw.ts` (service/lib, batch aggregation)

**Analog:** `src/lib/reports.ts`

**Imports pattern** (`src/lib/reports.ts` lines 1–5):
```typescript
// src/lib/btw.ts — copy this import block exactly
import { getDb } from './db';
```

**Interface pattern** (`src/lib/reports.ts` lines 7–30) — model your interfaces after this style:
```typescript
// reports.ts defines typed row shapes for each query result.
// btw.ts must define:

export interface BtwPeriodRow {
  id: number;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  status: 'draft' | 'final' | 'submitted';
  r1a_omzet: number | null;          // NULL when status = 'draft'
  r1a_btw: number | null;
  r1b_omzet: number | null;
  r1b_btw: number | null;
  r1e_omzet: number | null;
  r5b_voorbelasting: number | null;
  r5a_subtotaal: number | null;
  r5c_subtotaal: number | null;
  locked_at: string | null;
  submitted_at: string | null;
}

export interface BtwRubrieken {
  r1a_omzet: number;          // eurocents, absolute value
  r1a_btw: number;
  r1b_omzet: number;
  r1b_btw: number;
  r1e_omzet: number;          // 0% / vrijgesteld
  r5b_voorbelasting: number;  // inkoop BTW (debit, already positive)
  r5a_subtotaal: number;      // r1a_btw + r1b_btw
  r5c_subtotaal: number;      // positive = te betalen, negative = terug te vragen
}
```

**Core query pattern** (`src/lib/reports.ts` lines 36–55) — copy the `async function + db.select + parameterized SQL` structure:
```typescript
// Exact pattern to copy — note: $1/$2 positional params, typed generic on db.select
export async function getWvEntries(
  from: string,  // ISO-8601 YYYY-MM-DD
  to: string,
): Promise<WvRow[]> {
  const db = await getDb();
  return db.select<WvRow[]>(
    `SELECT a.id as account_id, a.code, a.name, a.type,
            SUM(s.amount_cents) as total_cents
     FROM transactions t
     JOIN splits s ON s.transaction_id = t.id
     JOIN accounts a ON s.account_id = a.id
     WHERE t.is_deleted = 0
       AND t.date BETWEEN $1 AND $2
       AND a.type IN ('INCOME', 'EXPENSE')
     GROUP BY a.id, a.code, a.name, a.type
     HAVING SUM(s.amount_cents) <> 0
     ORDER BY a.code`,
    [from, to],
  );
}
```

**BTW live aggregation SQL** (RESEARCH.md §2 — exact SQL to implement in `LIVE_RUBRIEK_SQL` constant):
```typescript
// Named constant pattern — define SQL as a module-level const then pass to db.select
const LIVE_RUBRIEK_SQL = `
  SELECT
      COALESCE(s.btw_code, a.btw_code) AS btw_tag,
      a.type                            AS account_type,
      SUM(s.amount_cents)               AS total_cents
  FROM splits s
  JOIN transactions t ON s.transaction_id = t.id
  JOIN accounts     a ON s.account_id     = a.id
  WHERE t.is_deleted = 0
    AND t.date BETWEEN $1 AND $2
    AND COALESCE(s.btw_code, a.btw_code) IN (
        'HOOG_VERK_21', 'LAAG_VERK_9', 'GEEN_VERK_0', 'HOOG_INK_21', 'LAAG_INK_9'
    )
  GROUP BY btw_tag, account_type
`;

interface AggRow {
  btw_tag: string;
  account_type: string;
  total_cents: number;
}
```

**Write/execute pattern** (`src/lib/fiscalYears.ts` lines 28–38) — for INSERT OR IGNORE and UPDATE:
```typescript
// fiscalYears.ts — execute() for writes (no return value), select() for reads
await db.execute(
  'INSERT INTO fiscal_years (year, start_date, end_date, is_closed) VALUES ($1, $2, $3, 0)',
  [year, startDate, endDate]
);
// Then verify with a subsequent db.select() if a return value is needed
const rows = await db.select<FiscalYear[]>(
  'SELECT id, year, start_date, end_date, is_closed FROM fiscal_years WHERE year = $1',
  [year]
);
return rows[0];
```

**Key deviation from analog:** `btw.ts` includes pure TypeScript helper functions (`getQuarterDateRange`, `getCurrentQuarter`, `getBtwDeadline`, `getDaysUntilDeadline`, `mapRowsToRubrieken`, `statusLabel`, `statusBadgeClass`) in addition to DB query functions. `reports.ts` has only DB functions. This is intentional — co-locate all BTW logic in one file per the architecture plan.

---

### `src/lib/btw.test.ts` (test, batch)

**Analog:** None — no test infrastructure exists yet. Vitest must be installed first.

**Pattern to use (from RESEARCH.md):** Pure function tests only. No DB mocking needed because the test file targets only the pure helper functions:
- `getQuarterDateRange(year, quarter)`
- `getCurrentQuarter()`
- `getBtwDeadline(year, quarter)`
- `getDaysUntilDeadline(year, quarter)`
- `mapRowsToRubrieken(rows)` (if exported)
- `statusLabel` / `statusBadgeClass` objects

**Vitest test structure to use:**
```typescript
// src/lib/btw.test.ts
import { describe, it, expect } from 'vitest';
import { getQuarterDateRange, getBtwDeadline, getCurrentQuarter } from './btw';

describe('getQuarterDateRange', () => {
  it('Q1 returns Jan 1 to Mar 31', () => {
    expect(getQuarterDateRange(2025, 1)).toEqual({ from: '2025-01-01', to: '2025-03-31' });
  });
  it('Q4 returns Oct 1 to Dec 31', () => {
    expect(getQuarterDateRange(2025, 4)).toEqual({ from: '2025-10-01', to: '2025-12-31' });
  });
});

describe('getBtwDeadline', () => {
  it('Q1 2025 deadline is April 30 2025', () => {
    expect(getBtwDeadline(2025, 1)).toEqual(new Date(2025, 4, 0)); // Apr 30
  });
  it('Q4 2025 deadline is January 31 2026', () => {
    expect(getBtwDeadline(2025, 4)).toEqual(new Date(2026, 1, 0)); // Jan 31
  });
});
```

---

### `src/components/btw/BtwPage.tsx` (component/page, request-response)

**Analog:** `src/components/rapporten/RapportenPage.tsx`

**Imports pattern** (`RapportenPage.tsx` lines 1–13):
```typescript
import { useState, useEffect } from 'react';
// NOTE: BtwPage does NOT import useFiscalYear — BTW uses calendar year (D-07/Pitfall 6)
import {
  ensureBtwPeriod, getBtwPeriod, calcRubriekenLive, lockBtwPeriod,
  submitBtwPeriod, getKorOmzetAnnual, getCurrentQuarter, getDaysUntilDeadline,
  statusLabel, statusBadgeClass,
} from '../../lib/btw';
import type { BtwPeriodRow, BtwRubrieken } from '../../lib/btw';
import { PeriodSelector }  from './PeriodSelector';
import { AangifteForm }    from './AangifteForm';
import { KorIndicator }    from './KorIndicator';
```

**State pattern** (`RapportenPage.tsx` lines 21–42) — one state per data concern, separate loading and error:
```typescript
// RapportenPage.tsx — exact state shape to mirror in BtwPage:
const [tab, setTab]               = useState<ReportTab>('wv');
const [from, setFrom]             = useState('');
const [to, setTo]                 = useState('');
const [wvRows, setWvRows]         = useState<WvRow[]>([]);
const [wvLoading, setWvLoading]   = useState(false);
const [error, setError]           = useState<string | null>(null);
```

**useEffect data-load pattern** (`RapportenPage.tsx` lines 55–63):
```typescript
// Pattern: guard on dependency, set loading, call lib function, .catch with error message, .finally
useEffect(() => {
  if (!from || !to) return;           // guard
  setWvLoading(true);
  setError(null);
  getWvEntries(from, to)
    .then(setWvRows)
    .catch(err => setError(err instanceof Error ? err.message : 'Fout bij laden.'))
    .finally(() => setWvLoading(false));
}, [from, to]);
```

**Page container JSX** (`RapportenPage.tsx` lines 104–105):
```tsx
return (
  <div className="max-w-5xl mx-auto p-6">
    {/* Page header */}
    <div className="flex items-center justify-between mb-4">
      <h1 className="text-xl font-bold text-gray-900">BTW Aangifte</h1>
    </div>
    {/* error */}
    {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
    {/* ... */}
  </div>
);
```

**Loading inline** (`RapportenPage.tsx` lines 202–210):
```tsx
{tab === 'wv' && (
  wvLoading ? <p className="text-sm text-gray-500">Laden...</p> : <WvReport rows={wvRows} />
)}
```

**Key deviations from analog:**
- No `useFiscalYear()` — BTW uses calendar year, not fiscal year
- No tab bar — single view per quarter
- Has action buttons ("Vergrendelen", "Markeer als Ingediend") which rapporten has no equivalent for
- Quarter/year state instead of date range state
- `ensureBtwPeriod()` called on every mount/quarter-change (auto-create D-04)
- Deadline countdown in the header (pure TS, no DB call)

---

### `src/components/btw/AangifteForm.tsx` (component/display, request-response)

**Analog:** `src/components/rapporten/WvReport.tsx`

**Imports pattern** (`WvReport.tsx` lines 1–7):
```typescript
import { WvRow } from '../../lib/reports';
import { formatCents } from '../../lib/format';
// btw equivalent:
import type { BtwRubrieken } from '../../lib/btw';
import { formatCents } from '../../lib/format';
```

**Props interface pattern** (`WvReport.tsx` lines 9–11):
```typescript
interface WvReportProps {
  rows: WvRow[];
}
// btw equivalent:
interface AangifteFormProps {
  rubrieken: BtwRubrieken;
  status: 'draft' | 'final' | 'submitted';
}
```

**Empty guard pattern** (`WvReport.tsx` lines 14–19):
```tsx
if (rows.length === 0) {
  return (
    <p className="text-sm text-gray-400 py-8 text-center">
      Geen gegevens gevonden voor de geselecteerde periode.
    </p>
  );
}
// btw equivalent: no empty guard needed — rubrieken always has 0-values for draft, not empty
```

**Table structure pattern** (`WvReport.tsx` lines 30–87) — bordered rounded table with section headers:
```tsx
<div className="border border-gray-200 rounded-lg overflow-hidden">
  <table className="w-full text-sm">
    <tbody className="divide-y divide-gray-100">

      {/* Section header row */}
      <tr>
        <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
          Rubriek 1 — Prestaties binnenland
        </td>
      </tr>

      {/* Data row */}
      <tr className="hover:bg-gray-50">
        <td className="px-4 py-2 text-gray-500 font-mono text-xs w-10">1a</td>
        <td className="px-4 py-2 text-gray-700">Leveringen/diensten belast met hoog tarief</td>
        <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(rubrieken.r1a_omzet)}</td>
        <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(rubrieken.r1a_btw)}</td>
      </tr>

      {/* Totaal row */}
      <tr className="border-t-2 border-gray-400">
        <td className="px-4 py-2 font-bold text-base text-gray-900">Netto Resultaat</td>
        <td className={`px-4 py-2 text-right font-bold font-mono text-base ${nettoResultaat >= 0 ? 'text-green-700' : 'text-red-600'}`}>
          {formatCents(nettoResultaat)}
        </td>
      </tr>
    </tbody>
  </table>
</div>
```

**Key deviations from analog:**
- Table has 4 columns: rubriek-code, omschrijving, bedrag (excl. BTW), BTW-bedrag — not 2
- `r5c` row requires conditional label: positive → "Te betalen", negative → "Terug te vragen" (green text for terug)
- No section filtering needed — all rubrieken are always shown in fixed official OB-aangifte order
- `status` prop used to show a "Concept" watermark or badge — no equivalent in WvReport

---

### `src/components/btw/KorIndicator.tsx` (component/indicator, request-response)

**Analog:** `src/components/rapporten/BalansReport.tsx` (inline warning banner at lines 31–35)

**Warning banner pattern** (`BalansReport.tsx` lines 29–36):
```tsx
// BalansReport.tsx — this is the existing inline warning pattern to promote into its own component:
return (
  <div className="space-y-4">
    {!balanced && (
      <p className="text-orange-600 text-sm">
        Let op: activa en passiva zijn niet in balans.
      </p>
    )}
    {/* ... rest of content */}
  </div>
);
```

**Promoted component pattern** — KorIndicator extends this into a standalone component with two severity levels:
```tsx
// src/components/btw/KorIndicator.tsx
import { formatCents } from '../../lib/format';

const KOR_ORANGE_CENTS = 18_000_00; // €18,000.00
const KOR_RED_CENTS    = 20_000_00; // €20,000.00

interface KorIndicatorProps {
  annualOmzetCents: number;
  year: number;
}

export function KorIndicator({ annualOmzetCents, year }: KorIndicatorProps) {
  if (annualOmzetCents <= KOR_ORANGE_CENTS) return null;   // geen banner

  const isOver = annualOmzetCents > KOR_RED_CENTS;
  const colorClass = isOver
    ? 'bg-red-50 border-red-300 text-red-700'
    : 'bg-orange-50 border-orange-300 text-orange-700';
  const label = isOver
    ? 'KOR-drempel overschreden'
    : 'Bijna KOR-drempel bereikt';

  return (
    <div className={`border rounded-lg px-4 py-3 text-sm mb-4 ${colorClass}`}>
      <span className="font-semibold">{label}</span>
      {' — '}Jaarlijkse omzet {year}: {formatCents(annualOmzetCents)}
    </div>
  );
}
```

**Key deviations from analog:**
- Standalone component (not inline JSX)
- Two threshold levels (orange/red) vs one (orange-only in BalansReport)
- Returns `null` when threshold not reached — BalansReport always renders
- Shows formatted amount alongside the label

---

### `src/components/btw/PeriodSelector.tsx` (component/nav control, request-response)

**Analog:** `src/components/grootboek/GrootboekPage.tsx` (date filter row, lines 143–178)

**Preset button row pattern** (`GrootboekPage.tsx` lines 143–159):
```tsx
{/* Date filter bar (D-02) */}
<div className="flex flex-wrap items-center gap-3 mb-6">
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
</div>
```

**Quarter nav adapted pattern** — PeriodSelector replaces preset buttons with prev/next arrows + label:
```tsx
// src/components/btw/PeriodSelector.tsx
import { getCurrentQuarter } from '../../lib/btw';

interface PeriodSelectorProps {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  onChange: (year: number, quarter: 1 | 2 | 3 | 4) => void;
}

export function PeriodSelector({ year, quarter, onChange }: PeriodSelectorProps) {
  const cur = getCurrentQuarter();
  const isAtCurrent = year === cur.year && quarter === cur.quarter;

  function goPrev() {
    if (quarter === 1) onChange(year - 1, 4);
    else onChange(year, (quarter - 1) as 1 | 2 | 3 | 4);
  }

  function goNext() {
    if (isAtCurrent) return;                               // D-09: no future quarters
    if (quarter === 4) onChange(year + 1, 1);
    else onChange(year, (quarter + 1) as 1 | 2 | 3 | 4);
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={goPrev}
        className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
      >
        ‹
      </button>
      <span className="text-sm font-medium text-gray-900 w-20 text-center">
        Q{quarter} {year}
      </span>
      <button
        onClick={goNext}
        disabled={isAtCurrent}
        className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        ›
      </button>
    </div>
  );
}
```

**Key deviations from analog:**
- Prev/next navigation instead of preset buttons
- `disabled` on Next when at current quarter (D-09)
- Pure props-down component — no internal state, no DB access

---

### `src/components/btw/KorIndicator.test.tsx` (test, batch)

**Analog:** None — no test infrastructure exists yet.

**Pattern to use:**
```tsx
// src/components/btw/KorIndicator.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { KorIndicator } from './KorIndicator';

describe('KorIndicator', () => {
  it('renders nothing below orange threshold', () => {
    const { container } = render(
      <KorIndicator annualOmzetCents={1_500_000} year={2025} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders orange warning between €18K and €20K', () => {
    render(<KorIndicator annualOmzetCents={1_900_000} year={2025} />);
    expect(screen.getByText(/Bijna KOR-drempel bereikt/)).toBeTruthy();
  });

  it('renders red error above €20K', () => {
    render(<KorIndicator annualOmzetCents={2_100_000} year={2025} />);
    expect(screen.getByText(/KOR-drempel overschreden/)).toBeTruthy();
  });
});
```

**Note:** Requires `@testing-library/react` and `@testing-library/jest-dom` to be installed in Wave 0.

---

### `src/App.tsx` (router config — modify existing)

**Self-analog:** `src/App.tsx` lines 49–63

**Existing route block to extend** (`App.tsx` lines 49–62):
```tsx
// App.tsx — current route block (the pattern to extend)
<FiscalYearProvider>
  <HashRouter>
    <Routes>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Navigate to="/journal" replace />} />
        <Route path="journal"                element={<JournalPage />} />
        <Route path="accounts"               element={<AccountsPage />} />
        <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
        <Route path="facturen"               element={<FacturenPage />} />
        <Route path="rapporten"              element={<RapportenPage />} />
        <Route path="instellingen"           element={<SettingsPage />} />
      </Route>
    </Routes>
  </HashRouter>
</FiscalYearProvider>
```

**Change required:**
1. Add import: `import { BtwPage } from './components/btw/BtwPage'`
2. Add route after `rapporten`: `<Route path="btw-aangifte" element={<BtwPage />} />`

**Pattern note:** Route path uses kebab-case (`btw-aangifte`), matching the existing `grootboek/:accountId` pattern. No hash prefix — HashRouter handles that.

---

### `src/components/layout/AppShell.tsx` (layout — modify existing)

**Self-analog:** `src/components/layout/AppShell.tsx` lines 14–20

**Existing navItems array** (`AppShell.tsx` lines 14–20):
```typescript
// Current navItems — the exact array to modify
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'Instellingen', to: '/instellingen' },
]
```

**Change required** — insert one object between Rapporten and Instellingen:
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',       to: '/journal' },
  { label: 'Rekeningen',    to: '/accounts' },
  { label: 'Facturen',      to: '/facturen' },
  { label: 'Rapporten',     to: '/rapporten' },
  { label: 'BTW Aangifte',  to: '/btw-aangifte' },   // ← ADD THIS
  { label: 'Instellingen',  to: '/instellingen' },
]
```

**NavLink render pattern** (`AppShell.tsx` lines 54–68) — unchanged, no modifications needed:
```tsx
// NavLink pattern renders automatically from the navItems array — no changes needed here
{navItems.map((item) => (
  <NavLink
    key={item.to}
    to={item.to}
    className={({ isActive }) =>
      `flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors ${
        isActive
          ? 'bg-blue-600 text-white'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`
    }
  >
    {item.label}
  </NavLink>
))}
```

---

### `vitest.config.ts` (config — new file)

**Analog:** `vite.config.ts` (structural reference only — no vitest config exists in the project)

**Vite config structure to mirror** (`vite.config.ts` lines 1–34):
```typescript
// vite.config.ts — the existing config this new file must co-exist with
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(async () => ({
  plugins: [ tailwindcss(), react() ],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  // ... server config
}))
```

**Vitest config to create:**
```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',            // needed for KorIndicator.test.tsx (DOM)
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
```

**Note:** `tailwindcss()` plugin is intentionally excluded from vitest config — it is a Vite dev/build plugin, not needed in the test runner. The `@` alias MUST match `vite.config.ts` exactly.

---

### `src-tauri/migrations/004_btw_account_codes.sql` (migration, batch)

**Analog:** `src-tauri/migrations/003_seed_rekeningschema.sql` (lines 1–6)

**Migration header pattern** (`003_seed_rekeningschema.sql` lines 1–6):
```sql
-- Migration 003: Seed the Dutch rekeningschema (51 accounts).
-- INSERT OR IGNORE is idempotent — safe to run on an existing DB.
-- 11 accounts are is_system=1 (cannot be deleted, only renamed).
-- 4 BTW accounts have btw_code pre-linked per D-02.

INSERT OR IGNORE INTO accounts (code, name, type, is_system, btw_code) VALUES
```

**UPDATE idempotency pattern** — migration 004 uses `AND btw_code IS NULL` guard instead of `INSERT OR IGNORE`:
```sql
-- Migration 004: Tag income accounts with btw_code for BTW aggregation.
-- Uses AND btw_code IS NULL to be idempotent — safe to re-run.
-- GEEN_VERK_0 cannot be set at account level (CHECK constraint in migration 002
--   allows only: HOOG_INK_21, LAAG_INK_9, HOOG_VERK_21, LAAG_VERK_9).
-- Splits for 0% sales (rubriek 1e) must be tagged GEEN_VERK_0 at split level.

UPDATE accounts SET btw_code = 'HOOG_VERK_21'
  WHERE code IN ('5000', '5100') AND btw_code IS NULL;

UPDATE accounts SET btw_code = 'LAAG_VERK_9'
  WHERE code IN ('5010', '5110') AND btw_code IS NULL;
```

**Key deviation from analog:** Uses `UPDATE` not `INSERT OR IGNORE` — rows already exist from migration 003, they just need their `btw_code` column populated. The `AND btw_code IS NULL` guard ensures idempotency.

---

## Shared Patterns

### DB Access
**Source:** `src/lib/db.ts` lines 20–32  
**Apply to:** `src/lib/btw.ts` (all query functions)
```typescript
// Every query function starts with this exact line — no exceptions
const db = await getDb();
// db.select<TypedArray[]>(SQL, [params]) for reads
// db.execute(SQL, [params])             for writes (INSERT, UPDATE)
```

### Money Formatting
**Source:** `src/lib/format.ts` lines 52–60  
**Apply to:** `AangifteForm.tsx`, `KorIndicator.tsx`
```typescript
// ALL money display goes through formatCents — never manual string formatting
import { formatCents } from '../../lib/format';
// formatCents(1234567)  → "€ 12.345,67"
// formatCents(-50)      → "€ -0,50"
```

### Sign Convention — Revenue Splits Are Negative
**Source:** `src/lib/reports.ts` line 3 comment + `src/components/rapporten/WvReport.tsx` lines 25–27  
**Apply to:** `src/lib/btw.ts` (`mapRowsToRubrieken` function)
```typescript
// reports.ts: "positive amount_cents = debit; negative = credit"
// WvReport.tsx — negates INCOME rows for display:
const totalOmzet = omzetRows.reduce((sum, r) => sum + (-r.total_cents), 0);
// btw.ts equivalent: use Math.abs() for INCOME and LIABILITY splits
const r1a_btw   = Math.abs(get('HOOG_VERK_21', 'LIABILITY'));
const r1a_omzet = Math.abs(get('HOOG_VERK_21', 'INCOME'));
```

### Error State Pattern
**Source:** `src/components/rapporten/RapportenPage.tsx` lines 62 + 199  
**Apply to:** `BtwPage.tsx`
```typescript
// In useEffect catch block:
.catch(err => setError(err instanceof Error ? err.message : 'Fout bij laden.'))

// In JSX:
{error && <p className="text-red-600 text-sm mb-4">{error}</p>}
```

### Loading State Pattern
**Source:** `src/components/rapporten/RapportenPage.tsx` lines 203–210  
**Apply to:** `BtwPage.tsx`
```tsx
// Inline ternary — no spinner component, just text
{loading ? <p className="text-sm text-gray-500">Laden...</p> : <AangifteForm rubrieken={rubrieken} status={period?.status ?? 'draft'} />}
```

### Path Alias
**Source:** `src/components/layout/AppShell.tsx` lines 6–7 + `vite.config.ts` lines 13–15  
**Apply to:** All new `src/components/btw/*.tsx` files
```typescript
// AppShell.tsx uses @/ alias — btw components may use either @/ or relative paths
// Convention: components in the SAME folder use relative ('../lib/btw')
// Components referencing sibling folders use @/ ('@/lib/btw')
import { useFiscalYear } from '@/contexts/FiscalYearContext'  // cross-folder: @/
import { formatCents }   from '../../lib/format';              // relative also fine
```

### Parameterized SQL
**Source:** `src/lib/reports.ts` lines 41–54  
**Apply to:** `src/lib/btw.ts` (all SQL)
```typescript
// Always use positional $1, $2, ... params — never string interpolation
// TypeScript plugin-sql does NOT support named params
db.select<Row[]>('SELECT ... WHERE date BETWEEN $1 AND $2', [from, to])
db.execute('INSERT OR IGNORE INTO btw_periods (year, quarter) VALUES ($1, $2)', [year, quarter])
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `src/lib/btw.test.ts` | test | batch | No test infrastructure exists in the project — Vitest not yet installed |
| `src/components/btw/KorIndicator.test.tsx` | test | batch | Same — no test infrastructure; also requires `@testing-library/react` |
| `vitest.config.ts` | config | n/a | No test config exists; use RESEARCH.md + vite.config.ts structural reference |

---

## Metadata

**Analog search scope:** `src/lib/`, `src/components/rapporten/`, `src/components/grootboek/`, `src/components/layout/`, `src/App.tsx`, `src-tauri/migrations/`, `vite.config.ts`, `package.json`  
**Files scanned:** 13 source files read in full  
**Pattern extraction date:** 2026-05-02
