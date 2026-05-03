---
phase: "04"
plan: "P2"
type: execute
wave: 2
depends_on: ["04-P1"]
files_modified:
  - src/components/rapporten/WvReport.tsx
  - src/components/rapporten/BalansReport.tsx
  - src/components/rapporten/ProefbalansReport.tsx
  - src/App.tsx
  - src/components/layout/AppShell.tsx
autonomous: true
requirements: [RPT-01, RPT-02, RPT-03]

must_haves:
  truths:
    - "WvReport renders two grouped sections (Omzet for INCOME, Kosten for EXPENSE) with subtotals and a Netto Resultaat row; INCOME amounts are negated for display"
    - "BalansReport renders two grouped sections (Activa for ASSET, Passiva & EV for LIABILITY+EQUITY) with subtotals; LIABILITY/EQUITY amounts are negated for display; orange warning shown when sides do not balance"
    - "ProefbalansReport renders a flat table with Code|Naam|Debet|Credit|Saldo columns, a tfoot row with summed totals, and an empty-state message"
    - "App.tsx has a /rapporten route wired to RapportenPage; AppShell.tsx has Rapporten nav item between Facturen and Instellingen, and aside has print:hidden class"
  artifacts:
    - path: "src/components/rapporten/WvReport.tsx"
      provides: "W&V grouped display component"
      exports: ["WvReport"]
    - path: "src/components/rapporten/BalansReport.tsx"
      provides: "Balans grouped display component"
      exports: ["BalansReport"]
    - path: "src/components/rapporten/ProefbalansReport.tsx"
      provides: "Proefbalans flat table component"
      exports: ["ProefbalansReport"]
  key_links:
    - from: "WvReport"
      to: "WvRow.total_cents"
      via: "INCOME rows: display -row.total_cents; EXPENSE rows: display row.total_cents"
      pattern: "-row\\.total_cents"
    - from: "BalansReport"
      to: "BalansRow.cumulative_cents"
      via: "LIABILITY/EQUITY rows: display -row.cumulative_cents"
      pattern: "-row\\.cumulative_cents"
    - from: "AppShell.tsx aside"
      to: "print CSS"
      via: "print:hidden class on <aside> element"
      pattern: "print:hidden"
---

<objective>
Build the three report sub-components (`WvReport`, `BalansReport`, `ProefbalansReport`) and wire the new route + nav item into the app shell.

Purpose: These are pure display components receiving pre-loaded rows as props from `RapportenPage` (built in P3). They apply sign-negation logic for display and render the Dutch statutory report layout specified in `04-UI-SPEC.md`.

Output: Three new files in `src/components/rapporten/`, plus two modified files (`App.tsx`, `AppShell.tsx`).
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
<!-- From src/lib/reports.ts (created in P1) — exact types sub-components import -->
```typescript
// WvRow — from src/lib/reports.ts
export interface WvRow {
  account_id: number;
  code: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  total_cents: number; // raw signed: INCOME rows are negative (credits), EXPENSE rows are positive (debits)
}

// BalansRow — from src/lib/reports.ts
export interface BalansRow {
  account_id: number;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY';
  cumulative_cents: number; // raw signed: ASSET positive (debit-normal), LIABILITY/EQUITY negative (credit-normal)
}

// ProefbalansRow — from src/lib/reports.ts
export interface ProefbalansRow {
  account_id: number;
  code: string;
  name: string;
  debet_cents: number;  // already positive
  credit_cents: number; // already positive (ABS applied in SQL)
  saldo_cents: number;  // net signed sum
}
```

<!-- From src/lib/format.ts -->
```typescript
export function formatCents(cents: number): string
// Examples: formatCents(123456) → "€ 1.234,56" | formatCents(-50) → "€ -0,50"
```

<!-- Current App.tsx routes (lines 49-56) -->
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

<!-- Current AppShell.tsx navItems array (lines 14-19) -->
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Instellingen', to: '/instellingen' },
]
```
<!-- AppShell.tsx <aside> element (line 41) — needs print:hidden added -->
```tsx
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create WvReport.tsx and BalansReport.tsx — grouped section display with sign negation</name>
  <files>
    src/components/rapporten/WvReport.tsx
    src/components/rapporten/BalansReport.tsx
  </files>

  <read_first>
    - src/lib/reports.ts — read the WvRow and BalansRow interface definitions and their JSDoc sign comments
    - src/lib/format.ts — confirm formatCents signature (takes integer cents, returns Dutch-formatted string)
    - .planning/phases/04-reports/04-UI-SPEC.md — exact Tailwind class strings for section headers, subtotal rows, Netto Resultaat row, mismatch warning
  </read_first>

  <action>
Create the `src/components/rapporten/` directory (it does not exist yet) and create both files.

---

### WvReport.tsx

**Props interface:**
```typescript
interface WvReportProps {
  rows: WvRow[];
}
```

**Sign logic (D-15 Phase 2 + D-03):**
- INCOME rows: DB value is negative (credits). Display amount = `-row.total_cents` (negate to show a positive Omzet figure).
- EXPENSE rows: DB value is positive (debits). Display amount = `row.total_cents` (no negation).
- `totalOmzet` = sum of `-row.total_cents` for all INCOME rows.
- `totalKosten` = sum of `row.total_cents` for all EXPENSE rows.
- `nettoResultaat` = `totalOmzet - totalKosten` (positive = profit, negative = loss).

**Component structure:**
```tsx
import { formatCents } from '@/lib/format';
import type { WvRow } from '@/lib/reports';

export function WvReport({ rows }: WvReportProps) {
  const incomeRows = rows.filter(r => r.type === 'INCOME');
  const expenseRows = rows.filter(r => r.type === 'EXPENSE');

  const totalOmzet = incomeRows.reduce((sum, r) => sum + (-r.total_cents), 0);
  const totalKosten = expenseRows.reduce((sum, r) => sum + r.total_cents, 0);
  const nettoResultaat = totalOmzet - totalKosten;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8 text-center">
        Geen gegevens gevonden voor de geselecteerde periode.
      </p>
    );
  }

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <tbody>

          {/* ── Omzet section ── */}
          <tr>
            <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              Omzet
            </td>
          </tr>
          {incomeRows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50 border-t border-gray-100">
              <td className="px-4 py-2 font-mono text-xs text-gray-500 whitespace-nowrap w-16">{row.code}</td>
              <td className="px-4 py-2 text-gray-900">{row.name}</td>
              <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                {formatCents(-row.total_cents)}
              </td>
            </tr>
          ))}
          {/* Subtotal: Totaal Omzet */}
          <tr className="border-t border-gray-300">
            <td className="px-4 py-2" />
            <td className="px-4 py-2 font-medium text-gray-700">Totaal Omzet</td>
            <td className="px-4 py-2 text-right font-medium font-mono text-sm text-gray-900 whitespace-nowrap">
              {formatCents(totalOmzet)}
            </td>
          </tr>

          {/* ── Kosten section ── */}
          <tr>
            <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              Kosten
            </td>
          </tr>
          {expenseRows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50 border-t border-gray-100">
              <td className="px-4 py-2 font-mono text-xs text-gray-500 whitespace-nowrap w-16">{row.code}</td>
              <td className="px-4 py-2 text-gray-900">{row.name}</td>
              <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                {formatCents(row.total_cents)}
              </td>
            </tr>
          ))}
          {/* Subtotal: Totaal Kosten */}
          <tr className="border-t border-gray-300">
            <td className="px-4 py-2" />
            <td className="px-4 py-2 font-medium text-gray-700">Totaal Kosten</td>
            <td className="px-4 py-2 text-right font-medium font-mono text-sm text-gray-900 whitespace-nowrap">
              {formatCents(totalKosten)}
            </td>
          </tr>

          {/* ── Netto Resultaat ── */}
          <tr className="border-t-2 border-gray-400">
            <td className="px-4 py-2" />
            <td className="px-4 py-2 font-bold text-base text-gray-900">Netto Resultaat</td>
            <td className={`px-4 py-2 text-right font-bold text-base font-mono whitespace-nowrap ${
              nettoResultaat >= 0 ? 'text-green-700' : 'text-red-600'
            }`}>
              {formatCents(nettoResultaat)}
            </td>
          </tr>

        </tbody>
      </table>
    </div>
  );
}
```

---

### BalansReport.tsx

**Props interface:**
```typescript
interface BalansReportProps {
  rows: BalansRow[];
}
```

**Sign logic (D-15 Phase 2 + D-03):**
- ASSET rows: DB value is positive (debit-normal). Display amount = `row.cumulative_cents` (no negation).
- LIABILITY + EQUITY rows: DB value is negative (credit-normal). Display amount = `-row.cumulative_cents` (negate to show a positive Passiva figure).
- `totalActiva` = sum of `row.cumulative_cents` for ASSET rows.
- `totalPassivaEV` = sum of `-row.cumulative_cents` for LIABILITY + EQUITY rows.
- Mismatch: `totalActiva !== totalPassivaEV` → show orange warning.

**Component structure:**
```tsx
import { formatCents } from '@/lib/format';
import type { BalansRow } from '@/lib/reports';

export function BalansReport({ rows }: BalansReportProps) {
  const activaRows = rows.filter(r => r.type === 'ASSET');
  const passivaRows = rows.filter(r => r.type === 'LIABILITY' || r.type === 'EQUITY');

  const totalActiva = activaRows.reduce((sum, r) => sum + r.cumulative_cents, 0);
  const totalPassivaEV = passivaRows.reduce((sum, r) => sum + (-r.cumulative_cents), 0);
  const isBalanced = totalActiva === totalPassivaEV;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8 text-center">
        Geen gegevens gevonden voor de geselecteerde periode.
      </p>
    );
  }

  return (
    <div>
      {!isBalanced && (
        <p className="text-orange-600 text-sm mb-3">
          Let op: activa en passiva zijn niet in balans.
        </p>
      )}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <tbody>

            {/* ── Activa section ── */}
            <tr>
              <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Activa
              </td>
            </tr>
            {activaRows.map(row => (
              <tr key={row.account_id} className="hover:bg-gray-50 border-t border-gray-100">
                <td className="px-4 py-2 font-mono text-xs text-gray-500 whitespace-nowrap w-16">{row.code}</td>
                <td className="px-4 py-2 text-gray-900">{row.name}</td>
                <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                  {formatCents(row.cumulative_cents)}
                </td>
              </tr>
            ))}
            {/* Subtotal: Totaal Activa */}
            <tr className="border-t border-gray-300">
              <td className="px-4 py-2" />
              <td className="px-4 py-2 font-medium text-gray-700">Totaal Activa</td>
              <td className="px-4 py-2 text-right font-medium font-mono text-sm text-gray-900 whitespace-nowrap">
                {formatCents(totalActiva)}
              </td>
            </tr>

            {/* ── Passiva & Eigen Vermogen section ── */}
            <tr>
              <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Passiva &amp; Eigen Vermogen
              </td>
            </tr>
            {passivaRows.map(row => (
              <tr key={row.account_id} className="hover:bg-gray-50 border-t border-gray-100">
                <td className="px-4 py-2 font-mono text-xs text-gray-500 whitespace-nowrap w-16">{row.code}</td>
                <td className="px-4 py-2 text-gray-900">{row.name}</td>
                <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                  {formatCents(-row.cumulative_cents)}
                </td>
              </tr>
            ))}
            {/* Subtotal: Totaal Passiva & EV */}
            <tr className="border-t border-gray-300">
              <td className="px-4 py-2" />
              <td className="px-4 py-2 font-medium text-gray-700">Totaal Passiva &amp; EV</td>
              <td className="px-4 py-2 text-right font-medium font-mono text-sm text-gray-900 whitespace-nowrap">
                {formatCents(totalPassivaEV)}
              </td>
            </tr>

          </tbody>
        </table>
      </div>
    </div>
  );
}
```
  </action>

  <verify>
    <automated>cd /Users/304390/Documents/dev/github/taxy && npx tsc --noEmit 2>&1 | head -30</automated>
  </verify>

  <acceptance_criteria>
    - `ls src/components/rapporten/WvReport.tsx src/components/rapporten/BalansReport.tsx` → both files exist
    - `grep "export function WvReport" src/components/rapporten/WvReport.tsx` → 1 match
    - `grep "export function BalansReport" src/components/rapporten/BalansReport.tsx` → 1 match
    - `grep "\-row\.total_cents" src/components/rapporten/WvReport.tsx` → at least 2 matches (INCOME display negation + totalOmzet reduce)
    - `grep "\-row\.cumulative_cents" src/components/rapporten/BalansReport.tsx` → at least 2 matches (Passiva display negation + totalPassivaEV reduce)
    - `grep "Netto Resultaat" src/components/rapporten/WvReport.tsx` → 1 match
    - `grep "text-green-700\|text-red-600" src/components/rapporten/WvReport.tsx` → 1 match (nettoResultaat color)
    - `grep "Let op: activa en passiva" src/components/rapporten/BalansReport.tsx` → 1 match
    - `grep "text-orange-600" src/components/rapporten/BalansReport.tsx` → 1 match
    - `grep "Geen gegevens gevonden" src/components/rapporten/WvReport.tsx src/components/rapporten/BalansReport.tsx` → 2 matches (one per file)
    - `npx tsc --noEmit` → exits 0
  </acceptance_criteria>

  <done>
    Both files exist in `src/components/rapporten/`. WvReport negates INCOME `total_cents` for display and shows `Netto Resultaat` with green/red coloring. BalansReport negates LIABILITY/EQUITY `cumulative_cents` for display and shows the orange mismatch warning when `totalActiva !== totalPassivaEV`. TypeScript compiles without errors.
  </done>
</task>

<task type="auto">
  <name>Task 2: Create ProefbalansReport.tsx — flat trial balance table with thead/tfoot</name>
  <files>src/components/rapporten/ProefbalansReport.tsx</files>

  <read_first>
    - src/lib/reports.ts — read ProefbalansRow interface: debet_cents and credit_cents are already positive (SQL uses ABS); saldo_cents is net signed
    - src/components/grootboek/GrootboekPage.tsx — table pattern reference: thead/tbody, border-b border-gray-200, divide-y divide-gray-100
    - src/lib/format.ts — formatCents signature
  </read_first>

  <action>
Create `src/components/rapporten/ProefbalansReport.tsx`. This is a flat (ungrouped) table — no section headers, no subtotals per group. D-05: ordered by account code from SQL, no client-side re-sorting needed.

**Full component:**
```tsx
// src/components/rapporten/ProefbalansReport.tsx
// Proefbalans (trial balance) — flat table ordered by account code.
// D-05: Columns: Code | Naam | Debet | Credit | Saldo
// debet_cents and credit_cents are already positive (ABS applied in SQL).
// saldo_cents is the net signed sum (positive = debit balance, negative = credit balance).

import { formatCents } from '@/lib/format';
import type { ProefbalansRow } from '@/lib/reports';

interface ProefbalansReportProps {
  rows: ProefbalansRow[];
}

export function ProefbalansReport({ rows }: ProefbalansReportProps) {
  const totalDebet = rows.reduce((sum, r) => sum + r.debet_cents, 0);
  const totalCredit = rows.reduce((sum, r) => sum + r.credit_cents, 0);
  const totalSaldo = rows.reduce((sum, r) => sum + r.saldo_cents, 0);

  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8 text-center">
        Geen gegevens gevonden voor de geselecteerde periode.
      </p>
    );
  }

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
              Code
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
              Naam
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
              Debet
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
              Credit
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wide whitespace-nowrap">
              Saldo
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50">
              <td className="px-4 py-2 font-mono text-xs text-gray-500 whitespace-nowrap">
                {row.code}
              </td>
              <td className="px-4 py-2 text-gray-900">
                {row.name}
              </td>
              <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                {row.debet_cents > 0 ? formatCents(row.debet_cents) : ''}
              </td>
              <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                {row.credit_cents > 0 ? formatCents(row.credit_cents) : ''}
              </td>
              <td className="px-4 py-2 text-right font-mono text-sm text-gray-900 whitespace-nowrap">
                {formatCents(row.saldo_cents)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-gray-300 bg-gray-50">
          <tr>
            <td className="px-4 py-2 font-semibold text-gray-900" colSpan={2}>
              Totaal
            </td>
            <td className="px-4 py-2 text-right font-semibold font-mono text-sm text-gray-900 whitespace-nowrap">
              {formatCents(totalDebet)}
            </td>
            <td className="px-4 py-2 text-right font-semibold font-mono text-sm text-gray-900 whitespace-nowrap">
              {formatCents(totalCredit)}
            </td>
            <td className="px-4 py-2 text-right font-semibold font-mono text-sm text-gray-900 whitespace-nowrap">
              {formatCents(totalSaldo)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
```
  </action>

  <verify>
    <automated>cd /Users/304390/Documents/dev/github/taxy && npx tsc --noEmit 2>&1 | head -30</automated>
  </verify>

  <acceptance_criteria>
    - `ls src/components/rapporten/ProefbalansReport.tsx` → file exists
    - `grep "export function ProefbalansReport" src/components/rapporten/ProefbalansReport.tsx` → 1 match
    - `grep -c "thead\|tfoot\|tbody" src/components/rapporten/ProefbalansReport.tsx` → 3 (all three table sections present)
    - `grep "Debet\|Credit\|Saldo" src/components/rapporten/ProefbalansReport.tsx` → at least 6 matches (3 in thead, 3 in tfoot)
    - `grep "Totaal" src/components/rapporten/ProefbalansReport.tsx` → 1 match (tfoot label)
    - `grep "Geen gegevens gevonden" src/components/rapporten/ProefbalansReport.tsx` → 1 match
    - `grep "colSpan={2}" src/components/rapporten/ProefbalansReport.tsx` → 1 match (tfoot label spans code+naam)
    - `grep "border-t-2 border-gray-300 bg-gray-50" src/components/rapporten/ProefbalansReport.tsx` → 1 match (tfoot row style)
    - `npx tsc --noEmit` → exits 0
  </acceptance_criteria>

  <done>
    `ProefbalansReport.tsx` exists with a properly structured `<thead>` (Code|Naam|Debet|Credit|Saldo), `<tbody>` rows, and `<tfoot>` totals row. TypeScript compiles without errors.
  </done>
</task>

<task type="auto">
  <name>Task 3: Wire routing and nav — App.tsx adds /rapporten route, AppShell.tsx adds nav item and print:hidden on aside</name>
  <files>
    src/App.tsx
    src/components/layout/AppShell.tsx
  </files>

  <read_first>
    - src/App.tsx — read lines 1-61 in full; understand current import block and route list
    - src/components/layout/AppShell.tsx — read lines 1-20 (navItems array) and line 41 (the aside element opening tag)
  </read_first>

  <action>
Two surgical edits. Do NOT restructure either file.

---

**Edit 1 — App.tsx: add import and route**

After the existing `FacturenPage` import line, add:
```tsx
import { RapportenPage } from './components/rapporten/RapportenPage';
```

After the `<Route path="facturen" element={<FacturenPage />} />` line, add:
```tsx
<Route path="rapporten" element={<RapportenPage />} />
```

The route block will then read:
```tsx
<Route path="facturen"               element={<FacturenPage />} />
<Route path="rapporten"              element={<RapportenPage />} />
<Route path="instellingen"           element={<SettingsPage />} />
```

---

**Edit 2 — AppShell.tsx: add Rapporten nav item between Facturen and Instellingen**

Change `navItems` from:
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Instellingen', to: '/instellingen' },
]
```

To:
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'Instellingen', to: '/instellingen' },
]
```

**Edit 3 — AppShell.tsx: add print:hidden to the `<aside>` element**

Change line 41 from:
```tsx
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">
```

To:
```tsx
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">
```

Note: `RapportenPage` does not exist yet (created in P3). TypeScript will error on the import until P3 is complete. This is expected — P3 must run before the final `npx tsc --noEmit` check passes. The verify step below checks only structural correctness of the edits, not full compilation.
  </action>

  <verify>
    <automated>
cd /Users/304390/Documents/dev/github/taxy && \
grep "RapportenPage" src/App.tsx && \
grep "rapporten" src/App.tsx && \
grep "Rapporten" src/components/layout/AppShell.tsx && \
grep "print:hidden" src/components/layout/AppShell.tsx && \
echo "All wiring checks passed"
    </automated>
  </verify>

  <acceptance_criteria>
    - `grep "import.*RapportenPage.*from.*rapporten/RapportenPage" src/App.tsx` → 1 match
    - `grep "path=\"rapporten\".*element.*RapportenPage" src/App.tsx` → 1 match (the route)
    - `grep "{ label: 'Rapporten', to: '/rapporten' }" src/components/layout/AppShell.tsx` → 1 match
    - `grep "print:hidden" src/components/layout/AppShell.tsx` → 1 match (on the aside element)
    - `grep -n "Rapporten\|Instellingen" src/components/layout/AppShell.tsx` → Rapporten line number is lower than Instellingen line number (correct order)
    - Nav item order in navItems array: Dagboek → Rekeningen → Facturen → **Rapporten** → Instellingen
  </acceptance_criteria>

  <done>
    `App.tsx` imports `RapportenPage` and has the `/rapporten` route between `facturen` and `instellingen`. `AppShell.tsx` `navItems` array has `Rapporten` between `Facturen` and `Instellingen`. The `<aside>` element has `print:hidden` in its className.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Props → JSX render | WvRow/BalansRow/ProefbalansRow data from SQLite arrives as props; rendered via React JSX |
| User → date inputs | Date strings from filter inputs flow into query params in P3 (not in these components) |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-04-P2-01 | Tampering | WvReport / BalansReport sign logic | mitigate | Sign negation is explicit and auditable: INCOME uses `-row.total_cents`, LIABILITY/EQUITY use `-row.cumulative_cents`. Acceptance criteria grep for these exact patterns |
| T-04-P2-02 | Information Disclosure | All three report components | accept | Local desktop app; financial data displayed to owner only; no network transport |
| T-04-P2-03 | Spoofing | XSS via account names/codes | accept | React JSX auto-escapes all interpolated `{row.name}` and `{row.code}` values; no `dangerouslySetInnerHTML` used |
| T-04-P2-04 | Elevation of Privilege | Route /rapporten added to App.tsx | accept | No auth layer in this app (single-user local desktop); route addition does not expose sensitive operations beyond read-only report display |
</threat_model>

<verification>
```bash
# All 3 report components exist
ls src/components/rapporten/WvReport.tsx src/components/rapporten/BalansReport.tsx src/components/rapporten/ProefbalansReport.tsx

# Sign negation present in correct components
grep "\-row\.total_cents" src/components/rapporten/WvReport.tsx
grep "\-row\.cumulative_cents" src/components/rapporten/BalansReport.tsx

# Routing wired
grep "rapporten" src/App.tsx
grep "Rapporten" src/components/layout/AppShell.tsx
grep "print:hidden" src/components/layout/AppShell.tsx

# TypeScript — will show 1 error for missing RapportenPage until P3 runs
npx tsc --noEmit 2>&1 | grep -v "RapportenPage" | head -20
```
</verification>

<success_criteria>
Three `src/components/rapporten/` files exist with correct exports, sign-negation logic, Dutch copy strings, and Tailwind classes per the UI-SPEC. `App.tsx` has the `/rapporten` route. `AppShell.tsx` has the `Rapporten` nav item and `print:hidden` on `<aside>`. TypeScript compiles cleanly once P3 creates `RapportenPage`.
</success_criteria>

<output>
After completion, create `.planning/phases/04-reports/04-P2-SUMMARY.md` using the template at `.github/get-shit-done/templates/summary.md`.
</output>
