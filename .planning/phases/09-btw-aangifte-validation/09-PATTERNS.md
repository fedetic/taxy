# Phase 9: BTW Aangifte Validation — Pattern Map

**Mapped:** 2026-05-11
**Files analyzed:** 4 (2 create, 2 modify) + 1 test file modify
**Analogs found:** 5 / 5

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/btw.ts` | utility / pure-function library | transform | `src/lib/btw.ts` `getKorStatus()` (lines 134–144) | exact — same file, same pattern |
| `src/lib/btw.test.ts` | test | transform | `src/lib/btw.test.ts` `getKorStatus` describe block (lines 105–121) | exact — same file, same pattern |
| `src/components/btw/ValidationPanel.tsx` | component (indicator) | request-response (props in → JSX out) | `src/components/btw/KorIndicator.tsx` | exact — same role, same directory, same data flow |
| `src/components/btw/ValidationPanel.test.tsx` | test | transform | `src/components/btw/KorIndicator.test.tsx` | exact — tests pure lib function, no DOM |
| `src/components/btw/BtwPage.tsx` | component (orchestrator) | request-response | `src/components/btw/BtwPage.tsx` (existing `<KorIndicator>` integration, line 160) | exact — same file, same integration pattern |

---

## Pattern Assignments

### `src/lib/btw.ts` — MODIFY (pure function extension)

**Changes:** (1) Add weekend shift to `getBtwDeadline()`. (2) Add `ValidationState`, `ValidationCheck` types and `computeValidationResult()` function.

---

#### Change 1 — Weekend shift in `getBtwDeadline()`

**Analog:** `src/lib/btw.ts` `getBtwDeadline()` (lines 107–116) — extend the existing function body.

**Current implementation** (lines 107–116):
```typescript
export function getBtwDeadline(year: number, quarter: 1 | 2 | 3 | 4): Date {
  const nextMonths = [4, 7, 10, 1]
  const nextMonth = nextMonths[quarter - 1]
  const deadlineYear = quarter === 4 ? year + 1 : year
  // new Date(year, nextMonth, 0) = laatste dag van (nextMonth - 1) in 0-index = deadlinemaand
  return new Date(deadlineYear, nextMonth, 0)
}
```

**Pattern to apply — replace `return` with `const d` + while loop + return `d`:**
```typescript
export function getBtwDeadline(year: number, quarter: 1 | 2 | 3 | 4): Date {
  const nextMonths = [4, 7, 10, 1]
  const nextMonth = nextMonths[quarter - 1]
  const deadlineYear = quarter === 4 ? year + 1 : year
  const d = new Date(deadlineYear, nextMonth, 0)
  // D-01: weekend shift — Saturday (6) or Sunday (0) → shift to Monday
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
  return d
}
```

**Key detail:** `getDay()` returns 0=Sunday, 6=Saturday. The `while` loop (not `if/else`) handles both cases cleanly and is future-proof. One iteration is always sufficient for weekend-only rules.

---

#### Change 2 — New types and `computeValidationResult()` pure function

**Analog:** `src/lib/btw.ts` `getKorStatus()` (lines 134–144) — same pure-function-in-same-file pattern, same export style.

**`getKorStatus` pattern to copy** (lines 134–144):
```typescript
export function getKorStatus(annualOmzetCents: number): 'warning' | 'exceeded' | null {
  if (annualOmzetCents <= 1_800_000) return null
  if (annualOmzetCents <= 2_000_000) return 'warning'
  return 'exceeded'
}
```

**`mapRowsToRubrieken` section header pattern** (lines 146–148) — replicate for the new validation section:
```typescript
// ─────────────────────────────────────────────────────────────────────────────
// Validation helpers — pure functies, geen DB
// ─────────────────────────────────────────────────────────────────────────────
```

**Interfaces pattern** (lines 19–45) — add new types in the Interfaces block, following the same `export interface` / `export type` style:
```typescript
export type ValidationState = 'pass' | 'warn' | 'info'

export interface ValidationCheck {
  state: ValidationState
  label: string
  detail?: string
}
```

**Full `computeValidationResult()` function to add** (insert after `getKorStatus` section, before the `mapRowsToRubrieken` section):
```typescript
/**
 * Evalueert de BTW-aangifte-validatieregels (D-03, Phase 9).
 * Pure functie — testbaar zonder DOM.
 */
export function computeValidationResult(
  rubrieken: BtwRubrieken | null,
  status: BtwPeriodRow['status'],
): ValidationCheck[] {
  const checks: ValidationCheck[] = []

  // INFO: periode al ingediend — geen fouten mogelijk
  if (status === 'submitted') {
    checks.push({ state: 'info', label: 'Al ingediend' })
    return checks
  }

  if (rubrieken === null) {
    checks.push({ state: 'warn', label: 'Geen gegevens beschikbaar' })
    return checks
  }

  // Compleetheidscheck: minstens één BTW-boeking aanwezig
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

  // Totaalcheck: r5a − r5b === r5c (max ±1 cent afrondingstolerantie)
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

---

### `src/lib/btw.test.ts` — MODIFY (fix + extend)

**Analog:** `src/lib/btw.test.ts` `getBtwDeadline` describe block (lines 89–103) and `getKorStatus` describe block (lines 105–121) — copy the `describe/it/expect` structure exactly.

**Existing `getBtwDeadline` describe to modify** (lines 89–103):
```typescript
describe('getBtwDeadline', () => {
  it('Q1 deadline = 30 april', () => {
    const d = getBtwDeadline(2025, 1)
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(3) // 0-gebaseerd: april = 3
    expect(d.getDate()).toBe(30)
  })

  it('Q4 deadline = 31 januari volgend jaar', () => {
    const d = getBtwDeadline(2025, 4)         // ← FAILS after weekend shift (2026-01-31 = Saturday)
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(0)               // ← will return month=1 (February)
    expect(d.getDate()).toBe(31)               // ← will return date=2
  })
})
```

**CRITICAL FIX — change `2025` to `2024` in the Q4 test** (2025-01-31 = Friday, no shift):
```typescript
  it('Q4 deadline = 31 januari volgend jaar (weekdag)', () => {
    const d = getBtwDeadline(2024, 4)         // Jan 31, 2025 = Friday → no shift
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(0)
    expect(d.getDate()).toBe(31)
  })
```

**New weekend-shift tests to add inside the `getBtwDeadline` describe** — copy `it()` structure from lines 90–102:
```typescript
  // Weekend shift tests (D-01)
  it('Q4 2025: jan 31 2026 = zaterdag → verschuift naar maandag 2 feb 2026', () => {
    const d = getBtwDeadline(2025, 4)
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(1)   // februari
    expect(d.getDate()).toBe(2)
  })

  it('Q1 2023: apr 30 2023 = zondag → verschuift naar maandag 1 mei 2023', () => {
    const d = getBtwDeadline(2023, 1)
    expect(d.getFullYear()).toBe(2023)
    expect(d.getMonth()).toBe(4)   // mei
    expect(d.getDate()).toBe(1)
  })

  it('Q2 2022: jul 31 2022 = zondag → verschuift naar maandag 1 aug 2022', () => {
    const d = getBtwDeadline(2022, 2)
    expect(d.getFullYear()).toBe(2022)
    expect(d.getMonth()).toBe(7)   // augustus
    expect(d.getDate()).toBe(1)
  })

  it('Q3 2021: okt 31 2021 = zondag → verschuift naar maandag 1 nov 2021', () => {
    const d = getBtwDeadline(2021, 3)
    expect(d.getFullYear()).toBe(2021)
    expect(d.getMonth()).toBe(10)  // november
    expect(d.getDate()).toBe(1)
  })

  it('weekdag deadline: geen verschuiving (Q2 2025 = jul 31 = donderdag)', () => {
    const d = getBtwDeadline(2025, 2)
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(6)   // juli
    expect(d.getDate()).toBe(31)
  })
```

**`getKorStatus` describe — exact test structure to replicate for `computeValidationResult`** (lines 105–121):
```typescript
describe('getKorStatus', () => {
  it('geeft null bij omzet <= 1_800_000 eurocenten (€18.000)', () => {
    expect(getKorStatus(1_800_000)).toBeNull()
    expect(getKorStatus(0)).toBeNull()
  })

  it('geeft "warning" bij omzet tussen 1_800_001 en 2_000_000 eurocenten', () => {
    expect(getKorStatus(1_800_001)).toBe('warning')
    expect(getKorStatus(1_900_000)).toBe('warning')
    expect(getKorStatus(2_000_000)).toBe('warning')
  })
  // ...
})
```

**Import line to update** (line 6–11) — add `computeValidationResult` to the import list:
```typescript
import {
  mapRowsToRubrieken,
  getQuarterDateRange,
  getBtwDeadline,
  getKorStatus,
  getCurrentQuarter,
  computeValidationResult,   // ← add
} from './btw'
```

---

### `src/components/btw/ValidationPanel.tsx` — CREATE

**Analog:** `src/components/btw/KorIndicator.tsx` (full file, 41 lines) — exact same structure.

**Imports pattern** (KorIndicator.tsx lines 1–4):
```typescript
// src/components/btw/ValidationPanel.tsx
import { computeValidationResult } from '../../lib/btw'
import type { BtwRubrieken, BtwPeriodRow } from '../../lib/btw'
```

**Props interface pattern** (KorIndicator.tsx lines 6–8):
```typescript
interface ValidationPanelProps {
  rubrieken: BtwRubrieken | null
  status: BtwPeriodRow['status']
}
```

**Named export pattern** (KorIndicator.tsx line 10):
```typescript
export function ValidationPanel({ rubrieken, status }: ValidationPanelProps) {
```

**Core render pattern** — KorIndicator's `if (status === null) return null` / `if (status === 'warning') return (...)` pattern adapted to map an array of checks:
```typescript
// KorIndicator pattern for reference (lines 10–41):
export function KorIndicator({ annualOmzet }: KorIndicatorProps) {
  const status = getKorStatus(annualOmzet)
  if (status === null) return null
  if (status === 'warning') {
    return (
      <div className="mb-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 flex items-start gap-3">
        <span className="text-orange-500 text-base mt-0.5">⚠</span>
        <div>
          <p className="text-sm font-medium text-orange-800">...</p>
          <p className="text-sm text-orange-700">...</p>
        </div>
      </div>
    )
  }
  // status === 'exceeded'
  return (
    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3">
      ...
    </div>
  )
}
```

**Color conventions for ValidationPanel** — from KorIndicator + AfstemmingPage pattern:

| State | Icon | Text class | Background/border |
|-------|------|------------|-------------------|
| `pass` | `✅` | `text-green-600` | `border-green-200 bg-green-50` |
| `warn` | `⚠` | `text-amber-600` | `border-amber-200 bg-amber-50` |
| `info` | `ℹ` | `text-blue-600` | `border-blue-200 bg-blue-50` |

**Full component implementation** (pure render layer — no logic, no state):
```tsx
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

---

### `src/components/btw/ValidationPanel.test.tsx` — CREATE

**Analog:** `src/components/btw/KorIndicator.test.tsx` (full file, 20 lines) — exact same pattern: import pure lib function only, no component rendering, no jsdom.

**File header comment pattern** (KorIndicator.test.tsx lines 1–4):
```typescript
// src/components/btw/ValidationPanel.test.tsx
// Tests verifiëren computeValidationResult logica (D-03).
// React component rendering wordt handmatig geverifieerd.
import { describe, it, expect } from 'vitest'
import { computeValidationResult } from '../../lib/btw'
```

**Note:** The existing `vitest.config.ts` uses `environment: 'node'` — NO jsdom. Test the pure function `computeValidationResult()` from `btw.ts`, not the React component. This matches KorIndicator's approach of testing `getKorStatus()` rather than `<KorIndicator>`.

**Test describe structure to copy** (KorIndicator.test.tsx lines 8–20):
```typescript
describe('computeValidationResult (D-03)', () => {
  it('status "submitted" → INFO "Al ingediend", geen andere checks', () => {
    const result = computeValidationResult(null, 'submitted')
    expect(result).toHaveLength(1)
    expect(result[0].state).toBe('info')
    expect(result[0].label).toBe('Al ingediend')
  })

  it('rubrieken null (niet submitted) → WARN "Geen gegevens beschikbaar"', () => {
    const result = computeValidationResult(null, 'draft')
    expect(result[0].state).toBe('warn')
  })

  it('rubrieken met boekingen + kloppende totalen → 2× pass', () => {
    const r = { r1a_omzet: 0, r1a_btw: 0, r1b_omzet: 0, r1b_btw: 0, r1e_omzet: 0,
                r5a_subtotaal: 10000, r5b_voorbelasting: 3000, r5c_subtotaal: 7000 }
    const result = computeValidationResult(r, 'draft')
    expect(result.every(c => c.state === 'pass')).toBe(true)
  })

  it('alle nullen → WARN "Geen boekingen gevonden"', () => {
    const r = { r1a_omzet: 0, r1a_btw: 0, r1b_omzet: 0, r1b_btw: 0, r1e_omzet: 0,
                r5a_subtotaal: 0, r5b_voorbelasting: 0, r5c_subtotaal: 0 }
    const result = computeValidationResult(r, 'final')
    expect(result[0].state).toBe('warn')
    expect(result[0].label).toBe('Geen boekingen gevonden')
  })

  it('totalen kloppen niet (diff > 1 cent) → WARN "Totalen kloppen niet"', () => {
    const r = { r1a_omzet: 0, r1a_btw: 0, r1b_omzet: 0, r1b_btw: 0, r1e_omzet: 0,
                r5a_subtotaal: 10000, r5b_voorbelasting: 3000, r5c_subtotaal: 6998 } // diff=2
    const result = computeValidationResult(r, 'draft')
    const totaalCheck = result.find(c => c.label.includes('Totalen'))
    expect(totaalCheck?.state).toBe('warn')
  })
})
```

---

### `src/components/btw/BtwPage.tsx` — MODIFY (integration)

**Analog:** `src/components/btw/BtwPage.tsx` — `<KorIndicator>` integration (lines 23–24 import, line 160 usage) as the exact pattern for adding a sibling component.

**Import pattern to replicate** (lines 23–25):
```typescript
import { PeriodSelector } from './PeriodSelector'
import { KorIndicator } from './KorIndicator'   // ← pattern: named import from same dir
import { AangifteForm } from './AangifteForm'
```

**Add import** (after `KorIndicator` import):
```typescript
import { ValidationPanel } from './ValidationPanel'
```

**Integration site — existing AangifteForm block** (lines 167–174):
```tsx
{/* 5. AangifteForm */}
{rubrieken && period && !loading && (
  <AangifteForm
    rubrieken={rubrieken}
    status={period.status}
    onLock={handleLock}
    onSubmit={handleSubmit}
  />
)}
```

**Replace with Fragment-wrapped siblings** (CRITICAL: JSX single-root rule — `&&` expressions need `<>...</>` for siblings):
```tsx
{/* 5. AangifteForm + ValidationPanel */}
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

---

## Shared Patterns

### Pure function → component split (the KorIndicator model)

**Source:** `src/lib/btw.ts` lines 134–144 (`getKorStatus`) + `src/components/btw/KorIndicator.tsx`

**Apply to:** `computeValidationResult()` in `btw.ts` + `ValidationPanel.tsx`

The project's established pattern is: **logic lives in `src/lib/btw.ts` as a pure function, tested in `btw.test.ts`; the component is a pure render layer with no business logic.**

```typescript
// btw.ts: pure function (testable in node env, no DOM)
export function getKorStatus(annualOmzetCents: number): 'warning' | 'exceeded' | null { ... }

// KorIndicator.tsx: render layer only — calls the function, returns JSX
export function KorIndicator({ annualOmzet }: KorIndicatorProps) {
  const status = getKorStatus(annualOmzet)  // ← only line of "logic"
  ...
}
```

### Named export pattern (no default exports)

**Source:** All `src/components/btw/*.tsx` files — `KorIndicator.tsx` line 10, `BtwPage.tsx` line 27, `AangifteForm.tsx`

**Apply to:** `ValidationPanel.tsx`

```typescript
export function ValidationPanel(...) { ... }  // ✅ named export
// NOT: export default function ValidationPanel  // ✗ not used in this project
```

### Import path convention (relative with `../../lib/`)

**Source:** `src/components/btw/KorIndicator.tsx` lines 3–4

```typescript
import { formatCents } from '../../lib/format'
import { getKorStatus } from '../../lib/btw'
```

**Apply to:** `ValidationPanel.tsx` — same `../../lib/btw` path for `computeValidationResult` and type imports.

### Type import separation

**Source:** `src/components/btw/KorIndicator.tsx` — no separate `type` imports needed because the function return type is inline.

**For ValidationPanel** — use `import type` for interface-only imports (project convention observed in BtwPage.tsx line 21):
```typescript
import { computeValidationResult } from '../../lib/btw'
import type { BtwRubrieken, BtwPeriodRow } from '../../lib/btw'
```

### Tailwind color palette for states

**Source:** `src/components/btw/KorIndicator.tsx` (orange/red), `src/components/btw/BtwPage.tsx` lines 139–156 (red), `src/components/afstemming/AfstemmingPage.tsx` (green-600/amber-600/red-600)

**Canonical mapping for validation states:**
```
pass  → text-green-600,  border-green-200,  bg-green-50
warn  → text-amber-600,  border-amber-200,  bg-amber-50
info  → text-blue-600,   border-blue-200,   bg-blue-50
```

### Vitest test file structure (node env, no jsdom)

**Source:** `src/lib/btw.test.ts` lines 1–11 and `src/components/btw/KorIndicator.test.tsx` lines 1–6

```typescript
import { describe, it, expect } from 'vitest'
// NO: import { render } from '@testing-library/react'  — not needed/supported in node env
```

---

## No Analog Found

All files have close analogs. No entries in this section.

---

## Critical Gotchas (from RESEARCH.md)

| Gotcha | Detail |
|--------|--------|
| **Existing Q4-2025 test breaks** | `getBtwDeadline(2025, 4)` → Jan 31 2026 = Saturday → shifts to Feb 2. Change test to use year `2024` (Jan 31 2025 = Friday). This is the only breaking change. |
| **Fragment required** | `{rubrieken && period && !loading && <AangifteForm/>}` is a single-element expression. Adding `<ValidationPanel>` as sibling requires wrapping both in `<>...</>`. |
| **getDay() values** | `0 = Sunday`, `6 = Saturday`. While loop condition: `d.getDay() === 0 \|\| d.getDay() === 6`. NOT `=== 7` for Sunday. |
| **Type safety** | `ValidationPanel` `status` prop: use `BtwPeriodRow['status']` not `string`. |
| **No logic in ValidationPanel** | Keep `ValidationPanel.tsx` as pure render layer. All logic stays in `computeValidationResult()` in `btw.ts`. |

---

## Metadata

**Analog search scope:** `src/lib/`, `src/components/btw/`, `src/components/afstemming/`
**Files scanned:** 7 source files (btw.ts, btw.test.ts, KorIndicator.tsx, KorIndicator.test.tsx, BtwPage.tsx, AangifteForm.tsx lines 125–145, RESEARCH.md patterns 1–4)
**Pattern extraction date:** 2026-05-11
