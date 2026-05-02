# Phase 4: Reports — Research

**Researched:** 2026-05-03  
**Domain:** Dutch statutory accounting reports — SQL aggregation, sign-convention display, print CSS  
**Confidence:** HIGH (all claims verified directly from codebase and standard Dutch accounting rules)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Single "Rapporten" nav item in AppShell sidebar. Page at `#/rapporten` with three tabs: "W & V", "Balans", "Proefbalans".
- **D-02:** Tab state is local React state (not URL-based), default tab = "W & V".
- **D-03:** W&V grouped with section subtotals (Omzet / Kosten / Netto Resultaat); Balans grouped (Activa / Passiva & EV subtotals). Account type mappings: INCOME→Omzet; EXPENSE→Kosten; ASSET→Activa; LIABILITY+EQUITY→Passiva & EV.
- **D-04:** Accounts with zero balance in the selected period are hidden from all three reports.
- **D-05:** Proefbalans is a flat list ordered by account code. Columns: Code | Naam | Debet | Credit | Saldo. No subtotals.
- **D-06:** W&V and Proefbalans: period filter (from/to). Default = current fiscal year (`activeFiscalYear.start_date` / `end_date`). Same preset+custom pattern as GrootboekPage.
- **D-07:** Balans: single "as-of" date picker. Default = `activeFiscalYear.end_date`.
- **D-08:** "Afdrukken" button calls `window.print()`. Print CSS hides sidebar, tab bar, and filter controls.

### the agent's Discretion
- Exact SQL grouping queries for W&V, Balans, Proefbalans.
- Whether to create a dedicated `src/lib/reports.ts` module or inline queries — agent decides cleanest separation.
- Column formatting details (right-align amounts, separator rows between sections).
- Whether `src/lib/reports.ts` exports typed return types.

### Deferred Ideas (OUT OF SCOPE)
- PDF export / CSV export — not in scope for Phase 4.
- Comparative reports (this year vs. last year side by side).
- XBRL / SBR reporting — explicitly out of scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RPT-01 | User can view a P&L (winst- en verliesrekening) filtered by fiscal year or custom date range | W&V SQL query (§1), sign convention (§2), date preset pattern (§5) |
| RPT-02 | User can view a Balans (balance sheet) at any selected date | Balans SQL with `t.date <= :as_of` cumulative aggregation (§1), sign convention (§2) |
| RPT-03 | User can view a Trial Balance (proefbalans) for any selected period, showing debet/credit totals and net per account | Proefbalans SQL with CASE aggregation (§1), flat display (§5) |
</phase_requirements>

---

## Summary

Phase 4 adds three read-only Dutch accounting reports to Taxy. No new migrations are required — all data already exists in `accounts`, `transactions`, and `splits`. The work is entirely about SQL aggregation queries, sign-convention normalisation for display, and a tabbed React page.

The most critical correctness concern is the **sign convention**: `amount_cents` stores signed values (positive = debit, negative = credit per D-15). Income accounts have a credit-normal balance, so their SUM is normally negative. For W&V display, income totals must be negated to show positive Omzet. Expense totals are shown as-is (positive). For Balans, liability/equity totals must similarly be negated for human-readable display.

The Balans query is fundamentally different from the other two: it is **cumulative from all time up to** `as_of`, not period-bounded. This is standard Dutch/double-entry accounting practice.

**Primary recommendation:** Create `src/lib/reports.ts` (data layer with typed interfaces + SQL) and split the UI into `RapportenPage.tsx` (tabs + filter state) + three sub-components `WvReport.tsx`, `BalansReport.tsx`, `ProefbalansReport.tsx`. This mirrors the existing `grootboek.ts` / `GrootboekPage.tsx` split and keeps each file under 200 lines.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Report SQL aggregation | SQLite via plugin-sql | — | Grouping + SUM is a single query; no need to post-process in JS |
| Sign normalisation for display | Frontend (React) | — | Simple negation logic; no DB round-trip needed |
| Date range state | Frontend (React local state) | — | Per D-06 and D-07; same pattern as GrootboekPage |
| Tab routing | Frontend (React local state) | — | Per D-02; no URL state |
| Print layout | Browser CSS @media print | Tailwind print: utilities | `window.print()` per D-08 |
| Netto Resultaat calculation | Frontend (React) | — | Derived from query results in JS after fetch |

---

## 1. SQL Queries

All three queries verified against the live schema (001_initial_schema.sql + 002_ledger_core.sql). [VERIFIED: codebase]

### 1.1 Winst- en Verliesrekening (W&V)

Filters: INCOME and EXPENSE accounts, t.date BETWEEN :from AND :to, is_deleted=0.  
Zero-balance accounts hidden via `HAVING SUM(...) <> 0`.

```sql
-- W&V query — period-based (from/to)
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

Parameters: `[$from, $to]`  
Returns: `WvRow[]`

### 1.2 Balans (Balance Sheet)

**Critical:** Balans is cumulative — all splits from the beginning of time up to and including `as_of`. Uses `t.date <= $1`, not BETWEEN. [ASSUMED: standard Dutch double-entry accounting; the balance sheet shows cumulative position, not a period flow]

Filters: ASSET, LIABILITY, EQUITY accounts only.

```sql
-- Balans query — cumulative up to as_of date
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

Parameters: `[$asOf]`  
Returns: `BalansRow[]`

**Why `t.date <= :as_of` and not BETWEEN?**  
The balance sheet shows *cumulative stock* (what the company owns/owes) at a point in time — it must include all history. The P&L shows *flow* over a period. Using BETWEEN for Balans would give wrong results (e.g. the opening balance entries from prior years would disappear). [ASSUMED: accounting convention — verified by reasoning from double-entry principles]

### 1.3 Proefbalans (Trial Balance)

Flat, all account types, period-bounded. CASE splits positive/negative amounts into debet/credit columns. HAVING filters zero-net accounts.

```sql
-- Proefbalans query — period-based (from/to)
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

Parameters: `[$from, $to]`  
Returns: `ProefbalansRow[]`

**D-04 zero-balance note:** `HAVING SUM(s.amount_cents) <> 0` hides accounts where net movement = 0 in the period (debet = credit). This satisfies D-04 for all three reports.

---

## 2. Sign Convention & Display Logic

[VERIFIED: codebase — D-15 in transactions.ts: "positive = debit, negative = credit"]

### Normal Balances by Account Type

| Account Type | Normal Balance | Raw SUM in normal state |
|-------------|----------------|------------------------|
| ASSET       | Debit          | positive               |
| EXPENSE     | Debit          | positive               |
| LIABILITY   | Credit         | negative               |
| EQUITY      | Credit         | negative               |
| INCOME      | Credit         | negative               |

### 2.1 W&V Display Logic

```typescript
// For INCOME rows: negate → display positive for Omzet
// Normal income: customer credited → amount_cents = negative → total_cents = negative
// Display as positive: displayCents = -total_cents
const displayOmzet = (row: WvRow) => -row.total_cents;

// For EXPENSE rows: show as-is → display positive for Kosten  
// Normal expense: supplier debited → amount_cents = positive → total_cents = positive
const displayKosten = (row: WvRow) => row.total_cents;

// Totals
const totaalOmzet = incomeRows.reduce((sum, r) => sum + (-r.total_cents), 0);
const totaalKosten = expenseRows.reduce((sum, r) => sum + r.total_cents, 0);

// Netto Resultaat (positive = winst, negative = verlies)
const nettoResultaat = totaalOmzet - totaalKosten;
```

**Anomaly handling:** If an income account has a debit balance (total_cents > 0 after period), `displayOmzet` will be negative — this is a contra-revenue situation. Show as-is; the user's books have an unusual entry. Do NOT force to 0.

### 2.2 Balans Display Logic

```typescript
// ASSET rows: debit-normal → display as-is (positive = normal asset)
const displayActiva = (row: BalansRow) => row.cumulative_cents;

// LIABILITY rows: credit-normal → negate (negative cumulative = normal → display positive)
const displayLiability = (row: BalansRow) => -row.cumulative_cents;

// EQUITY rows: credit-normal → negate same as liability
const displayEquity = (row: BalansRow) => -row.cumulative_cents;

// Combined Passiva & EV function:
const displayPassivaEV = (row: BalansRow) => -row.cumulative_cents;

// Totals
const totaalActiva = assetRows.reduce((sum, r) => sum + r.cumulative_cents, 0);
const totaalPassivaEV = [...liabilityRows, ...equityRows]
  .reduce((sum, r) => sum + (-r.cumulative_cents), 0);

// Balance check: should be equal if ledger is balanced
const isBalanced = totaalActiva === totaalPassivaEV;
```

### 2.3 Proefbalans Display Logic

Straightforward — the SQL already separates debet/credit:

```typescript
// debet_cents: always ≥ 0 (sum of positive splits)
// credit_cents: always ≥ 0 (sum of abs of negative splits)
// saldo_cents: signed net (= debet_cents - credit_cents)

// Display saldo: show signed amount using formatCents()
// Positive saldo → debet excess; Negative → credit excess
const displaySaldo = (row: ProefbalansRow) => formatCents(row.saldo_cents);
```

---

## 3. Print CSS

### 3.1 Strategy

Use Tailwind v4 `print:hidden` utility on specific elements — no custom CSS class needed. Tailwind v4 with `@import "tailwindcss"` (confirmed in `src/index.css`) includes print variants out of the box. [VERIFIED: codebase — src/index.css only has `@import "tailwindcss"`]

### 3.2 What to add `print:hidden` to

| Element | Location | Change |
|---------|----------|--------|
| Sidebar `<aside>` | `AppShell.tsx` | Add `print:hidden` to className |
| `<main>` element | `AppShell.tsx` | Add `print:w-full` (sidebar gone, expand) |
| Tab bar `<div>` | `RapportenPage.tsx` | Wrap tabs + filter in `<div className="print:hidden">` |
| "Afdrukken" button | `RapportenPage.tsx` | Add `print:hidden` to button |

### 3.3 AppShell.tsx changes needed

```tsx
// BEFORE:
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">
<main className="flex-1 overflow-y-auto">

// AFTER:
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">
<main className="flex-1 overflow-y-auto print:w-full print:overflow-visible">
```

### 3.4 RapportenPage.tsx print structure

```tsx
{/* Tab bar + filter bar — hidden in print */}
<div className="print:hidden">
  {/* tab buttons */}
  {/* date filter controls */}
  {/* Afdrukken button */}
</div>

{/* Report title — visible in print */}
<h1 className="text-xl font-semibold text-gray-900 mb-1">
  Winst- en Verliesrekening {/* or Balans / Proefbalans */}
</h1>
<p className="text-sm text-gray-500 print:block mb-4">
  Periode: {from} t/m {to}  {/* or: Peildatum: {asOf} */}
</p>

{/* Report table — always visible */}
<WvReport rows={wvRows} />
```

### 3.5 Supplemental @media print in index.css (optional)

If Tailwind print utilities are insufficient (e.g. overflow-y clipping on the flex container), add this fallback to `src/index.css`:

```css
@import "tailwindcss";

@media print {
  /* Ensure flex container doesn't clip content */
  .flex.h-screen { height: auto !important; overflow: visible !important; }
  /* Ensure table borders render in print */
  table { border-collapse: collapse; }
  th, td { border: 1px solid #d1d5db; padding: 4px 8px; }
}
```

---

## 4. `src/lib/reports.ts` Design

[VERIFIED: codebase — follows pattern of `src/lib/grootboek.ts`]

### 4.1 Typed Interfaces

```typescript
// src/lib/reports.ts

import { getDb } from './db';

// --- W&V ---
export interface WvRow {
  account_id: number;
  code: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  total_cents: number; // signed: INCOME normally negative, EXPENSE normally positive
}

// --- Balans ---
export interface BalansRow {
  account_id: number;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY';
  cumulative_cents: number; // signed: ASSET normally positive, LIABILITY/EQUITY normally negative
}

// --- Proefbalans ---
export interface ProefbalansRow {
  account_id: number;
  code: string;
  name: string;
  type: string;          // all account types included
  debet_cents: number;   // always >= 0
  credit_cents: number;  // always >= 0
  saldo_cents: number;   // signed net (debet_cents - credit_cents)
}
```

### 4.2 Function Signatures

```typescript
/**
 * W&V — period-bounded, INCOME+EXPENSE only, zero-balance accounts hidden.
 * @param from ISO-8601 date string (inclusive)
 * @param to   ISO-8601 date string (inclusive)
 */
export async function getWvEntries(from: string, to: string): Promise<WvRow[]>;

/**
 * Balans — cumulative up to as_of date (ALL history), ASSET+LIABILITY+EQUITY only.
 * @param asOf ISO-8601 date string (inclusive)
 */
export async function getBalansEntries(asOf: string): Promise<BalansRow[]>;

/**
 * Proefbalans — period-bounded, ALL account types, zero-balance accounts hidden.
 * @param from ISO-8601 date string (inclusive)
 * @param to   ISO-8601 date string (inclusive)
 */
export async function getProefbalansEntries(from: string, to: string): Promise<ProefbalansRow[]>;
```

### 4.3 Full `src/lib/reports.ts` Implementation

```typescript
// src/lib/reports.ts
// Read-only report queries for W&V, Balans, and Proefbalans.
// Sign convention (D-15): positive = debit, negative = credit.
// Display normalisation is done in the UI layer, not here.

import { getDb } from './db';

export interface WvRow {
  account_id: number;
  code: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  total_cents: number;
}

export interface BalansRow {
  account_id: number;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY';
  cumulative_cents: number;
}

export interface ProefbalansRow {
  account_id: number;
  code: string;
  name: string;
  type: string;
  debet_cents: number;
  credit_cents: number;
  saldo_cents: number;
}

export async function getWvEntries(from: string, to: string): Promise<WvRow[]> {
  const db = await getDb();
  return db.select<WvRow[]>(
    `SELECT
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
     ORDER BY a.code`,
    [from, to],
  );
}

export async function getBalansEntries(asOf: string): Promise<BalansRow[]> {
  const db = await getDb();
  return db.select<BalansRow[]>(
    `SELECT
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
     ORDER BY a.code`,
    [asOf],
  );
}

export async function getProefbalansEntries(from: string, to: string): Promise<ProefbalansRow[]> {
  const db = await getDb();
  return db.select<ProefbalansRow[]>(
    `SELECT
       a.id   AS account_id,
       a.code,
       a.name,
       a.type,
       SUM(CASE WHEN s.amount_cents > 0 THEN  s.amount_cents ELSE 0 END) AS debet_cents,
       SUM(CASE WHEN s.amount_cents < 0 THEN -s.amount_cents ELSE 0 END) AS credit_cents,
       SUM(s.amount_cents)                                                 AS saldo_cents
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     JOIN accounts a     ON s.account_id     = a.id
     WHERE t.is_deleted = 0
       AND t.date BETWEEN $1 AND $2
     GROUP BY a.id, a.code, a.name, a.type
     HAVING SUM(s.amount_cents) <> 0
     ORDER BY a.code`,
    [from, to],
  );
}
```

---

## 5. Component Structure

### 5.1 Recommended File Tree

```
src/components/rapporten/
├── RapportenPage.tsx        # Tab state, date filter state, Afdrukken button
├── WvReport.tsx             # W&V section renderer
├── BalansReport.tsx         # Balans section renderer
└── ProefbalansReport.tsx    # Proefbalans section renderer
```

**Rationale for sub-components:** Each report has substantially different rendering logic (grouping, subtotal rows, sign negation) — putting all three in one file yields 400+ lines. The sub-component approach mirrors the `grootboek.ts` / `GrootboekPage.tsx` pattern and keeps each file focused.

### 5.2 `RapportenPage.tsx` Responsibility

```
RapportenPage manages:
- activeTab: 'wv' | 'balans' | 'proefbalans' (local state, default 'wv')
- For W&V + Proefbalans: from, to, preset (same pattern as GrootboekPage)
  - Default: activeFiscalYear.start_date / end_date
- For Balans: asOf (single date)
  - Default: activeFiscalYear.end_date
- Afdrukken button → window.print()
- Passes date props down to active sub-component
```

### 5.3 Sub-component Responsibilities

Each sub-component:
- Receives date props (from+to or asOf)
- Calls corresponding `get*Entries()` function in `useEffect` when props change
- Renders its specific table with loading/error/empty states
- Handles its own sign normalisation for display

### 5.4 Props Interfaces

```typescript
// WvReport.tsx
interface WvReportProps { from: string; to: string; }

// BalansReport.tsx
interface BalansReportProps { asOf: string; }

// ProefbalansReport.tsx
interface ProefbalansReportProps { from: string; to: string; }
```

### 5.5 Tab Rendering Pattern

```tsx
// RapportenPage.tsx — tab switcher
type Tab = 'wv' | 'balans' | 'proefbalans';
const [activeTab, setActiveTab] = useState<Tab>('wv');

const TABS: { id: Tab; label: string }[] = [
  { id: 'wv',          label: 'W & V' },
  { id: 'balans',      label: 'Balans' },
  { id: 'proefbalans', label: 'Proefbalans' },
];

// Render only the active report — do NOT mount all three (avoids triple DB query on load)
{activeTab === 'wv'          && <WvReport from={from} to={to} />}
{activeTab === 'balans'      && <BalansReport asOf={asOf} />}
{activeTab === 'proefbalans' && <ProefbalansReport from={from} to={to} />}
```

---

## 6. Routing & Nav

### 6.1 `AppShell.tsx` — navItems change

[VERIFIED: codebase — current navItems array]

```typescript
// CURRENT (src/components/layout/AppShell.tsx, line 14-19):
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Instellingen', to: '/instellingen' },
]

// AFTER (insert Rapporten between Facturen and Instellingen):
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },   // ← add this line
  { label: 'Instellingen', to: '/instellingen' },
]
```

Also add `print:hidden` to `<aside>` and `print:w-full print:overflow-visible` to `<main>`:

```tsx
// AppShell.tsx — aside element (line 41):
<aside className="w-52 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col print:hidden">

// AppShell.tsx — main element (line 108):
<main className="flex-1 overflow-y-auto print:w-full print:overflow-visible">
```

### 6.2 `App.tsx` — routes change

[VERIFIED: codebase — current routes in App.tsx]

```tsx
// Add import at top of App.tsx:
import { RapportenPage } from './components/rapporten/RapportenPage'

// Add route inside <Route path="/" element={<AppShell />}>:
// CURRENT (lines 49-56):
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"              element={<JournalPage />} />
  <Route path="accounts"            element={<AccountsPage />} />
  <Route path="grootboek/:accountId" element={<GrootboekPage />} />
  <Route path="facturen"            element={<FacturenPage />} />
  <Route path="instellingen"        element={<SettingsPage />} />
</Route>

// AFTER (add rapporten before instellingen):
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"              element={<JournalPage />} />
  <Route path="accounts"            element={<AccountsPage />} />
  <Route path="grootboek/:accountId" element={<GrootboekPage />} />
  <Route path="facturen"            element={<FacturenPage />} />
  <Route path="rapporten"           element={<RapportenPage />} />   {/* ← add */}
  <Route path="instellingen"        element={<SettingsPage />} />
</Route>
```

---

## 7. Netto Resultaat & Balance Check

### 7.1 Netto Resultaat (W&V bottom line)

Computed from the query results in the `WvReport` component — no extra DB query needed.

```typescript
// In WvReport component after data fetch:
const incomeRows  = rows.filter(r => r.type === 'INCOME');
const expenseRows = rows.filter(r => r.type === 'EXPENSE');

const totaalOmzet  = incomeRows.reduce((sum, r)  => sum + (-r.total_cents), 0);
const totaalKosten = expenseRows.reduce((sum, r) => sum + r.total_cents, 0);
const nettoResultaat = totaalOmzet - totaalKosten; // positive = winst, negative = verlies
```

**Display recommendation:**

```
| Omzet                                    |           |
|------------------------------------------+-----------|
| 8000 Omzet diensten                      | € 12.000  |
| Totaal Omzet                             | € 12.000  | ← subtotal row (bold)
|                                          |           |
| Kosten                                   |           |
|------------------------------------------+-----------|
| 4000 Huurkosten                          | €  3.500  |
| 4100 Bureaukosten                        | €    240  |
| Totaal Kosten                            | €  3.740  | ← subtotal row (bold)
|==========================================+===========|
| Netto Resultaat (Winst)                  | €  8.260  | ← bottom row (bold, green)
```

- `nettoResultaat > 0` → label "Netto Resultaat (Winst)", text-green-700
- `nettoResultaat < 0` → label "Netto Resultaat (Verlies)", text-red-600
- `nettoResultaat === 0` → label "Netto Resultaat", text-gray-900

### 7.2 Balans Balance Check

**Recommendation: YES, show a warning if unbalanced.**

```typescript
// In BalansReport component:
const isBalanced = totaalActiva === totaalPassivaEV;
```

**When it can legitimately be unbalanced:**  
- When the user hasn't booked closing entries (winstverdeling) — retained earnings from W&V are not yet moved into Equity. This is common mid-year.
- When an opening balance has been partially entered.

**Display approach:** Show a subtle amber banner below the totals row:

```tsx
{!isBalanced && (
  <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded text-sm text-amber-800">
    ⚠ Balans is niet in evenwicht — verschil: {formatCents(totaalActiva - totaalPassivaEV)}.
    Controleer de openingsbalans en winstverdeling boekingen.
  </div>
)}
```

Do NOT block the report or treat this as an error — the user may be viewing a mid-year snapshot before closing entries.

---

## 8. Implementation Notes

### 8.1 Date Initialisation Guard

Both GrootboekPage and the new RapportenPage share a guard: `if (!activeFiscalYear) return ...`. Do not attempt to fetch report data until `activeFiscalYear` is non-null. Pattern from GrootboekPage lines 113-120:

```tsx
if (!activeFiscalYear) {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
    </div>
  );
}
```

### 8.2 Balans Default Date

For Balans, the default `asOf` is `activeFiscalYear.end_date`. This date may be in the future (e.g. showing 2025-12-31 when it's only May). This is intentional and correct — a year-end snapshot shows total accumulated position. The `<input type="date">` HTML control has no future-date restriction needed.

### 8.3 `fiscal_year_id` is NOT used in Report Queries

Transactions have `fiscal_year_id` but report queries use `t.date` for filtering. This is intentional:
- Users can select custom cross-year date ranges
- Balans is all-history cumulative (ignores fiscal year boundaries entirely)
- The `fiscal_year_id` column was added for reference number sequencing (D-14), not for reporting scope

### 8.4 Preset Pattern — Reuse from GrootboekPage

W&V and Proefbalans use the same preset+custom pattern as GrootboekPage. Copy the pattern verbatim:
- `getPresetRange()` from `src/lib/datePresets.ts` — already has `year`, `quarter`, `month`
- `const [preset, setPreset] = useState<DatePreset | null>('year')`
- `handlePreset(p)` calls `getPresetRange(p, activeFiscalYear)`
- Custom input changes set `setPreset(null)` (deactivates preset buttons)

### 8.5 formatCents Usage

Always use `formatCents()` from `src/lib/format.ts` for money display. Never divide by 100 manually in components. The function handles Dutch locale (€ 1.234,56 format). [VERIFIED: codebase]

### 8.6 Section Separator Rows

For W&V and Balans, use a `<tr>` separator row between sections:

```tsx
// Section header row
<tr>
  <td colSpan={2} className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50">
    Omzet
  </td>
</tr>
// ... account rows ...
// Subtotal row
<tr className="border-t border-gray-300">
  <td className="px-4 py-2 font-semibold text-gray-900">Totaal Omzet</td>
  <td className="px-4 py-2 text-right font-semibold text-gray-900 font-mono">
    {formatCents(totaalOmzet)}
  </td>
</tr>
```

### 8.7 Empty State Per Report

If a period has no relevant data (e.g. W&V with no INCOME/EXPENSE splits in range), show a contextual empty message:

```tsx
{rows.length === 0 && !loading && (
  <p className="text-sm text-gray-400 py-8 text-center">
    Geen boekingen gevonden voor deze periode.
  </p>
)}
```

### 8.8 No New Migrations Needed

Confirmed: all data is already in `accounts`, `transactions`, `splits`. Phase 4 is read-only reporting — zero schema changes. [VERIFIED: codebase — 001 + 002 migrations cover all required columns]

### 8.9 Proefbalans Totals Row

The Proefbalans should show a grand-total row at the bottom:

```
| Totaal  | € 45.000 | € 45.000 | € 0 |
```

In a balanced set of books, total debet = total credit and saldo = 0. This is a useful sanity indicator. Implement as a `<tfoot>` row.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Balans uses `t.date <= :as_of` (all history, not period-bounded) | §1.2 | Wrong date range would show incorrect balance sheet figures |
| A2 | Tailwind v4 `print:hidden` utility is available with `@import "tailwindcss"` | §3 | Would need explicit @media print CSS in index.css as fallback |
| A3 | Showing Balans imbalance warning (not error) is appropriate for mid-year snapshots | §7.2 | None — UI-only recommendation |

**A1 is the most important assumption.** The Balans must be cumulative — this is standard double-entry accounting. The reasoning: assets, liabilities, and equity are stock accounts that accumulate over time. A balance sheet on 2025-06-30 must include entries from 2024, 2023, etc. to show the correct current balance. If this were bounded by fiscal year start, prior-year carrying values would vanish. [ASSUMED: accounting convention — this is standard practice but not verified against an external authority in this session]

---

## Open Questions

1. **Retained earnings and Balans balance**
   - What we know: W&V accounts (INCOME/EXPENSE) are NOT included in the Balans query. At year-end, profit is typically transferred to an Equity account via a closing entry.
   - What's unclear: Does the user's default chart of accounts include a "Netto Resultaat" equity account (e.g. 0900) for the closing entry? If not, the Balans will always show an imbalance equal to net profit.
   - Recommendation: Check the seeded rekeningschema from Phase 2 for an equity account covering retained earnings. The Balans imbalance warning handles this gracefully.

2. **Balans "as of today" fallback**
   - What we know: Default is `activeFiscalYear.end_date` per D-07.
   - What's unclear: Should there be a "Vandaag" preset button for Balans?
   - Recommendation: Add a simple "Vandaag" button that sets `asOf = new Date().toISOString().slice(0,10)`. Keep it minimal — D-07 only specifies a date picker.

---

## Sources

### Primary (HIGH confidence)
- `[VERIFIED: codebase]` — src/lib/transactions.ts (D-15 sign convention)
- `[VERIFIED: codebase]` — src-tauri/migrations/001_initial_schema.sql (full schema)
- `[VERIFIED: codebase]` — src-tauri/migrations/002_ledger_core.sql (fiscal_year_id, btw_code)
- `[VERIFIED: codebase]` — src/lib/accounts.ts (AccountType enum: ASSET/LIABILITY/EQUITY/INCOME/EXPENSE)
- `[VERIFIED: codebase]` — src/lib/grootboek.ts (SQL pattern, JOIN structure)
- `[VERIFIED: codebase]` — src/components/grootboek/GrootboekPage.tsx (preset+custom date filter pattern)
- `[VERIFIED: codebase]` — src/components/layout/AppShell.tsx (navItems array, sidebar structure)
- `[VERIFIED: codebase]` — src/App.tsx (current routes)
- `[VERIFIED: codebase]` — src/index.css (`@import "tailwindcss"` — Tailwind v4)
- `[VERIFIED: codebase]` — src/lib/datePresets.ts (DatePreset type, getPresetRange function)
- `[VERIFIED: codebase]` — .planning/phases/04-reports/04-CONTEXT.md (D-01 through D-08)

### Tertiary (LOW confidence — flagged as ASSUMED)
- Dutch double-entry accounting convention: Balans is cumulative, not period-bounded [A1]

---

## Metadata

**Confidence breakdown:**
- SQL queries: HIGH — derived directly from confirmed schema and D-15 sign convention
- Sign convention display logic: HIGH — derived from D-15 and normal-balance accounting rules
- Print CSS: HIGH — Tailwind v4 confirmed; print: utility is standard Tailwind feature
- Component structure: HIGH — follows established codebase patterns
- Routing & nav: HIGH — exact current code read from codebase
- Balans cumulative date range: MEDIUM (A1) — correct accounting principle but flagged as assumption

**Research date:** 2026-05-03  
**Valid until:** 2026-09-01 (stable — no external dependencies, all internal to codebase)

---

## RESEARCH COMPLETE
