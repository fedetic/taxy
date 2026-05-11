# Phase 9: BTW Aangifte Validation — Research

**Researched:** 2026-05-11
**Domain:** TypeScript / React / Vitest — pure function extraction, date arithmetic, indicator UI component
**Confidence:** HIGH — all findings verified against actual codebase

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**D-01 — Deadline holiday shift**
- Weekend-only shift: if `getBtwDeadline()` returns a Saturday → add 2 days (Monday); if Sunday → add 1 day (Monday)
- No public holidays — Dutch national holidays (Koningsdag etc.) are deliberately excluded for simplicity
- The shift logic lives in `getBtwDeadline()` itself so all callers benefit automatically

**D-02 — Validation panel placement**
- New `ValidationPanel` component rendered below `AangifteForm` in `BtwPage.tsx`
- Props: `rubrieken: BtwRubrieken | null`, `status: BtwPeriodRow['status']`

**D-03 — Validation rules (agent choice)**
- ✅ PASS ("Aangifte compleet") — rubrieken loaded AND (r5a_subtotaal ≠ 0 OR r5b_voorbelasting ≠ 0) AND status is `draft` or `final`
- ⚠ WARN ("Geen boekingen gevonden") — rubrieken loaded but all zero (r5a=0 AND r5b=0); legitimate for zero-BTW quarters
- ℹ INFO ("Al ingediend") — status is `submitted`
- Totals consistency check: Math.abs(r5a_subtotaal − r5b_voorbelasting − r5c_subtotaal) ≤ 1; show ⚠ if mismatch

**D-04 — Net amount display**
- `r5c_subtotaal` already rendered in `AangifteForm` — no new display needed

**No new Tauri commands, DB queries, or routes required.**

### the agent's Discretion

- Exact ValidationPanel internal structure (rows vs card sections)
- Whether to extract validation logic as a pure function in `btw.ts` (recommended) or keep it inline in the component
- Icon/symbol choices (✅ ⚠ ℹ vs Tailwind SVGs)

### Deferred Ideas (OUT OF SCOPE)

- Dutch public holiday table (Koningsdag, Kerst, Pasen, etc.) — explicitly excluded
- Digipoort / automatic submission — Phase 10/11
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BTW-06 | Correct filing deadline for selected period, adjusted for weekends | Weekend shift logic in `getBtwDeadline()` documented below with verified test cases |
| BTW-07 | Validation panel shows net amount to pay/receive | Confirmed already displayed in `AangifteForm` r5c row (lines 130–141) — no new work |
| BTW-08 | Validation indicators: completeness, totals consistency, readiness | `computeValidationResult()` pure function pattern documented below |
</phase_requirements>

---

## Summary

Phase 9 adds three focused enhancements to the existing BTW tab. All data is already in memory in `BtwPage.tsx`. No backend changes are needed.

**Change 1 — `getBtwDeadline()` weekend shift:** The function currently returns the raw last calendar day (e.g., 30 April). Adding a `while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)` loop after the Date construction shifts Saturday or Sunday deadlines to the following Monday. This fix automatically propagates to `getDaysUntilDeadline()` and to the deadline countdown already shown in `BtwPage.tsx`. **Critical: the existing `getBtwDeadline(2025, 4)` test in `btw.test.ts` will BREAK** because January 31, 2026 is a Saturday — it must be updated to use a year where Jan 31 is a weekday (e.g., 2024 → Jan 31, 2025 = Friday).

**Change 2 — `ValidationPanel` component:** A new standalone indicator component in `src/components/btw/`, following the exact pattern of `KorIndicator`. The validation logic is extracted as a pure function `computeValidationResult()` in `src/lib/btw.ts`, making it testable without a DOM environment. `ValidationPanel.tsx` imports this function and renders the result.

**Change 3 — `BtwPage.tsx` integration:** A one-line addition rendering `<ValidationPanel>` immediately after `<AangifteForm>` in the existing `{rubrieken && period && !loading && ...}` guard block.

**Primary recommendation:** Extract `computeValidationResult()` as a pure function in `btw.ts`, test it in `btw.test.ts`, and keep `ValidationPanel.tsx` as a pure render layer. This matches the existing KorIndicator pattern and requires zero test infrastructure changes.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Weekend shift date logic | `src/lib/btw.ts` (pure function) | — | Logic is pure, testable, reused by all callers including `getDaysUntilDeadline` |
| Validation rule evaluation | `src/lib/btw.ts` (pure function) | — | Pure function → testable in `node` environment; no DOM dependency |
| Validation UI rendering | `src/components/btw/ValidationPanel.tsx` | — | Render layer only; reads precomputed `ValidationResult` |
| BtwPage orchestration | `src/components/btw/BtwPage.tsx` | — | Already owns rubrieken state and period; adds one `<ValidationPanel>` line |

---

## Standard Stack

### Core (already in project)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Vitest | (existing) | Unit tests for pure functions | Already configured; `environment: 'node'` — no jsdom needed for pure function tests |
| React 18 | (existing) | Component rendering | Project stack |
| Tailwind CSS | (existing) | Styling with `text-green-600` / `text-amber-600` / `text-red-600` | Established color convention in codebase |

No new packages required. [VERIFIED: package.json, vitest.config.ts]

### Test framework details
| Property | Value |
|----------|-------|
| Framework | Vitest (node environment) |
| Config file | `vitest.config.ts` |
| Quick run | `npx vitest run` |
| Full suite | `npx vitest run` |
| Current passing | 35/35 tests [VERIFIED: live run] |

---

## Architecture Patterns

### System Architecture Diagram

```
BtwPage.tsx (orchestrator)
  │
  ├─ loadData() ─────────────────────────────────► src/lib/btw.ts
  │   └─ calcRubriekenLive / frozen btw_periods     getBtwDeadline() ← MODIFIED
  │                                                  getDaysUntilDeadline() ← auto-benefits
  │                                                  computeValidationResult() ← NEW
  │
  ├─► <AangifteForm rubrieken status />  (unchanged)
  │
  └─► <ValidationPanel rubrieken status />  ← NEW (reads already-loaded state)
          │
          └─ computeValidationResult(rubrieken, status)  ← pure, in btw.ts
               returns ValidationResult[]
```

### Recommended Project Structure (delta only)

```
src/
├── lib/
│   └── btw.ts                  # MODIFY: add weekend shift + computeValidationResult()
├── components/
│   └── btw/
│       ├── BtwPage.tsx         # MODIFY: add <ValidationPanel> after <AangifteForm>
│       ├── ValidationPanel.tsx # NEW: render layer only
│       ├── KorIndicator.tsx    # unchanged — pattern reference
│       └── KorIndicator.test.tsx  # unchanged
```

### Pattern 1: Weekend Shift in `getBtwDeadline()`

**What:** Add a `while` loop after computing the base Date. Mutate local variable before returning.
**When to use:** Saturday (getDay()=6) and Sunday (getDay()=0) must both shift forward.

```typescript
// Source: src/lib/btw.ts, replacing current return statement
export function getBtwDeadline(year: number, quarter: 1 | 2 | 3 | 4): Date {
  const nextMonths = [4, 7, 10, 1]
  const nextMonth = nextMonths[quarter - 1]
  const deadlineYear = quarter === 4 ? year + 1 : year
  const d = new Date(deadlineYear, nextMonth, 0)
  // D-01: weekend shift — Saturday (+2) or Sunday (+1) → Monday
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
  return d
}
```

[VERIFIED: logic confirmed via node -e testing against real calendar dates]

**Edge case note:** The `while` loop (vs `if/else`) handles the purely theoretical case where the shifted date is also a weekend day. With weekends-only rules, a single iteration is always sufficient — Saturday becomes Monday (+2), Sunday becomes Monday (+1). The loop future-proofs for holiday additions.

### Pattern 2: `computeValidationResult()` Pure Function in `btw.ts`

**What:** Pure function that evaluates the D-03 ruleset, returns a typed array of checks.
**When to use:** Called only by `ValidationPanel.tsx`; tested in `btw.test.ts` without DOM.

```typescript
// Source: NEW, to be added to src/lib/btw.ts

export type ValidationState = 'pass' | 'warn' | 'info'

export interface ValidationCheck {
  state: ValidationState
  label: string
  detail?: string
}

export function computeValidationResult(
  rubrieken: BtwRubrieken | null,
  status: BtwPeriodRow['status'],
): ValidationCheck[] {
  const checks: ValidationCheck[] = []

  // INFO: period already submitted — no errors possible
  if (status === 'submitted') {
    checks.push({ state: 'info', label: 'Al ingediend' })
    return checks
  }

  if (rubrieken === null) {
    checks.push({ state: 'warn', label: 'Geen gegevens beschikbaar' })
    return checks
  }

  // Completeness check: at least one BTW booking
  const hasBookings = rubrieken.r5a_subtotaal !== 0 || rubrieken.r5b_voorbelasting !== 0
  if (hasBookings) {
    checks.push({ state: 'pass', label: 'Aangifte compleet' })
  } else {
    checks.push({
      state: 'warn',
      label: 'Geen boekingen gevonden',
      detail: 'Correct voor kwartalen zonder BTW-transacties.',
    })
  }

  // Totals consistency check: r5a − r5b === r5c (allow ±1 cent rounding)
  const diff = Math.abs(rubrieken.r5a_subtotaal - rubrieken.r5b_voorbelasting - rubrieken.r5c_subtotaal)
  if (diff <= 1) {
    checks.push({ state: 'pass', label: 'Totalen kloppen' })
  } else {
    checks.push({
      state: 'warn',
      label: 'Totalen kloppen niet',
      detail: `Afwijking: ${diff} cent. Controleer de boekingen.`,
    })
  }

  return checks
}
```

[ASSUMED: The specific Dutch label text; user can adjust wording in review]

### Pattern 3: `ValidationPanel.tsx` Component (KorIndicator-shaped)

**What:** Pure render layer. No logic — imports `computeValidationResult`, maps result to JSX rows.
**Color conventions:** `text-green-600` (pass), `text-amber-600` (warn), `text-red-600` (error — not used in current ruleset), `text-blue-600` (info)

```tsx
// Source: NEW — src/components/btw/ValidationPanel.tsx
// Follows KorIndicator.tsx pattern: named export, functional, no internal state
import { computeValidationResult } from '../../lib/btw'
import type { BtwRubrieken, BtwPeriodRow } from '../../lib/btw'

interface ValidationPanelProps {
  rubrieken: BtwRubrieken | null
  status: BtwPeriodRow['status']
}

const stateConfig = {
  pass: { icon: '✅', textClass: 'text-green-600' },
  warn: { icon: '⚠', textClass: 'text-amber-600' },
  info: { icon: 'ℹ', textClass: 'text-blue-600' },
}

export function ValidationPanel({ rubrieken, status }: ValidationPanelProps) {
  const checks = computeValidationResult(rubrieken, status)
  return (
    <div className="mt-4 border border-gray-200 rounded-lg p-4 space-y-2">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
        Validatie
      </p>
      {checks.map((check, i) => {
        const cfg = stateConfig[check.state]
        return (
          <div key={i} className="flex items-start gap-2">
            <span className={`text-sm mt-0.5 ${cfg.textClass}`}>{cfg.icon}</span>
            <div>
              <p className={`text-sm font-medium ${cfg.textClass}`}>{check.label}</p>
              {check.detail && (
                <p className="text-xs text-gray-500">{check.detail}</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
```

[ASSUMED: Exact visual styling; matches project conventions but can be adjusted]

### Pattern 4: BtwPage.tsx Integration

**What:** Add `<ValidationPanel>` after `<AangifteForm>` in the existing guard block.
**Where:** Lines 167–174 in `BtwPage.tsx`. Add import at top, add component inline.

```tsx
// Source: src/components/btw/BtwPage.tsx — delta only

// Add import at top with other btw imports:
import { ValidationPanel } from './ValidationPanel'

// In JSX, after <AangifteForm .../>:
{rubrieken && period && !loading && (
  <>
    <AangifteForm
      rubrieken={rubrieken}
      status={period.status}
      onLock={handleLock}
      onSubmit={handleSubmit}
    />
    <ValidationPanel rubrieken={rubrieken} status={period.status} />
  </>
)}
```

[VERIFIED: existing BtwPage.tsx structure at lines 166–174]

### Anti-Patterns to Avoid

- **Putting validation logic inside `ValidationPanel.tsx`:** Logic becomes untestable (node environment, no DOM). Extract to `btw.ts` as a pure function — mirrors the `getKorStatus` / `KorIndicator` split.
- **Using `if/else` for weekend shift instead of `while`:** Works for this use case but is less future-proof. The while loop is already recommended in CONTEXT.md specifics.
- **Modifying `AangifteForm.tsx` to add r5c display:** D-04 confirms it's already there. Don't touch.
- **Wrapping `<AangifteForm>` and `<ValidationPanel>` in a Fragment without updating the existing conditional:** The current block `{rubrieken && period && !loading && <AangifteForm .../>}` must be wrapped in `<>...</>` to hold both siblings.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Date arithmetic for deadline | Custom month/day calculator | `new Date(year, month, 0)` trick already in codebase | Already correct and tested |
| Currency formatting | Custom euros formatter | `formatCents()` from `src/lib/format.ts` | Uses `Intl.NumberFormat('nl-NL')` — handles edge cases |
| Test DOM environment | jsdom setup for component tests | Pure function pattern (no DOM needed) | `vitest.config.ts` uses `environment: 'node'` — keep it simple |

---

## Common Pitfalls

### Pitfall 1: Existing `getBtwDeadline(2025, 4)` test breaks after weekend shift

**What goes wrong:** `btw.test.ts` line 98–102 tests `getBtwDeadline(2025, 4)` expecting `month=0, date=31`. After adding the weekend shift, January 31, 2026 is a **Saturday**, so the function now returns **Monday February 2, 2026** (`month=1, date=2`). The test fails.

**Why it happens:** The test was written when `getBtwDeadline` returned raw calendar dates. The specific year 2025 happens to have a Q4 deadline on a weekend.

**How to avoid:** Update the existing test to use `getBtwDeadline(2024, 4)` → January 31, 2025 = **Friday** = no shift → test still expects `month=0, date=31`. [VERIFIED: node -e calendar check]

**Warning signs:** `npx vitest run` shows `btw.test.ts > getBtwDeadline > Q4 deadline = 31 januari volgend jaar` FAIL.

### Pitfall 2: Forgetting to wrap `<AangifteForm>` and `<ValidationPanel>` in Fragment

**What goes wrong:** JSX syntax error — React requires a single root element inside `{}` expressions. The current code `{rubrieken && period && !loading && <AangifteForm .../>}` is a single element; adding a sibling requires a Fragment wrapper `<>...</>`.

**How to avoid:** Replace the expression with `{rubrieken && period && !loading && (<>...</>)}`.

### Pitfall 3: `getDay()` returns 0 for Sunday (not 7)

**What goes wrong:** Developer writes `d.getDay() === 7` for Sunday — this is always false. `getDay()` returns 0=Sunday, 1=Monday, ..., 6=Saturday.

**How to avoid:** The while loop `while (d.getDay() === 0 || d.getDay() === 6)` is correct — Sunday=0, Saturday=6. [VERIFIED: node -e confirmed Q1 2023 Sunday shift to Monday]

### Pitfall 4: `BtwPeriodRow['status']` type vs string literal

**What goes wrong:** `ValidationPanel` props type uses `string` for status, losing exhaustive type checking.

**How to avoid:** Use `BtwPeriodRow['status']` (which is `'draft' | 'final' | 'submitted'`) as the type. `BtwPeriodRow` is exported from `btw.ts`. [VERIFIED: btw.ts line 32]

---

## Code Examples

### Verified: `getBtwDeadline` weekend shift test cases
```typescript
// From node -e verification — use these as test cases in btw.test.ts
// Q1 2023: April 30 = Sunday → Monday May 1
getBtwDeadline(2023, 1) // → getFullYear=2023, getMonth=4, getDate=1, getDay='Mon'

// Q1 2022: April 30 = Saturday → Monday May 2
getBtwDeadline(2022, 1) // → getFullYear=2022, getMonth=4, getDate=2, getDay='Mon'

// Q1 2025: April 30 = Wednesday → no shift (existing test still valid)
getBtwDeadline(2025, 1) // → getFullYear=2025, getMonth=3, getDate=30, getDay='Wed'

// Q4 2024: January 31, 2025 = Friday → no shift (replacement for broken Q4 2025 test)
getBtwDeadline(2024, 4) // → getFullYear=2025, getMonth=0, getDate=31, getDay='Fri'

// Q3 2021: October 31 = Sunday → Monday November 1
getBtwDeadline(2021, 3) // → getFullYear=2021, getMonth=10, getDate=1, getDay='Mon'
```
[VERIFIED: node -e against JS Date API — all confirmed correct]

### Verified: BtwPeriodRow status type
```typescript
// From src/lib/btw.ts line 32
export interface BtwPeriodRow {
  status: 'draft' | 'final' | 'submitted'
  // ...
}
// Usage in ValidationPanel props:
interface ValidationPanelProps {
  rubrieken: BtwRubrieken | null
  status: BtwPeriodRow['status']   // ✓ correct
}
```

### Verified: Color conventions from AfstemmingPage.tsx
```tsx
// text-green-600 = zero difference / positive state
// text-amber-600 = non-zero difference / warning
// text-red-600 = error state (used in BtwPage deadline urgency display)
// text-blue-600 = informational (not present in existing btw components — use for INFO state)
```
[VERIFIED: AfstemmingPage.tsx line 121, BtwPage.tsx lines 143–155]

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (node environment — no jsdom) |
| Config file | `vitest.config.ts` |
| Quick run command | `npx vitest run` |
| Full suite command | `npx vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BTW-06 | `getBtwDeadline` shifts Saturday deadline → Monday (+2) | unit | `npx vitest run src/lib/btw.test.ts` | ✅ exists — needs new test cases |
| BTW-06 | `getBtwDeadline` shifts Sunday deadline → Monday (+1) | unit | `npx vitest run src/lib/btw.test.ts` | ✅ exists — needs new test cases |
| BTW-06 | `getBtwDeadline` weekday deadline unchanged | unit | `npx vitest run src/lib/btw.test.ts` | ✅ exists — `getBtwDeadline(2025, 1)` still valid |
| BTW-08 | `computeValidationResult` returns PASS for period with bookings | unit | `npx vitest run src/lib/btw.test.ts` | ❌ — new test cases in existing file |
| BTW-08 | `computeValidationResult` returns WARN for zero-booking period | unit | `npx vitest run src/lib/btw.test.ts` | ❌ — new test cases |
| BTW-08 | `computeValidationResult` returns INFO for submitted period | unit | `npx vitest run src/lib/btw.test.ts` | ❌ — new test cases |
| BTW-08 | `computeValidationResult` returns WARN for totals mismatch | unit | `npx vitest run src/lib/btw.test.ts` | ❌ — new test cases |
| BTW-07 | r5c already displayed in AangifteForm | manual | Visual check only | ✅ confirmed existing |

### Sampling Rate
- **Per task commit:** `npx vitest run src/lib/btw.test.ts`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** All 35+ tests green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `src/lib/btw.ts` — add `computeValidationResult()` and `ValidationCheck`/`ValidationState` types
- [ ] `src/lib/btw.test.ts` — add `describe('getBtwDeadline weekend shift', ...)` block + update existing Q4 2025 test + add `describe('computeValidationResult', ...)` block
- [ ] `src/components/btw/ValidationPanel.tsx` — new file
- [ ] `src/components/btw/ValidationPanel.test.tsx` — optional; logic is covered in `btw.test.ts` (same pattern as KorIndicator.test.tsx which tests `getKorStatus`, not the component)

**Note on Wave 0 test philosophy:** Because `vitest.config.ts` uses `environment: 'node'`, component rendering tests require no new setup. All testable logic lives in pure functions in `btw.ts`. `ValidationPanel.test.tsx` can optionally mirror `KorIndicator.test.tsx` by calling `computeValidationResult` directly — but since `btw.test.ts` already covers this, a separate file is redundant unless the planner wants it for documentation clarity.

---

## Open Questions (RESOLVED)

1. **`info` state color — blue vs gray**
   - RESOLVED: Use `text-blue-600` with ℹ icon for INFO/"Al ingediend" state. Semantically distinct from success (green) and warning (amber). Plan 09-03 implements this.

2. **Should `ValidationPanel.test.tsx` exist as a separate file?**
   - RESOLVED: Yes — create `ValidationPanel.test.tsx` following the `KorIndicator.test.tsx` pattern. It calls `computeValidationResult()` directly (not the component DOM), matching the project convention for discoverability. Plan 09-03 creates this file.

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — pure code/logic changes only. All changes are to TypeScript source files and tests using the already-installed Vitest toolchain.) [VERIFIED: `npx vitest run` confirmed working — 35/35 passing]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `text-blue-600` for INFO state is appropriate | Code Examples / ValidationPanel | Visual mismatch with design language; easy fix at review |
| A2 | Dutch UI labels ("Aangifte compleet", "Geen boekingen gevonden", etc.) are acceptable wording | Architecture Patterns (Pattern 2) | User may prefer different phrasing; no functional impact |
| A3 | `ValidationPanel.test.tsx` should exist as a separate file (mirrors KorIndicator pattern) | Validation Architecture | If planner skips it, coverage is still complete via btw.test.ts |

---

## Sources

### Primary (HIGH confidence)
- `src/lib/btw.ts` — read directly; `getBtwDeadline()` (lines 100–115), `getDaysUntilDeadline()` (lines 119–127), `BtwRubrieken` interface (lines 19–28), `BtwPeriodRow` interface (lines 30–45)
- `src/components/btw/BtwPage.tsx` — read directly; integration point at lines 166–174
- `src/components/btw/KorIndicator.tsx` + `KorIndicator.test.tsx` — read directly; pattern reference
- `src/components/btw/AangifteForm.tsx` — read directly; r5c display at lines 130–143 confirms D-04 met
- `src/components/afstemming/AfstemmingPage.tsx` — read directly; color conventions at line 121
- `vitest.config.ts` — read directly; `environment: 'node'` confirmed
- `node -e` calendar verification — computed actual getDay()/getDate() values for 5 deadline dates

### Secondary (MEDIUM confidence)
- `.planning/phases/09-btw-aangifte-validation/09-CONTEXT.md` — user decisions fully incorporated

---

## Metadata

**Confidence breakdown:**
- Weekend shift logic: HIGH — verified with node -e against JS Date API; exact test cases computed
- ValidationPanel pattern: HIGH — derived directly from KorIndicator.tsx structure in codebase
- Test cases: HIGH — all 5 date cases verified numerically
- Color conventions: HIGH — verified in AfstemmingPage.tsx and BtwPage.tsx
- Label wording: LOW — assumed Dutch text; not derived from any spec

**Research date:** 2026-05-11
**Valid until:** Stable indefinitely (pure algorithmic domain, no external APIs)
