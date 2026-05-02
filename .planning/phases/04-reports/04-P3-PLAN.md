---
phase: "04"
plan: "P3"
type: execute
wave: 3
depends_on: ["04-P1", "04-P2"]
files_modified:
  - src/components/rapporten/RapportenPage.tsx
autonomous: true
requirements: [RPT-01, RPT-02, RPT-03]

must_haves:
  truths:
    - "Rapporten page renders with three tabs: W & V (default active), Balans, Proefbalans"
    - "W&V and Proefbalans tabs share a preset+custom from/to date filter defaulting to the active fiscal year range"
    - "Balans tab has a single peildatum date picker defaulting to activeFiscalYear.end_date"
    - "Each tab shows Laden... while data fetches and Geen gegevens gevonden... when rows are empty"
    - "Afdrukken button calls window.print(); tab bar and date filter area are print:hidden; print header (report title + date range) is hidden print:block"
  artifacts:
    - path: "src/components/rapporten/RapportenPage.tsx"
      provides: "Tab orchestrator page with date filters, data fetching, and print support"
      exports: ["RapportenPage"]
  key_links:
    - from: "RapportenPage"
      to: "getWvEntries, getBalansEntries, getProefbalansEntries"
      via: "three separate useEffects, each triggered by its own date deps"
      pattern: "useEffect"
    - from: "RapportenPage"
      to: "WvReport, BalansReport, ProefbalansReport"
      via: "conditional render: {tab === 'wv' && <WvReport rows={wvRows} />}"
      pattern: "tab === 'wv'"
    - from: "Afdrukken button"
      to: "window.print()"
      via: "onClick handler"
      pattern: "window\\.print"
---

<objective>
Create `RapportenPage.tsx` — the tab orchestrator that manages date filter state, triggers data fetching for all three reports, and renders the active sub-component.

Purpose: This is the final integration point. It imports `WvReport`, `BalansReport`, and `ProefbalansReport` (P2) and the three query functions from `src/lib/reports.ts` (P1). After this plan, the Rapporten feature is fully functional.

Output: `src/components/rapporten/RapportenPage.tsx` with named export `RapportenPage`.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/ROADMAP.md
@.planning/phases/04-reports/04-CONTEXT.md
@.planning/phases/04-reports/04-UI-SPEC.md

<interfaces>
<!-- From src/lib/reports.ts (P1) — what this page imports -->
```typescript
import {
  getWvEntries, type WvRow,
  getBalansEntries, type BalansRow,
  getProefbalansEntries, type ProefbalansRow,
} from '@/lib/reports';
```

<!-- From src/contexts/FiscalYearContext.tsx — provides default date range -->
```typescript
const { activeFiscalYear } = useFiscalYear();
// activeFiscalYear?.start_date  → ISO-8601 string (fiscal year start)
// activeFiscalYear?.end_date    → ISO-8601 string (fiscal year end)
```

<!-- From src/lib/datePresets.ts — preset date range helper -->
```typescript
import { getPresetRange, type DatePreset } from '@/lib/datePresets';
// getPresetRange('year' | 'quarter' | 'month', activeFiscalYear) → { from: string, to: string }
```

<!-- From src/components/rapporten/ (P2) — sub-components -->
```typescript
import { WvReport }          from './WvReport';
import { BalansReport }      from './BalansReport';
import { ProefbalansReport } from './ProefbalansReport';
```

<!-- GrootboekPage.tsx date filter pattern — replicate exactly -->
// Preset state: useState<DatePreset | null>('year')
// On fiscal year load: getPresetRange('year', activeFiscalYear) → setFrom / setTo
// Preset buttons: px-3 py-1.5 text-sm rounded border; active = bg-blue-600 text-white border-blue-600
// Custom inputs: text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400
// PRESET_LABELS: { year: 'Dit boekjaar', quarter: 'Dit kwartaal', month: 'Deze maand' }

<!-- Tab bar pattern — from D-01, D-02 and 04-UI-SPEC.md -->
// Active tab:   border-b-2 border-blue-600 text-blue-600 font-medium px-4 py-2 text-sm
// Inactive tab: border-b-2 border-transparent text-gray-500 hover:text-gray-700 px-4 py-2 text-sm
// Tab labels:   'W & V' | 'Balans' | 'Proefbalans'
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create RapportenPage.tsx — tabs, date filters, data fetching, print support</name>
  <files>src/components/rapporten/RapportenPage.tsx</files>

  <read_first>
    - src/components/grootboek/GrootboekPage.tsx — read in full; replicate the preset+custom date filter pattern, useEffect data-loading pattern, loading/error state management, and PRESET_LABELS constant
    - src/components/rapporten/WvReport.tsx — confirm the props interface (rows: WvRow[])
    - src/components/rapporten/BalansReport.tsx — confirm the props interface (rows: BalansRow[])
    - src/components/rapporten/ProefbalansReport.tsx — confirm the props interface (rows: ProefbalansRow[])
    - .planning/phases/04-reports/04-UI-SPEC.md — read the tab bar, print button, print header, and date filter sections for exact Tailwind classes
  </read_first>

  <action>
Create `src/components/rapporten/RapportenPage.tsx`. The component manages all state and delegates rendering to the three sub-components.

**Complete implementation — write this file verbatim, then adjust if TypeScript errors appear:**

```tsx
// src/components/rapporten/RapportenPage.tsx
// Reports page: tabs for W&V, Balans, and Proefbalans.
// D-01: Single Rapporten nav item; tabs are local React state (not URL-based).
// D-02: Default tab = 'wv' (W & V).
// D-06: W&V + Proefbalans use period from/to filter; default = current fiscal year.
// D-07: Balans uses single asOf date picker; default = activeFiscalYear.end_date.
// D-08: Afdrukken calls window.print(); sidebar/controls are print:hidden.

import { useEffect, useState } from 'react';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import {
  getWvEntries,
  getBalansEntries,
  getProefbalansEntries,
  type WvRow,
  type BalansRow,
  type ProefbalansRow,
} from '@/lib/reports';
import { getPresetRange, type DatePreset } from '@/lib/datePresets';
import { WvReport }          from './WvReport';
import { BalansReport }      from './BalansReport';
import { ProefbalansReport } from './ProefbalansReport';

type Tab = 'wv' | 'balans' | 'proefbalans';

const TAB_LABELS: Record<Tab, string> = {
  wv:          'W & V',
  balans:      'Balans',
  proefbalans: 'Proefbalans',
};

const PRESET_LABELS: Record<DatePreset, string> = {
  year:    'Dit boekjaar',
  quarter: 'Dit kwartaal',
  month:   'Deze maand',
};

export function RapportenPage() {
  const { activeFiscalYear } = useFiscalYear();

  // ── Tab state (D-02: default = wv) ──
  const [tab, setTab] = useState<Tab>('wv');

  // ── Period date filter for W&V and Proefbalans (D-06) ──
  const [preset, setPreset] = useState<DatePreset | null>('year');
  const [from, setFrom] = useState('');
  const [to, setTo]     = useState('');

  // ── As-of date for Balans (D-07) ──
  const [asOf, setAsOf] = useState('');

  // ── Report data ──
  const [wvRows,          setWvRows]          = useState<WvRow[]>([]);
  const [balansRows,      setBalansRows]       = useState<BalansRow[]>([]);
  const [proefbalansRows, setProefbalansRows]  = useState<ProefbalansRow[]>([]);

  // ── Per-report loading + error states ──
  const [wvLoading,          setWvLoading]          = useState(false);
  const [balansLoading,      setBalansLoading]       = useState(false);
  const [proefbalansLoading, setProefbalansLoading]  = useState(false);
  const [wvError,            setWvError]             = useState<string | null>(null);
  const [balansError,        setBalansError]          = useState<string | null>(null);
  const [proefbalansError,   setProefbalansError]    = useState<string | null>(null);

  // ── Initialise date ranges when fiscal year becomes available ──
  useEffect(() => {
    if (!activeFiscalYear) return;
    const range = getPresetRange('year', activeFiscalYear);
    setPreset('year');
    setFrom(range.from);
    setTo(range.to);
    setAsOf(activeFiscalYear.end_date);
  }, [activeFiscalYear]);

  // ── Fetch W&V whenever from/to changes ──
  useEffect(() => {
    if (!from || !to) return;
    setWvLoading(true);
    setWvError(null);
    getWvEntries(from, to)
      .then(setWvRows)
      .catch(err => setWvError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setWvLoading(false));
  }, [from, to]);

  // ── Fetch Balans whenever asOf changes ──
  useEffect(() => {
    if (!asOf) return;
    setBalansLoading(true);
    setBalansError(null);
    getBalansEntries(asOf)
      .then(setBalansRows)
      .catch(err => setBalansError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setBalansLoading(false));
  }, [asOf]);

  // ── Fetch Proefbalans whenever from/to changes ──
  useEffect(() => {
    if (!from || !to) return;
    setProefbalansLoading(true);
    setProefbalansError(null);
    getProefbalansEntries(from, to)
      .then(setProefbalansRows)
      .catch(err => setProefbalansError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setProefbalansLoading(false));
  }, [from, to]);

  // ── Handlers: preset buttons ──
  function handlePreset(p: DatePreset) {
    if (!activeFiscalYear) return;
    const range = getPresetRange(p, activeFiscalYear);
    setPreset(p);
    setFrom(range.from);
    setTo(range.to);
  }

  // ── Handlers: custom date inputs ──
  function handleCustomFrom(value: string) {
    setPreset(null);
    setFrom(value);
  }
  function handleCustomTo(value: string) {
    setPreset(null);
    setTo(value);
  }

  // ── Guard: no active fiscal year ──
  if (!activeFiscalYear) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
      </div>
    );
  }

  // ── Derived: print header strings ──
  const reportTitle = tab === 'wv'
    ? 'Winst- en Verliesrekening'
    : tab === 'balans'
    ? 'Balans'
    : 'Proefbalans';

  const dateRangeLabel = tab === 'balans'
    ? `Peildatum: ${asOf}`
    : `Periode: ${from} t/m ${to}`;

  // ── Derived: active tab's loading and error ──
  const loading = tab === 'wv' ? wvLoading : tab === 'balans' ? balansLoading : proefbalansLoading;
  const error   = tab === 'wv' ? wvError   : tab === 'balans' ? balansError   : proefbalansError;

  return (
    <div className="max-w-5xl mx-auto p-6">

      {/* Print header — hidden on screen, visible when printing (D-08) */}
      <div className="hidden print:block mb-4">
        <h2 className="text-lg font-bold">{reportTitle}</h2>
        <p className="text-sm text-gray-600">{dateRangeLabel}</p>
      </div>

      {/* Page header */}
      <div className="flex items-center justify-between mb-6 print:hidden">
        <h1 className="text-xl font-semibold text-gray-900">Rapporten</h1>
        <button
          onClick={() => window.print()}
          className="print:hidden px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          Afdrukken
        </button>
      </div>

      {/* Tab bar (D-01, D-02) — hidden when printing */}
      <div className="border-b border-gray-200 mb-6 print:hidden">
        <nav className="flex gap-0 -mb-px">
          {(['wv', 'balans', 'proefbalans'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                tab === t
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </nav>
      </div>

      {/* Date filter — hidden when printing (D-06, D-07) */}
      <div className="mb-6 print:hidden">
        {tab !== 'balans' ? (
          /* Period filter: preset buttons + custom from/to — for W&V and Proefbalans */
          <div className="flex flex-wrap items-center gap-3">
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
          </div>
        ) : (
          /* As-of date picker — for Balans only (D-07) */
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Peildatum</label>
            <input
              type="date"
              value={asOf}
              onChange={e => setAsOf(e.target.value)}
              className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
        )}
      </div>

      {/* Loading / error states */}
      {loading && (
        <p className="text-sm text-gray-500 mb-4">Laden...</p>
      )}
      {error && (
        <p className="text-sm text-red-600 mb-4">{error}</p>
      )}

      {/* Report content — render active tab's sub-component */}
      {!loading && !error && (
        <>
          {tab === 'wv'          && <WvReport          rows={wvRows} />}
          {tab === 'balans'      && <BalansReport      rows={balansRows} />}
          {tab === 'proefbalans' && <ProefbalansReport rows={proefbalansRows} />}
        </>
      )}

    </div>
  );
}
```
  </action>

  <verify>
    <automated>cd /Users/304390/Documents/dev/github/taxy && npx tsc --noEmit 2>&1 | head -30</automated>
  </verify>

  <acceptance_criteria>
    - `ls src/components/rapporten/RapportenPage.tsx` → file exists
    - `grep "export function RapportenPage" src/components/rapporten/RapportenPage.tsx` → 1 match
    - `grep -c "useEffect" src/components/rapporten/RapportenPage.tsx` → at least 4 (1 for init, 1 for W&V, 1 for Balans, 1 for Proefbalans)
    - `grep "getWvEntries\|getBalansEntries\|getProefbalansEntries" src/components/rapporten/RapportenPage.tsx` → 3 matches (one call per function)
    - `grep "window\.print()" src/components/rapporten/RapportenPage.tsx` → 1 match
    - `grep "hidden print:block" src/components/rapporten/RapportenPage.tsx` → 1 match (print header div)
    - `grep -c "print:hidden" src/components/rapporten/RapportenPage.tsx` → at least 3 (page header, tab bar, date filter)
    - `grep "tab === 'wv'" src/components/rapporten/RapportenPage.tsx` → at least 2 matches (tab render + reportTitle derivation)
    - `grep "Peildatum" src/components/rapporten/RapportenPage.tsx` → at least 2 matches (label + dateRangeLabel string)
    - `grep "Dit boekjaar\|Dit kwartaal\|Deze maand" src/components/rapporten/RapportenPage.tsx` → 3 matches (PRESET_LABELS)
    - `grep "Selecteer een boekjaar" src/components/rapporten/RapportenPage.tsx` → 1 match (guard for missing fiscal year)
    - `grep "Laden\.\.\." src/components/rapporten/RapportenPage.tsx` → 1 match
    - `npx tsc --noEmit` → exits 0 (0 errors, all 7 files compile cleanly)
  </acceptance_criteria>

  <done>
    `RapportenPage.tsx` exists with named export `RapportenPage`. Tabs default to `wv`. W&V and Proefbalans use the preset+custom period filter; Balans uses the asOf date picker. Data is fetched in separate `useEffect` hooks. Print header is `hidden print:block`; controls are `print:hidden`. `npx tsc --noEmit` exits 0 across all modified files.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| User date inputs → query functions | From/to/asOf strings from `<input type="date">` are passed to getWvEntries/getBalansEntries/getProefbalansEntries |
| query functions → SQLite | Parameterized — handled at the P1 data layer |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-04-P3-01 | Tampering | Date inputs → SQL params | accept | `<input type="date">` produces ISO-8601 strings (browser-validated format). These are passed as positional params to `db.select()` in P1 — no string interpolation into SQL. Browser constrains input to valid date format. |
| T-04-P3-02 | Information Disclosure | RapportenPage | accept | Local desktop app (eenmanszaak); financial data is shown only to the device owner; no network layer; no auth surface on this screen. |
| T-04-P3-03 | Spoofing | XSS via report data | accept | All data rendered via React JSX — `{row.name}`, `{reportTitle}` etc. are auto-escaped by React. No `dangerouslySetInnerHTML`. |
| T-04-P3-04 | Denial of Service | Three concurrent useEffects on date change | accept | SQLite queries are fast on local disk (< 50ms typical); all three queries run on filter change; no debounce needed for a local desktop app with no network latency. |
</threat_model>

<verification>
```bash
# File exists with named export
grep "export function RapportenPage" src/components/rapporten/RapportenPage.tsx

# All 3 query functions called
grep "getWvEntries\|getBalansEntries\|getProefbalansEntries" src/components/rapporten/RapportenPage.tsx

# Print support present
grep "window\.print\|hidden print:block\|print:hidden" src/components/rapporten/RapportenPage.tsx

# Full TypeScript clean build across all 7 modified files
npx tsc --noEmit
# Expected: exit 0, 0 errors
```
</verification>

<success_criteria>
`RapportenPage.tsx` exists, compiles cleanly, and wires all three report sub-components with correct date filtering, data fetching, loading states, and print support. `npx tsc --noEmit` exits 0 with no errors across the entire project. The `/rapporten` route is reachable in the app.
</success_criteria>

<output>
After completion, create `.planning/phases/04-reports/04-P3-SUMMARY.md` using the template at `.github/get-shit-done/templates/summary.md`.
</output>
