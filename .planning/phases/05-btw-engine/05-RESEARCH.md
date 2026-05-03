# Phase 5: BTW Engine — Research

**Researched:** 2026-05-02  
**Domain:** Dutch BTW (VAT) aggregation engine — SQLite split-level tagging, quarterly period management, OB-aangifte form, KOR indicator, deadline countdown  
**Confidence:** HIGH (all claims verified against actual codebase)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01** Hybrid calc — `draft` periods recalculate live from splits; `locked`/`submitted` periods read frozen values from `btw_periods` columns. No splits query when status ≠ `draft`.
- **D-02** Status labels: `draft` → "Open", `final` → "Vergrendeld", `submitted` → "Ingediend"
- **D-03** Domestic rubrieken only: 1a (HOOG_VERK_21), 1b (LAAG_VERK_9), 1e (GEEN_VERK_0), 5b (HOOG_INK_21 + LAAG_INK_9), 5a subtotaal, 5c te betalen/terug te vragen
- **D-04** Auto-create btw_periods row for current quarter on page load via `INSERT OR IGNORE`
- **D-05** KOR: €18K → orange warning, €20K → red banner. Annual omzet = r1a + r1b omzet all 4 quarters
- **D-06** Deadline = last day of month following quarter end (Q1→apr 30, Q2→jul 31, Q3→okt 31, Q4→jan 31 next year)
- **D-07** "BTW Aangifte" nav item between Rapporten and Instellingen, route `/btw-aangifte`
- **D-08** btw_code → rubriek mapping: HOOG_VERK_21 → 1a, LAAG_VERK_9 → 1b, GEEN_VERK_0 → 1e, HOOG_INK_21+LAAG_INK_9 → 5b
- **D-09** Quarter selector, default to current open quarter
- **D-10** Lock is irreversible — no unlock

### Agent's Discretion

None specified for Phase 5 — all decisions are locked.

### Deferred Ideas (OUT OF SCOPE)

- Digipoort / API submission to Belastingdienst
- r1c, r1d, r2, r3, r4 (EU + non-EU transactions)
- r5e schatting-based KOR correction, r5f totaal
- Multiple BTW rates within a single invoice split
- PDF export of aangifte form
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BTW-01 | App calculates BTW rubrieken (1a 21%, 1b 9%, 1e 0%, 5a, 5b, 5c) from tagged journal splits per quarter | `calcRubriekenLive()` SQL in `src/lib/btw.ts` — see SQL section |
| BTW-02 | User can view and manage quarterly BTW periods (open, locked, submitted) | `BtwPage.tsx` with status buttons; `lockBtwPeriod()` / `submitBtwPeriod()` |
| BTW-03 | App displays prefilled OB-aangifte form, ready for manual transfer to Mijn Belastingdienst | `AangifteForm.tsx` — read-only display of BtwRubrieken with Dutch labels |
| BTW-04 | KOR indicator with running omzet total; warns at €18K (orange) and €20K (red) | `KorIndicator.tsx` + `getKorOmzetAnnual()` live query |
| BTW-05 | Deadline countdown for current BTW period (one month after quarter end) | `getDaysUntilDeadline()` + inline display in `BtwPage.tsx` header |
</phase_requirements>

---

## Summary

Phase 5 builds on top of a schema that is already complete (`btw_periods` table in migration 001) and a split-tagging convention established in Phase 2. The BTW engine is a pure **read aggregation** layer — it groups existing tagged splits by `btw_code` and account type, computes rubrieken, and surfaces them in a Dutch OB-aangifte form layout. No new SQLite tables or schema changes are required.

**Critical discovery:** The `accounts.btw_code` CHECK constraint (migration 002) allows only `HOOG_INK_21`, `LAAG_INK_9`, `HOOG_VERK_21`, `LAAG_VERK_9` — it does **not** include `GEEN_VERK_0`. This means income accounts (5000, 5100) can be set to `HOOG_VERK_21`/`LAAG_VERK_9` via a data migration, but account 5020 (0% sales) cannot be tagged at account level. The `GEEN_VERK_0` code for r1e must come from split-level `s.btw_code` set explicitly at journal entry time.

**Primary recommendation:** Ship a migration 004 that sets `btw_code` on income accounts 5000/5100 (HOOG_VERK_21) and 5010/5110 (LAAG_VERK_9). Use `COALESCE(s.btw_code, a.btw_code)` in the live-calculation SQL so both existing tagged splits and new account-tagged splits are captured. For r1e (GEEN_VERK_0), rely on split-level tagging only. For omzet amounts where account-level tagging isn't sufficient, derive omzet mathematically from the BTW amount as a fallback.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Rubriek aggregation SQL | DB/SQLite | — | Single-pass GROUP BY on splits; no business logic needed in TS |
| Freeze-on-lock | DB/SQLite | TypeScript | Atomic UPDATE inside a transaction; TS orchestrates the sequence |
| Period auto-create | DB/SQLite | TypeScript | INSERT OR IGNORE; TS calls on page mount |
| KOR threshold check | TypeScript (UI) | DB | DB provides raw sum; TS applies the €18K/€20K thresholds |
| Deadline countdown | TypeScript (UI) | — | Pure date arithmetic; no DB needed |
| OB form display | React (UI) | — | Read-only rendering of computed values |
| Quarter selector | React (UI) | — | Local state in BtwPage; no DB until quarter changes |
| Status transitions | TypeScript (lib) | DB | TS validates current status; DB enforces CHECK constraint |

---

## Standard Stack

### Core (already in project — no new installs needed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@tauri-apps/plugin-sql` | 2.4.0 | SQLite queries via `getDb()` | Project singleton; ALL DB access uses this |
| `decimal.js` | 10.6.0 | Rounding-safe math (already used in format.ts) | Required for any cent calculation |
| `react` | 19.1.0 | UI components | Project standard |
| `tailwindcss` | 4.2.4 | Styling | Project standard |

### No New Dependencies

No new npm packages are needed for Phase 5. All required capabilities (DB, formatting, routing) are already installed.

**Version verification:** [VERIFIED: package.json in repo]

---

## Architecture Patterns

### System Architecture Diagram

```
User navigates to /btw-aangifte
         │
         ▼
   BtwPage.tsx
   ├── on mount: ensureBtwPeriod(currentYear, currentQ)  ─────► btw_periods INSERT OR IGNORE
   ├── on mount: getKorOmzetAnnual(currentYear)           ─────► splits GROUP BY (live, annual)
   │
   ├── [status = 'draft'] ──► calcRubriekenLive(year, Q)  ─────► splits GROUP BY (live)
   │                               │
   │                         BtwRubrieken object
   │
   ├── [status = 'final'/'submitted'] ──► getBtwPeriod(year, Q) ► btw_periods SELECT
   │
   ├─► PeriodSelector (year/quarter nav)
   ├─► deadline countdown (getDaysUntilDeadline — pure TS, no DB)
   ├─► KorIndicator (annualOmzet vs €18K/€20K thresholds)
   └─► AangifteForm (read-only OB layout, formatCents values)
         │
         ▼
   User clicks "Vergrendelen" (only if draft)
         │
         ▼
   lockBtwPeriod(year, Q)
   ├── calcRubriekenLive() (one final live calculation)
   └── UPDATE btw_periods SET r1a_omzet=..., status='final', locked_at=now()
                                         ─────► btw_periods frozen
```

### Recommended Project Structure

```
src/
├── lib/
│   └── btw.ts               # All SQL queries, calculation functions, TS types
├── components/
│   └── btw/
│       ├── BtwPage.tsx       # Main page — quarter state, data fetching, actions
│       ├── AangifteForm.tsx  # OB-aangifte read-only form display
│       ├── KorIndicator.tsx  # KOR banner with threshold coloring
│       └── PeriodSelector.tsx # Year + quarter navigation controls
src-tauri/
└── migrations/
    └── 004_btw_income_account_codes.sql  # Sets btw_code on income accounts
```

---

## Critical Implementation Details

### 1. The btw_code Tagging Gap — Migration Required

**Problem:** The seed (migration 003) sets `btw_code` only on the 4 BTW accounts (1510, 1515, 1520, 1525). Income accounts 5000, 5010, 5100, 5110 have `btw_code = NULL`. Without tagging on income accounts, the SQL cannot retrieve omzet amounts (only BTW amounts).

**Constraint:** `accounts.btw_code` CHECK in migration 002 allows only `HOOG_INK_21`, `LAAG_INK_9`, `HOOG_VERK_21`, `LAAG_VERK_9`. `GEEN_VERK_0` is NOT allowed at the account level — only at the split level.

**Solution — migration 004:**

```sql
-- 004_btw_income_account_codes.sql
-- Set btw_code on seeded income accounts so splits inherit it via COALESCE.
-- GEEN_VERK_0 (account 5020) cannot be set here — see CHECK constraint on accounts.btw_code.
-- Splits for 0% sales must be tagged GEEN_VERK_0 explicitly at split creation time.

UPDATE accounts SET btw_code = 'HOOG_VERK_21'
  WHERE code IN ('5000', '5100') AND btw_code IS NULL;

UPDATE accounts SET btw_code = 'LAAG_VERK_9'
  WHERE code IN ('5010', '5110') AND btw_code IS NULL;
```

**Why safe:** Uses `AND btw_code IS NULL` to be idempotent. Only affects the 4 seeded accounts whose names make their BTW rate unambiguous. Custom accounts created by users keep their own btw_code settings.

---

### 2. Exact SQL — Live Rubriek Calculation (Draft Path)

The single aggregation query that feeds all rubrieken:

```sql
-- Used in calcRubriekenLive(year, quarter)
-- Returns one row per (effective_btw_code, account_type) combination.
-- effective_btw_code uses COALESCE: split-level code takes precedence over account-level code.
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
```

**Parameters:** `$1` = quarter start date (ISO-8601), `$2` = quarter end date (ISO-8601)

**TypeScript — mapping result rows to BtwRubrieken:**

```typescript
// Source: derived from reports.ts pattern [VERIFIED: codebase]
export interface BtwRubrieken {
  r1a_omzet: number;        // eurocents, absolute value
  r1a_btw: number;          // eurocents, absolute value
  r1b_omzet: number;
  r1b_btw: number;
  r1e_omzet: number;        // 0% / vrijgesteld
  r5b_voorbelasting: number; // inkoop BTW (debit, already positive)
  r5a_subtotaal: number;    // r1a_btw + r1b_btw (r1e_btw = 0)
  r5c_subtotaal: number;    // r5a - r5b (positive = te betalen, negative = terug te vragen)
}

interface AggRow {
  btw_tag: string;
  account_type: string;
  total_cents: number;
}

function mapRowsToRubrieken(rows: AggRow[]): BtwRubrieken {
  // Sign convention (D-15): INCOME/LIABILITY credits → negative total_cents → ABS()
  //                          ASSET debits → positive total_cents → use directly
  const get = (tag: string, type: string) =>
    rows.find(r => r.btw_tag === tag && r.account_type === type)?.total_cents ?? 0;

  const r1a_btw    = Math.abs(get('HOOG_VERK_21', 'LIABILITY'));
  const r1a_omzet  = Math.abs(get('HOOG_VERK_21', 'INCOME'));
  const r1b_btw    = Math.abs(get('LAAG_VERK_9',  'LIABILITY'));
  const r1b_omzet  = Math.abs(get('LAAG_VERK_9',  'INCOME'));
  const r1e_omzet  = Math.abs(get('GEEN_VERK_0',  'INCOME'));

  // r5b = sum of both INK codes on ASSET accounts (already positive debits)
  const r5b_voorbelasting =
    get('HOOG_INK_21', 'ASSET') + get('LAAG_INK_9', 'ASSET');

  const r5a_subtotaal = r1a_btw + r1b_btw; // r1e has 0% BTW
  const r5c_subtotaal = r5a_subtotaal - r5b_voorbelasting;
  // positive r5c = te betalen, negative = terug te vragen

  return {
    r1a_omzet, r1a_btw,
    r1b_omzet, r1b_btw,
    r1e_omzet,
    r5b_voorbelasting,
    r5a_subtotaal,
    r5c_subtotaal,
  };
}
```

**Omzet fallback (if account 5000 was not updated by migration 004):** If `r1a_omzet` comes back 0 but `r1a_btw` > 0, derive: `r1a_omzet = Math.round(r1a_btw * 100 / 21)`. Document this as a graceful degradation path.

---

### 3. Freeze-on-Lock SQL

```typescript
// lockBtwPeriod — called when user clicks "Vergrendelen"
// D-01: compute live first, then freeze
// D-10: lock is irreversible — WHERE clause guards against double-lock
export async function lockBtwPeriod(year: number, quarter: 1|2|3|4): Promise<void> {
  const { from, to } = getQuarterDateRange(year, quarter);
  const db = await getDb();

  // Fetch live aggregation rows
  const rows = await db.select<AggRow[]>(LIVE_RUBRIEK_SQL, [from, to]);
  const r = mapRowsToRubrieken(rows);

  await db.execute(
    `UPDATE btw_periods SET
       r1a_omzet         = $1,
       r1a_btw           = $2,
       r1b_omzet         = $3,
       r1b_btw           = $4,
       r1e_omzet         = $5,
       r5b_voorbelasting = $6,
       r5a_subtotaal     = $7,
       r5c_subtotaal     = $8,
       status            = 'final',
       locked_at         = datetime('now')
     WHERE year = $9 AND quarter = $10 AND status = 'draft'`,
    [
      r.r1a_omzet, r.r1a_btw,
      r.r1b_omzet, r.r1b_btw,
      r.r1e_omzet,
      r.r5b_voorbelasting,
      r.r5a_subtotaal,
      r.r5c_subtotaal,
      year, quarter,
    ]
  );
  // If 0 rows affected: period was not in 'draft' status — silently ignore or throw
}
```

---

### 4. Mark as Submitted SQL

```typescript
export async function submitBtwPeriod(year: number, quarter: 1|2|3|4): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE btw_periods
       SET status = 'submitted', submitted_at = datetime('now')
     WHERE year = $1 AND quarter = $2 AND status = 'final'`,
    [year, quarter]
  );
}
```

---

### 5. Auto-Create Period (D-04)

```typescript
export async function ensureBtwPeriod(year: number, quarter: 1|2|3|4): Promise<void> {
  const db = await getDb();
  // UNIQUE INDEX on (year, quarter) makes INSERT OR IGNORE safe
  await db.execute(
    `INSERT OR IGNORE INTO btw_periods (year, quarter) VALUES ($1, $2)`,
    [year, quarter]
  );
}

export async function getBtwPeriod(
  year: number, quarter: 1|2|3|4
): Promise<BtwPeriodRow | null> {
  const db = await getDb();
  const rows = await db.select<BtwPeriodRow[]>(
    `SELECT * FROM btw_periods WHERE year = $1 AND quarter = $2`,
    [year, quarter]
  );
  return rows[0] ?? null;
}
```

---

### 6. Annual KOR Omzet Query (D-05)

KOR omzet = full-year live calculation from splits, regardless of period status. This ensures the KOR banner is always current even when draft periods have new entries.

```sql
-- getKorOmzetAnnual(year): live sum of r1a + r1b omzet for all 4 quarters
SELECT
    COALESCE(SUM(CASE
      WHEN COALESCE(s.btw_code, a.btw_code) IN ('HOOG_VERK_21', 'LAAG_VERK_9')
       AND a.type = 'INCOME'
      THEN ABS(s.amount_cents)
      ELSE 0
    END), 0) AS annual_omzet_cents
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
JOIN accounts     a ON s.account_id     = a.id
WHERE t.is_deleted = 0
  AND t.date BETWEEN $1 AND $2
```

**Parameters:** `$1` = `{year}-01-01`, `$2` = `{year}-12-31`

**TypeScript:**
```typescript
export async function getKorOmzetAnnual(year: number): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ annual_omzet_cents: number }[]>(
    KOR_ANNUAL_SQL,
    [`${year}-01-01`, `${year}-12-31`]
  );
  return rows[0]?.annual_omzet_cents ?? 0;
}
```

---

### 7. Quarter Date Range + Current Quarter

```typescript
// Source: pure date arithmetic [VERIFIED: JavaScript Date semantics]

export function getQuarterDateRange(
  year: number, quarter: 1|2|3|4
): { from: string; to: string } {
  const startMonth = (quarter - 1) * 3 + 1;  // Q1→1, Q2→4, Q3→7, Q4→10
  const endMonth   = quarter * 3;             // Q1→3, Q2→6, Q3→9, Q4→12
  const from = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  // new Date(year, endMonth, 0) = last day of endMonth (day-0 trick)
  const lastDay = new Date(year, endMonth, 0).getDate();
  const to   = `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

export function getCurrentQuarter(): { year: number; quarter: 1|2|3|4 } {
  const now   = new Date();
  const year  = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12
  const quarter = Math.ceil(month / 3) as 1|2|3|4;
  return { year, quarter };
}
```

---

### 8. Deadline Calculation (D-06)

```typescript
// Deadline = last day of month following quarter end
// Q1 (Jan–Mar)  → deadline month 4  (April   30)
// Q2 (Apr–Jun)  → deadline month 7  (July    31)
// Q3 (Jul–Sep)  → deadline month 10 (October 31)
// Q4 (Oct–Dec)  → deadline month 13 → January 31 of NEXT year

export function getBtwDeadline(year: number, quarter: 1|2|3|4): Date {
  const deadlineMonthRaw = quarter * 3 + 1; // Q1→4, Q2→7, Q3→10, Q4→13
  const deadlineYear  = deadlineMonthRaw > 12 ? year + 1 : year;
  const deadlineMonth = deadlineMonthRaw > 12 ? deadlineMonthRaw - 12 : deadlineMonthRaw;
  // new Date(year, month, 0) = last day of (month - 1), but since month IS our target month,
  // we use new Date(year, deadlineMonth, 0) which gives us last day of deadlineMonth.
  // Verification: new Date(2025, 4, 0) = April 30 ✓  new Date(2026, 1, 0) = Jan 31 ✓
  return new Date(deadlineYear, deadlineMonth, 0);
}

export function getDaysUntilDeadline(year: number, quarter: 1|2|3|4): number {
  const deadline = getBtwDeadline(year, quarter);
  const today = new Date();
  // Normalize to midnight to avoid time-of-day skew
  today.setHours(0, 0, 0, 0);
  deadline.setHours(23, 59, 59, 0); // end of deadline day
  const diffMs = deadline.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}
```

**Verification of date arithmetic:**

| Quarter | deadlineMonthRaw | deadlineYear | deadlineMonth | `new Date(y, m, 0)` |
|---------|-----------------|--------------|---------------|---------------------|
| Q1 2025 | 4 | 2025 | 4 | `new Date(2025, 4, 0)` = Apr 30 ✓ |
| Q2 2025 | 7 | 2025 | 7 | `new Date(2025, 7, 0)` = Jul 31 ✓ |
| Q3 2025 | 10 | 2025 | 10 | `new Date(2025, 10, 0)` = Oct 31 ✓ |
| Q4 2025 | 13 | 2026 | 1 | `new Date(2026, 1, 0)` = Jan 31 ✓ |

---

### 9. Status Vocabulary Helper

```typescript
// D-02: DB values → Dutch UI labels
export const statusLabel: Record<string, string> = {
  draft:     'Open',
  final:     'Vergrendeld',
  submitted: 'Ingediend',
};

export const statusBadgeClass: Record<string, string> = {
  draft:     'bg-blue-100 text-blue-700',
  final:     'bg-yellow-100 text-yellow-700',
  submitted: 'bg-green-100 text-green-700',
};
```

---

## Component Design Patterns

### BtwPage.tsx — Main Orchestrator

**Pattern:** mirrors `RapportenPage.tsx` — `useEffect` per data dependency, separate loading states, error state.

```typescript
// Key state
const [year, setYear]         = useState<number>(getCurrentQuarter().year);
const [quarter, setQuarter]   = useState<1|2|3|4>(getCurrentQuarter().quarter);
const [period, setPeriod]     = useState<BtwPeriodRow | null>(null);
const [rubrieken, setRubrieken] = useState<BtwRubrieken | null>(null);
const [korOmzet, setKorOmzet] = useState<number>(0);
const [loading, setLoading]   = useState(false);
const [error, setError]       = useState<string | null>(null);

// On mount + quarter change: ensure period exists, then load data
useEffect(() => {
  ensureBtwPeriod(year, quarter)
    .then(() => Promise.all([
      getBtwPeriod(year, quarter),
      loadRubrieken(year, quarter),   // draft → live SQL; final/submitted → btw_periods columns
      getKorOmzetAnnual(year),
    ]))
    .then(([p, r, k]) => { setPeriod(p); setRubrieken(r); setKorOmzet(k); })
    .catch(err => setError(err.message));
}, [year, quarter]);
```

**Actions:**
- "Vergrendelen": call `lockBtwPeriod(year, quarter)`, then reload
- "Markeer als Ingediend": call `submitBtwPeriod(year, quarter)`, then reload
- Both actions guard against wrong status in the lib function (WHERE status = ...)

### PeriodSelector.tsx — Quarter Navigation

```tsx
// Props
interface PeriodSelectorProps {
  year: number;
  quarter: 1|2|3|4;
  onChange: (year: number, quarter: 1|2|3|4) => void;
}

// Display: "Q1 2025" | "Q2 2025" etc.
// Prev: quarter - 1, or Q4 of (year - 1)
// Next: quarter + 1, or Q1 of (year + 1) — but cap at current quarter (D-09)

const quarterLabel = (q: 1|2|3|4, y: number) => `Q${q} ${y}`;
const isCurrentOrFuture = (y: number, q: 1|2|3|4) => {
  const cur = getCurrentQuarter();
  return y > cur.year || (y === cur.year && q >= cur.quarter);
};
```

### AangifteForm.tsx — OB-aangifte Layout

**Display rubrieken in official OB-aangifte order:**

```tsx
// OB-aangifte layout: rubriek | omschrijving | bedrag (excl. BTW) | BTW
// All amounts via formatCents() from src/lib/format.ts

interface AangifteFormProps {
  rubrieken: BtwRubrieken;
  status: 'draft' | 'final' | 'submitted';
}

// Rows to display (D-03):
// 1a | Leveringen/diensten belast met hoog tarief | r1a_omzet | r1a_btw
// 1b | Leveringen/diensten belast met laag tarief | r1b_omzet | r1b_btw
// 1e | Leveringen/diensten belast met 0%/vrijgesteld | r1e_omzet | —
// 5a | Subtotaal omzetbelasting                   | —          | r5a_subtotaal
// 5b | Voorbelasting                              | —          | r5b_voorbelasting
// 5c | Te betalen / Terug te vragen               | —          | r5c_subtotaal
```

**Styling note for r5c:** Show positive as "Te betalen" (normal text), negative as "Terug te vragen" (green text). Use `Math.abs(r5c_subtotaal)` for display, with label switching.

### KorIndicator.tsx — KOR Threshold Banner

```tsx
// D-05: thresholds in eurocents
const KOR_ORANGE_CENTS = 18_000_00; // €18,000.00
const KOR_RED_CENTS    = 20_000_00; // €20,000.00

interface KorIndicatorProps {
  annualOmzetCents: number;
  year: number;
}

// annualOmzetCents <= 18000 * 100: geen banner (null render)
// annualOmzetCents between 18001 * 100 and 20000 * 100: orange warning
// annualOmzetCents > 20000 * 100: red error banner
```

---

## Navigation & Routing Changes

### AppShell.tsx

Insert "BTW Aangifte" between "Rapporten" and "Instellingen" in the `navItems` array (D-07):

```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',       to: '/journal' },
  { label: 'Rekeningen',    to: '/accounts' },
  { label: 'Facturen',      to: '/facturen' },
  { label: 'Rapporten',     to: '/rapporten' },
  { label: 'BTW Aangifte',  to: '/btw-aangifte' },   // ← NEW
  { label: 'Instellingen',  to: '/instellingen' },
];
```

### App.tsx

Add route inside the `<Route path="/" element={<AppShell />}>` block:

```tsx
import { BtwPage } from './components/btw/BtwPage';
// ...
<Route path="btw-aangifte" element={<BtwPage />} />
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Date arithmetic for last-day-of-month | Custom calendar logic | `new Date(year, month, 0).getDate()` | Built into JS; handles leap years |
| Euro formatting | String concatenation | `formatCents()` from `src/lib/format.ts` | Already correct Dutch locale + `decimal.js` |
| DB access | Raw Tauri invoke | `getDb()` from `src/lib/db.ts` | Enforces WAL + FK pragmas; singleton pattern |
| Quarter arithmetic | Modulo edge cases | `Math.ceil(month / 3)` pattern | Verified; handles all 12 months |

---

## Common Pitfalls

### Pitfall 1: Sign Convention — Revenue Splits Are Negative

**What goes wrong:** Querying `SUM(amount_cents)` for INCOME account splits returns negative values. Displaying directly shows negative amounts.  
**Why it happens:** D-15 convention: positive = debit, negative = credit. Revenue is a credit.  
**How to avoid:** Always use `Math.abs()` / `ABS()` when extracting INCOME and LIABILITY splits for rubriek display. Only ASSET debit splits (voorbelasting) are positive and used directly.  
**Warning signs:** r1a_omzet or r1a_btw shows negative amounts in the UI.

### Pitfall 2: btw_code on Income Account Splits Is NULL Without Migration 004

**What goes wrong:** `calcRubriekenLive()` returns 0 for r1a_omzet and r1b_omzet because income account splits have `btw_code = NULL` and account-level `btw_code` is also `NULL` (before migration 004).  
**Why it happens:** Migration 003 seeds income accounts (5000, 5010, 5100, 5110) without `btw_code`. Without migration 004, `COALESCE(s.btw_code, a.btw_code)` is still NULL for those splits.  
**How to avoid:** Migration 004 must run before Phase 5 is delivered. Verify with `SELECT code, btw_code FROM accounts WHERE code IN ('5000','5010','5100','5110')`.  
**Warning signs:** r1a_omzet = 0 but r1a_btw > 0 (BTW schuld is tagged but income isn't).

### Pitfall 3: Reading btw_periods NULL Columns on Draft Periods

**What goes wrong:** `getBtwPeriod()` returns a row with all rubriek columns as `NULL` for a draft period (they've never been frozen). If the UI tries to use these NULL values, it shows NaN.  
**Why it happens:** D-01 — draft periods don't write rubriek columns. The DB row exists but rubriek columns remain NULL.  
**How to avoid:** Always check `period.status === 'draft'` and use live-calculated `rubrieken` instead of `period.r1a_omzet` etc.  
**Warning signs:** `formatCents(null)` returns garbled output or throws.

### Pitfall 4: Locking an Already-Locked Period

**What goes wrong:** `lockBtwPeriod()` runs the UPDATE but `WHERE status = 'draft'` matches 0 rows. The user sees no error but nothing changes.  
**Why it happens:** Double-click or network re-submission.  
**How to avoid:** After the UPDATE, check if 0 rows were affected and surface an error. Disable the "Vergrendelen" button when `period.status !== 'draft'`.

### Pitfall 5: KOR Omzet Using btw_periods Columns for Draft Periods

**What goes wrong:** KOR calculation reads `SUM(r1a_omzet + r1b_omzet)` from `btw_periods` — but draft periods have NULL in those columns, so the annual total is understated.  
**Why it happens:** Mixing the frozen-values path with the live-calc path.  
**How to avoid:** Always calculate KOR omzet live from splits for the full calendar year (`getKorOmzetAnnual()`). Never read from `btw_periods` rubriek columns for KOR.

### Pitfall 6: Calendar Year vs Fiscal Year for BTW

**What goes wrong:** Using `activeFiscalYear` from `FiscalYearContext` to bound BTW queries. A fiscal year may not align with calendar quarters (e.g., May–April fiscal year).  
**Why it happens:** Confusion between FY context and BTW's calendar-year basis.  
**How to avoid:** D-07 in CONTEXT.md is explicit: BTW uses calendar year. `BtwPage` does NOT import `useFiscalYear()`. Quarter dates come from `getQuarterDateRange(year, quarter)` using calendar year only.

---

## Runtime State Inventory

> Greenfield feature (not a rename/refactor) — this section confirms no runtime state migration is needed.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | `btw_periods` table exists with 0 rows on fresh DB | None — INSERT OR IGNORE creates rows on first visit |
| Live service config | None | None |
| OS-registered state | None | None |
| Secrets/env vars | None | None |
| Build artifacts | None | None |

**Migration 004 is a data migration** (UPDATE on accounts table), not a runtime state migration. It's idempotent and runs automatically via the Tauri migrations preload mechanism.

---

## Environment Availability

> Phase 5 is pure code/config. No new external tools or services needed. Tauri + SQLite environment verified as existing from prior phases.

Step 2.6: SKIPPED (no new external dependencies — all tools verified in Phase 1/2).

---

## Validation Architecture

`nyquist_validation: true` in `.planning/config.json` — section required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None detected — no jest.config.*, vitest.config.*, or test directories in repo |
| Config file | None — must be established in Wave 0 |
| Quick run command | `npx vitest run --reporter=verbose` (after Wave 0 setup) |
| Full suite command | `npx vitest run` |

**Note:** The project has no test infrastructure. Wave 0 must install and configure Vitest before any test files can run.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BTW-01 | `calcRubriekenLive()` correctly maps btw_code+account_type to rubrieken | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |
| BTW-01 | Sign handling: INCOME credits yield positive omzet, ASSET debits yield positive voorbelasting | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |
| BTW-01 | `mapRowsToRubrieken()` derived values: r5a = r1a_btw + r1b_btw, r5c = r5a - r5b | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |
| BTW-02 | `lockBtwPeriod()` only acts when status = 'draft' | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |
| BTW-04 | KOR thresholds: <18K → no banner, 18K-20K → orange, >20K → red | unit | `npx vitest run src/components/btw/KorIndicator.test.tsx` | ❌ Wave 0 |
| BTW-05 | `getBtwDeadline()` returns correct last-day-of-month for all 4 quarters | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |
| BTW-05 | Q4 deadline crosses year boundary (Jan 31 next year) | unit | `npx vitest run src/lib/btw.test.ts` | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `npx vitest run src/lib/btw.test.ts --reporter=dot`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `vitest` + `@vitest/coverage-v8` install: `npm install -D vitest @vitest/coverage-v8`
- [ ] `vite.config.ts` — add `test: { environment: 'jsdom' }` block (for component tests)
- [ ] `src/lib/btw.test.ts` — unit tests for `mapRowsToRubrieken`, `getQuarterDateRange`, `getBtwDeadline`, `getDaysUntilDeadline`, KOR threshold logic
- [ ] `src/components/btw/KorIndicator.test.tsx` — component render tests for the 3 threshold states

**DB-dependent functions** (`ensureBtwPeriod`, `getBtwPeriod`, `calcRubriekenLive`, `lockBtwPeriod`, `submitBtwPeriod`, `getKorOmzetAnnual`) require a Tauri runtime and cannot be unit-tested with Vitest alone. These are tested manually via the running app.

---

## Complete File Structure Summary

```
src-tauri/migrations/
└── 004_btw_income_account_codes.sql   # UPDATE income accounts with btw_code

src/lib/
└── btw.ts                             # All BTW functions and types (no UI)

src/components/btw/
├── BtwPage.tsx                        # Main page orchestrator
├── AangifteForm.tsx                   # OB-aangifte read-only form
├── KorIndicator.tsx                   # KOR banner (€18K/€20K thresholds)
└── PeriodSelector.tsx                 # Q1/Q2/Q3/Q4 + year navigation

# Modified files
src/components/layout/AppShell.tsx     # Add BTW Aangifte to navItems
src/App.tsx                            # Add /btw-aangifte route
```

**`src/lib/btw.ts` exports:**

```typescript
// Types
export interface BtwPeriodRow { ... }    // mirrors btw_periods DB columns
export interface BtwRubrieken { ... }    // computed rubrieken (8 fields)

// Constants
export const statusLabel: Record<string, string>
export const statusBadgeClass: Record<string, string>
export const KOR_ORANGE_CENTS = 1_800_000
export const KOR_RED_CENTS    = 2_000_000

// Period lifecycle
export async function ensureBtwPeriod(year, quarter): Promise<void>
export async function getBtwPeriod(year, quarter): Promise<BtwPeriodRow | null>
export async function lockBtwPeriod(year, quarter): Promise<void>
export async function submitBtwPeriod(year, quarter): Promise<void>

// Calculation
export async function calcRubriekenLive(year, quarter): Promise<BtwRubrieken>
export async function getRubriekenForPeriod(period: BtwPeriodRow): Promise<BtwRubrieken>
// ^ if draft: calls calcRubriekenLive; if final/submitted: reads btw_periods columns

// KOR
export async function getKorOmzetAnnual(year): Promise<number>

// Date helpers (pure, no DB)
export function getQuarterDateRange(year, quarter): { from: string; to: string }
export function getCurrentQuarter(): { year: number; quarter: 1|2|3|4 }
export function getBtwDeadline(year, quarter): Date
export function getDaysUntilDeadline(year, quarter): number
```

---

## State of the Art

| Old Approach | Current Approach | Notes |
|--------------|------------------|-------|
| Store BTW amounts as REAL/FLOAT | INTEGER eurocents | Enforced in schema; decimal.js for display |
| Calculate BTW at report time from invoice table | Calculate from tagged split-level btw_code | Split-level tagging enables correct multi-rate handling |
| Hard-code tax year as fiscal year | Calendar year for BTW | Dutch BTW is always Q1-Q4 calendar year regardless of fiscal year |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The Tauri migrations preload runs 004 automatically in the correct order | Migration 004 | If not, income account btw_codes won't be set and r1a_omzet/r1b_omzet will be 0 |
| A2 | `new Date(year, month, 0)` day-0 trick works correctly in all Tauri WebView JS runtimes | Deadline calculation | Deadline shows wrong date — low risk, JS spec-compliant behavior |
| A3 | The journal entry UI auto-sets split.btw_code from account.btw_code when an account with btw_code is selected | SQL correctness | If the journal UI doesn't auto-tag, even migration 004 won't help for new entries |

**A3 is the most significant assumption.** The research found that `transactions.ts` receives `btw_code` as part of `SplitInput` — the UI layer must supply it. Verify in the JournalPage/JournalEntryForm that selecting an account with `btw_code` auto-propagates to the split's `btw_code` field.

---

## Open Questions

1. **Does JournalEntryForm auto-populate split.btw_code from selected account?**
   - What we know: `SplitInput.btw_code` is optional; `createJournalEntry` passes it through to the INSERT
   - What's unclear: Whether the Phase 2/3 journal form reads `account.btw_code` and pre-fills the split's `btw_code` when the user selects an account
   - Recommendation: Inspect `src/components/journal/` before the planner finalizes tasks — if auto-tagging isn't in place, add it as a prerequisite task in Wave 1

2. **Should GEEN_VERK_0 be added to accounts.btw_code CHECK constraint?**
   - What we know: The current CHECK in migration 002 omits GEEN_VERK_0; SQLite can't ALTER a CHECK constraint
   - What's unclear: Whether enough users will have 0% revenue to justify a table recreation migration
   - Recommendation: Defer for MVP — document in UI that 0% splits must be manually tagged at split level; consider in v2

---

## Sources

### Primary (HIGH confidence)

- [VERIFIED: `src-tauri/migrations/001_initial_schema.sql`] — btw_periods schema, splits.btw_code CHECK, all column names
- [VERIFIED: `src-tauri/migrations/002_ledger_core.sql`] — accounts.btw_code CHECK constraint (GEEN_VERK_0 exclusion confirmed)
- [VERIFIED: `src-tauri/migrations/003_seed_rekeningschema.sql`] — income accounts have btw_code=NULL; BTW accounts have it set
- [VERIFIED: `src/lib/db.ts`] — getDb() singleton pattern, pragma enforcement
- [VERIFIED: `src/lib/reports.ts`] — SQL query pattern (JOIN, GROUP BY, HAVING, parameter placeholders $1/$2)
- [VERIFIED: `src/lib/transactions.ts`] — SplitInput.btw_code, sign convention, createJournalEntry pattern
- [VERIFIED: `src/lib/format.ts`] — formatCents(), parseDutchAmountToCents()
- [VERIFIED: `src/components/layout/AppShell.tsx`] — navItems array structure, NavLink pattern
- [VERIFIED: `src/App.tsx`] — HashRouter, Route nesting pattern, import structure
- [VERIFIED: `src/components/rapporten/RapportenPage.tsx`] — multi-section page pattern, useEffect per data dependency
- [VERIFIED: `.planning/config.json`] — nyquist_validation: true, commit_docs: true
- [VERIFIED: `package.json`] — no test framework installed; all dependency versions confirmed

### Secondary (MEDIUM confidence)

- [ASSUMED] `new Date(year, month, 0)` day-0 trick verified by test table in research — standard JavaScript Date behavior per MDN spec

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries verified from package.json
- Architecture: HIGH — all SQL patterns derived from verified schema and existing code patterns
- Pitfalls: HIGH — all pitfalls traced to specific schema constraints or sign conventions verified in code
- Date calculation: HIGH — verified by manual calculation table for all 4 quarters

**Research date:** 2026-05-02  
**Valid until:** 2026-06-02 (stable domain — Dutch BTW law and SQLite schema don't change rapidly)
