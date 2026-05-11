# Phase 8: Bank Balance Reconciliation — Research

**Researched:** 2026-05-11
**Domain:** Tauri/React/SQLite — new page, DB query, Dutch amount parsing
**Confidence:** HIGH (all findings verified against codebase)

---

## Summary

Phase 8 adds a single-page "Afstemming" tab. The user sees the cumulative book balance of account 1010 (betaalrekening) from inception, types in their actual bank statement balance, and immediately sees the difference. No transaction list, no persistence, no schema changes.

All six research areas were verified directly against the codebase. The key surprises:

1. **`parseDutchAmountToCents` already exists** in `src/lib/format.ts` — fully implemented, handles Dutch notation "1.234,56", throws on negatives. No new parser needed.
2. **Account 1010 is NOT id=1010** — accounts are seeded without an explicit `id`, so SQLite assigns auto-increment rowids. The SQL query must join through `accounts` and filter by `a.code = '1010'`, not `s.account_id = 1010`.
3. **`getDb()` returns a `SerializedDb` wrapper** — all DB calls go through an async queue (`db.select()`, `db.execute()`). No `invoke()` or direct Tauri IPC — the `@tauri-apps/plugin-sql` package is abstracted behind `src/lib/db.ts`.

**Primary recommendation:** Add `getAccount1010Balance()` to `src/lib/grootboek.ts`, create `src/components/afstemming/AfstemmingPage.tsx` following the `BtwPage` useEffect+useState pattern, and wire nav + route. Total: ~3 tasks, ~120 lines of new code.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01**: New sidebar tab labelled "Afstemming"; route `/afstemming`; add to `navItems` in `AppShell.tsx`; add `<Route path="afstemming" element={<AfstemmingPage />} />` in `App.tsx`
- **D-02**: Summary card only — no transaction list; single card showing account label, cumulative book balance, bank balance input, difference row
- **D-03**: Ephemeral — bank balance NOT saved to DB or localStorage; re-entered each session
- **D-04**: Difference = `book − bank`; zero → `text-green-600`; non-zero → `text-amber-600`; use `formatCents(Math.abs(difference))` with sign prefix

### The Agent's Discretion
- Where to place `getAccount1010Balance()` — in `src/lib/grootboek.ts` (preferred) or new `src/lib/reconciliation.ts`
- Before input is entered: show nothing (difference row not mounted) — confirmed by UI-SPEC

### Deferred Ideas (OUT OF SCOPE)
- RECON-03: Reconciliation history — deferred to v2.1
- Multi-account reconciliation (any account beyond 1010) — deferred
- Persist last entered balance (localStorage) — rejected for v2.0
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RECON-01 | User can see the full cumulative book balance of account 1010 (betaalrekening) from inception to today in a dedicated view | New `getAccount1010Balance()` SQL query; code='1010' join pattern; `formatCents()` display |
| RECON-02 | User can enter the actual bank statement balance and immediately see the difference between the book balance and the actual balance | `parseDutchAmountToCents()` already exists; controlled input with onChange; difference computed inline |
</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Cumulative balance query | Database / Storage | — | Pure SQL `SUM` on splits table; no business logic needed in React |
| Input parsing (Dutch cents) | Frontend (lib) | — | `parseDutchAmountToCents` is a pure function in `src/lib/format.ts`; runs on every onChange |
| Difference computation | Frontend (component) | — | Arithmetic on two integer cent values; ephemeral, never persisted |
| Page layout & state | Frontend (component) | — | useEffect + useState pattern; AfstemmingPage owns all local state |
| Navigation wiring | Frontend (AppShell/App) | — | `navItems` array + React Router `<Route>` registration |

---

## Standard Stack

### Core (already installed — NO new packages needed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@tauri-apps/plugin-sql` | (via db.ts) | SQLite query execution | Already used by all lib files; via `getDb()` singleton |
| `react` + `react-dom` | (existing) | Component rendering + state | Project standard |
| `react-router-dom` | (existing) | HashRouter routing | Already used for all pages |
| `decimal.js` | ^10.6.0 | Cent arithmetic in `parseDutchAmountToCents` | Already used in `format.ts` |
| `vitest` | ^4.1.5 | Unit test runner | Already configured |

**No new packages required.** This phase adds zero new dependencies.

---

## File Inventory

### Files to CREATE
| File | Role |
|------|------|
| `src/components/afstemming/AfstemmingPage.tsx` | Full page component: data fetch, state machine, card layout, input, difference row |

### Files to MODIFY
| File | Change |
|------|--------|
| `src/lib/grootboek.ts` | Add `getAccount1010Balance()` function — new SQL query, new exported interface `Account1010Balance` |
| `src/components/layout/AppShell.tsx` | Add `{ label: 'Afstemming', to: '/afstemming' }` to `navItems` array (after BTW Aangifte, before Instellingen) |
| `src/App.tsx` | Add `import { AfstemmingPage }` and `<Route path="afstemming" element={<AfstemmingPage />} />` |

### Files to CREATE (tests)
| File | Role |
|------|------|
| `src/lib/format.test.ts` | Unit tests for `parseDutchAmountToCents` — pure function, no DB needed |

---

## Code Patterns Discovered

### 1. DB Query Pattern (`src/lib/grootboek.ts`)
```typescript
// Source: src/lib/grootboek.ts (verified)
import { getDb } from './db';

export async function getGrootboekEntries(
  accountId: number,
  from: string,
  to: string,
): Promise<GrootboekEntry[]> {
  const db = await getDb();
  return db.select<GrootboekEntry[]>(
    `SELECT ... FROM splits s JOIN transactions t ON s.transaction_id = t.id
     WHERE s.account_id = $1 AND t.is_deleted = 0 AND t.date BETWEEN $2 AND $3
     ORDER BY t.date ASC, s.id ASC`,
    [accountId, from, to],
  );
}
```

**New function to add** (`src/lib/grootboek.ts`):
```typescript
// NEW — no date filter; queries by account CODE not id
export interface Account1010Balance {
  balance_cents: number | null; // null if no transactions exist for account 1010
}

export async function getAccount1010Balance(): Promise<number | null> {
  const db = await getDb();
  const rows = await db.select<{ balance_cents: number | null }[]>(
    `SELECT SUM(s.amount_cents) AS balance_cents
     FROM splits s
     JOIN transactions t ON s.transaction_id = t.id
     JOIN accounts a ON s.account_id = a.id
     WHERE a.code = '1010'
       AND t.is_deleted = 0`,
    [],
  );
  return rows[0]?.balance_cents ?? null;
}
```

> **⚠️ CRITICAL:** Account 1010 is seeded with `INSERT OR IGNORE INTO accounts (code, name, ...)` — NO explicit `id`. SQLite assigns auto-increment rowids. Account code '1010' does NOT have `id = 1010`. The query MUST join through `accounts a` and filter by `a.code = '1010'`, NOT `s.account_id = 1010`.
> [VERIFIED: src-tauri/migrations/003_seed_rekeningschema.sql]

### 2. parseDutchAmountToCents (already exists)
```typescript
// Source: src/lib/format.ts (verified — function EXISTS, no new code needed)
export function parseDutchAmountToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Bedrag is verplicht');
  // Removes thousands-separator dots (e.g. "1.234,56" → "1234.56")
  const withoutThousands = trimmed.replace(/\.(?=\d{3}(?:[,]|$))/g, '');
  const normalized = withoutThousands.replace(',', '.');
  let d: Decimal;
  try { d = new Decimal(normalized); } catch { throw new Error(`Ongeldig bedrag: "${input}"`); }
  if (d.isNegative()) throw new Error('Bedrag moet positief zijn');
  if (d.isNaN()) throw new Error(`Ongeldig bedrag: "${input}"`);
  return d.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}
```
**The UI-SPEC's assumption that this function exists is CORRECT.** No new parser needed.

> Note: `parseDutchAmountToCents` throws on negative input. The AfstemmingPage must handle this — bank balance is always positive, so throwing on negatives is correct. [VERIFIED: src/lib/format.ts]

### 3. Page useEffect+useState Pattern (from `BtwPage.tsx`)
```typescript
// Source: src/components/btw/BtwPage.tsx (verified)
export function BtwPage() {
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async (...) => {
    setLoading(true)
    setError(null)
    try {
      // ... fetch from lib functions
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onbekende fout bij laden.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData(...) }, [loadData])

  return (
    <div className="max-w-5xl mx-auto p-6">
      {loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
      {error   && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {!loading && !error && <TheCard ... />}
    </div>
  )
}
```

**AfstemmingPage is simpler** — no `useCallback` needed (no parameters; `loadData` can be defined inline inside `useEffect`).

### 4. AppShell navItems Array
```typescript
// Source: src/components/layout/AppShell.tsx (verified)
const navItems: NavItem[] = [
  { label: 'Mutaties',     to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  { label: 'BTW Aangifte', to: '/btw-aangifte' },
  // INSERT: { label: 'Afstemming', to: '/afstemming' },
  { label: 'Instellingen', to: '/instellingen' },
  { label: 'Importeer',    to: '/import' },
]
```
NavLink active state is handled by existing `className` callback — no changes to NavLink logic.

### 5. Route Registration Pattern
```tsx
// Source: src/App.tsx (verified)
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"              element={<JournalPage />} />
  // ... existing routes
  // ADD: <Route path="afstemming"  element={<AfstemmingPage />} />
  <Route path="instellingen"         element={<SettingsPage />} />
</Route>
```

### 6. Full AfstemmingPage State Machine

```typescript
// State variables needed:
const [bookBalance, setBookBalance] = useState<number | null>(null)
const [loading, setLoading] = useState<boolean>(true)
const [error, setError] = useState<string | null>(null)
const [bankInput, setBankInput] = useState<string>('')
const [bankCents, setBankCents] = useState<number | null>(null)
const [parseError, setParseError] = useState<boolean>(false)

// Parse on every keystroke:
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

// Difference computation (only when both values are valid):
const difference = bookBalance !== null && bankCents !== null
  ? bookBalance - bankCents
  : null

const differenceLabel = difference === null ? null
  : difference === 0 ? formatCents(0)
  : difference > 0   ? '+' + formatCents(difference)
  : '−' + formatCents(Math.abs(difference))
```

### 7. Conditional Color Pattern
```tsx
// Source: src/components/grootboek/GrootboekPage.tsx (verified pattern)
// Book balance color: positive = gray-900, negative = red-600
<span className={`text-sm font-semibold ${bookBalance >= 0 ? 'text-gray-900' : 'text-red-600'}`}>
  {formatCents(bookBalance)}
</span>

// Difference color: zero = green-600, non-zero = amber-600 (UI-SPEC D-04)
<span className={`text-sm font-semibold ${difference === 0 ? 'text-green-600' : 'text-amber-600'}`}>
  {differenceLabel}
</span>
```

---

## Architecture Patterns

### System Architecture Diagram

```
User opens /afstemming tab
        │
        ▼
AfstemmingPage mounts
        │
        ▼
useEffect fires → getAccount1010Balance()
        │
        ├─► getDb() → SerializedDb (singleton, async queue)
        │       │
        │       ▼
        │   SQLite: SUM(s.amount_cents) WHERE a.code='1010' AND t.is_deleted=0
        │       │
        │       ▼
        │   returns: number | null
        │
        ├─► [loading=false] bookBalance state set
        │
        ▼
Card renders: "1010 · Betaalrekening" + bookBalance (formatCents)
        │
        ▼
User types into <input> (Banksaldo)
        │
        ▼
onChange → parseDutchAmountToCents(value)
        │
        ├─► success: bankCents state set → difference row renders
        └─► throws: parseError=true → "Ongeldig bedrag" shown; difference row hidden
```

### Recommended Project Structure
```
src/
├── components/
│   └── afstemming/          # NEW folder
│       └── AfstemmingPage.tsx  # NEW — full page component
├── lib/
│   └── grootboek.ts         # MODIFIED — add getAccount1010Balance()
│   └── format.ts            # READ-ONLY — parseDutchAmountToCents already exists
└── components/
    ├── layout/
    │   └── AppShell.tsx     # MODIFIED — navItems
    └── App.tsx              # MODIFIED — route
```

### Anti-Patterns to Avoid
- **Filtering by `s.account_id = 1010` (literal integer):** Wrong — accounts have auto-increment ids, not code-based ids. Must join through `accounts` and filter by `a.code = '1010'`.
- **Using window function for cumulative balance:** `getGrootboekEntries` uses `SUM() OVER(...)` for per-row running total. For a single total, use plain `SUM(s.amount_cents)` — simpler and faster.
- **Calling `parseFloat` directly:** The existing `parseDutchAmountToCents` uses `decimal.js` to avoid float rounding errors. Never replace it with `parseFloat` for cent arithmetic.
- **Debouncing the parse:** The UI-SPEC explicitly says no debounce — parse runs on every `onChange` for instant feedback.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dutch amount parsing | Custom regex/parseFloat | `parseDutchAmountToCents` in `format.ts` | Already handles thousands separators, decimal comma, float precision via decimal.js |
| Currency formatting | Custom string interpolation | `formatCents(n)` in `format.ts` | Already handles nl-NL locale, `€` symbol, 2 decimal places |
| DB connection | Direct `Database.load()` | `getDb()` from `src/lib/db.ts` | Serialized async queue prevents SQLITE_BUSY race conditions |
| Page routing | Custom router | React Router `<Route>` in `App.tsx` | Already configured with HashRouter |

---

## Common Pitfalls

### Pitfall 1: Account ID vs Account Code
**What goes wrong:** Writing `WHERE s.account_id = 1010` — this will either match no rows or the wrong account, because account IDs are auto-assigned by SQLite rowid, not derived from the account code.
**Why it happens:** The account code ('1010') looks like a number and matches the field name pattern `accountId`, leading to the assumption that code = id.
**How to avoid:** Always join through `accounts` table and filter by `a.code = '1010'` when targeting a specific account by code.
**Warning signs:** Query returns 0 rows even when transactions exist for betaalrekening.

### Pitfall 2: parseDutchAmountToCents throws on empty string
**What goes wrong:** If `bankInput` is `''` and `parseDutchAmountToCents('')` is called, it throws `'Bedrag is verplicht'`, which would set `parseError = true` on an empty field.
**Why it happens:** The function throws on empty input by design (it's also used in form validation where empty = required error).
**How to avoid:** Guard with `if (value.trim() === '') { setBankCents(null); setParseError(false); return; }` before calling the parser. The UI-SPEC state machine confirms this: "Idle (no input) → difference row absent" not "parse error."

### Pitfall 3: SUM returns NULL when no rows match
**What goes wrong:** `SUM(s.amount_cents)` returns SQL NULL (not 0) when there are no transactions for account 1010. `db.select<{balance_cents: number}[]>()` would deserialize this as `null`, causing downstream arithmetic to produce `NaN`.
**Why it happens:** SQL aggregate behavior — `SUM()` of an empty set is NULL, not 0.
**How to avoid:** Return type of `getAccount1010Balance()` must be `number | null`. In the component, check `bookBalance !== null` before rendering the balance row; show "Geen boekingen gevonden voor rekening 1010." for null (per UI-SPEC empty state).

### Pitfall 4: `formatCents` on negative difference
**What goes wrong:** `formatCents(-3210)` produces `"€ -32,10"` (Intl formatter puts the minus sign after `€ `), but the UI-SPEC wants `"−€ 32,10"` with the minus outside.
**Why it happens:** `formatCents` uses `Intl.NumberFormat` which formats negatives as `€ -X,XX`.
**How to avoid:** The component builds `differenceLabel` manually: `'−' + formatCents(Math.abs(difference))` for negative differences. Never pass a negative value to `formatCents` in this view — always use `Math.abs()` and prepend the sign prefix manually.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.5 |
| Config file | `vitest.config.ts` (exists) |
| Quick run command | `npx vitest run src/lib/format.test.ts` |
| Full suite command | `npx vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| RECON-01 | `getAccount1010Balance()` returns null when no rows | unit (pure SQL logic tested via stub) | manual only — requires Tauri runtime | ❌ manual |
| RECON-01 | `formatCents(bookBalance)` displays correctly | unit | `npx vitest run src/lib/format.test.ts` | ❌ Wave 0 |
| RECON-02 | `parseDutchAmountToCents('4.500,00')` → 450000 | unit | `npx vitest run src/lib/format.test.ts` | ❌ Wave 0 |
| RECON-02 | `parseDutchAmountToCents('')` throws | unit | `npx vitest run src/lib/format.test.ts` | ❌ Wave 0 |
| RECON-02 | difference = 0 → `text-green-600` | visual/manual | — | manual |
| RECON-02 | difference ≠ 0 → `text-amber-600` | visual/manual | — | manual |

### Sampling Rate
- **Per task commit:** `npx vitest run src/lib/format.test.ts`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/lib/format.test.ts` — covers `parseDutchAmountToCents` (Dutch notation, throws, negatives) and `formatCents` (zero, positive, negative)

*(Note: `src/lib/btw.test.ts` and `src/lib/import.test.ts` exist as examples of the test style to follow.)*

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — this phase is code/config changes only; all dependencies already installed).

---

## Security Domain

No authentication, no user data persistence, no external network calls. The only input (`bankInput`) is parsed to an integer and never stored or transmitted. ASVS categories V2/V3/V4/V6 do not apply.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | yes (minimal) | `parseDutchAmountToCents` throws on invalid input; result is integer cents — no injection risk |

SQLite query uses parameterized bindings via `db.select(..., [params])` — no string interpolation. [VERIFIED: src/lib/grootboek.ts]

---

## Key Implementation Decisions

### Decision 1: Where to put `getAccount1010Balance()`
**Recommendation:** Add to `src/lib/grootboek.ts` (not a new file). It's a DB query function that reads from the same `splits` + `transactions` schema. The CONTEXT.md names this the primary option. Keeps the lib small and focused.

### Decision 2: Query strategy for account 1010
**Must use:** `JOIN accounts a ON s.account_id = a.id WHERE a.code = '1010'`
**Must NOT use:** `WHERE s.account_id = 1010` (literal integer would target the wrong row)

### Decision 3: Empty input guard placement
**Must guard BEFORE calling parser:**
```typescript
if (value.trim() === '') { setBankCents(null); setParseError(false); return; }
```

### Decision 4: Difference sign format
Per UI-SPEC §Difference Computation:
- positive (book > bank): `'+' + formatCents(difference)`
- negative (bank > book): `'−' + formatCents(Math.abs(difference))` — note: Unicode minus `−` (U+2212), not hyphen-minus `-`
- zero: `formatCents(0)` — i.e., `"€ 0,00"`

### Decision 5: SQL NULL handling for empty account
`getAccount1010Balance()` returns `number | null`. Component must branch on null → empty state copy "Geen boekingen gevonden voor rekening 1010."

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Account code '1010' exists in the DB because migration 003 seeds it with `INSERT OR IGNORE` | Code Examples §1 | Low — migration is idempotent and always runs on DB init |
| A2 | The SQLite `SUM()` aggregate is available without restriction in the Tauri SQLite version | Code Examples §1 | Very low — standard SQL; confirmed SQLite 3.45.1 in codebase comment |

---

## Sources

### Primary (HIGH confidence) — all verified by reading source files
- `src/lib/format.ts` — `parseDutchAmountToCents` and `formatCents` implementation [VERIFIED]
- `src/lib/grootboek.ts` — DB query pattern, `getDb()` usage, `db.select()` signature [VERIFIED]
- `src/lib/db.ts` — `SerializedDb` wrapper, `getDb()` singleton, no direct `invoke()` [VERIFIED]
- `src/components/btw/BtwPage.tsx` — useEffect+useState+useCallback pattern [VERIFIED]
- `src/components/layout/AppShell.tsx` — `navItems` array structure, NavLink pattern [VERIFIED]
- `src/App.tsx` — Route registration, HashRouter pattern, import style [VERIFIED]
- `src-tauri/migrations/003_seed_rekeningschema.sql` — Account 1010 seeded by code, NOT by explicit id [VERIFIED]
- `src-tauri/migrations/001_initial_schema.sql` — `accounts.id` is INTEGER PRIMARY KEY (auto-increment) [VERIFIED]
- `vitest.config.ts` — test environment=node, globals=true, @/ alias [VERIFIED]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all verified against installed packages and source files
- Architecture: HIGH — all patterns read directly from existing pages
- SQL query strategy: HIGH — schema verified against migration files; account seed verified
- Pitfalls: HIGH — all verified against actual source behavior

**Research date:** 2026-05-11
**Valid until:** 2026-08-01 (stable schema; only changes if migrations are added)

---

## RESEARCH COMPLETE
