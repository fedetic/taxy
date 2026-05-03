---
phase: 06-import
plan: P0
type: execute
wave: 0
depends_on: []
files_modified:
  - package.json
  - package-lock.json
  - src/lib/import.test.ts
autonomous: false
requirements:
  - IMP-01

must_haves:
  truths:
    - "papaparse and @types/papaparse are in package.json and installed in node_modules"
    - "src/lib/import.test.ts exists with RED stubs for all five pure functions"
    - "Vitest runs import.test.ts without crashing (stubs are syntactically valid)"
    - "A real e-boekhouden CSV export has been inspected and the 8 column assumptions (A1–A8) in RESEARCH.md are confirmed or corrected"
  artifacts:
    - path: "src/lib/import.test.ts"
      provides: "RED Vitest stubs for parseDutchDate, mapBtwCode, isOpeningBalance, detectDuplicate, parseEBoekhoudenCsv"
    - path: "package.json"
      provides: "papaparse runtime dep + @types/papaparse devDep"
  key_links:
    - from: "src/lib/import.test.ts"
      to: "src/lib/import.ts"
      via: "named imports"
      pattern: "from './import'"
---

<objective>
Bootstrap the Wave 0 gate for the import feature: install papaparse, write RED test stubs, and manually validate the assumed e-boekhouden CSV column format against a real export file.

Purpose: Wave 1 cannot begin until (a) the test harness is in place and (b) the CSV column assumptions are confirmed. A parser built on wrong column headers would produce silently corrupt data.

Output: `package.json` with papaparse added, `src/lib/import.test.ts` with failing stubs, RESEARCH.md updated with confirmed column headers.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/phases/06-import/06-RESEARCH.md
@.planning/phases/06-import/06-VALIDATION.md

<interfaces>
<!-- Key types the test stubs will import from src/lib/import.ts (to be created in P1). -->
<!-- Import them with a type-only guard so the test file compiles even before import.ts exists. -->

From src/lib/transactions.ts (needed by import.ts later):
```typescript
export interface SplitInput {
  account_id: number;
  amount_cents: number;   // positive = debit, negative = credit (D-15)
  memo?: string;
  btw_code?: string | null;
}
```

From src/lib/accounts.ts (for accountMap type):
```typescript
export interface Account {
  id: number;
  code: string;
  name: string;
  // ...
}
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Install papaparse and create test stub file</name>
  <files>package.json, package-lock.json, src/lib/import.test.ts</files>
  <action>
Run:
```bash
npm install papaparse
npm install --save-dev @types/papaparse
```

Verify package.json now contains:
- `"papaparse"` under `dependencies`
- `"@types/papaparse"` under `devDependencies`

Then create `src/lib/import.test.ts` with RED stubs for all five pure functions. The import statement must reference `./import` — the module does not exist yet, so wrap in a `vi.mock` or use a conditional import. The simplest approach: write the imports so they resolve at test-run time (Wave 1 will create the file). Use `@ts-expect-error` on the import line so TypeScript doesn't fail the build.

```typescript
// src/lib/import.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
// NOTE: src/lib/import.ts is created in Wave 1. These stubs are RED until then.
import { describe, it, expect } from 'vitest'

// @ts-expect-error — import.ts created in P1
import { parseDutchDate, mapBtwCode, isOpeningBalance } from './import'

// ─── parseDutchDate ───────────────────────────────────────────────────────────
describe('parseDutchDate', () => {
  it('"31-12-2023" → "2023-12-31"', () => {
    expect(parseDutchDate('31-12-2023')).toBe('2023-12-31')
  })
  it('"01-01-2019" → "2019-01-01"', () => {
    expect(parseDutchDate('01-01-2019')).toBe('2019-01-01')
  })
  it('throws on invalid format', () => {
    expect(() => parseDutchDate('not-a-date')).toThrow()
  })
})

// ─── mapBtwCode ───────────────────────────────────────────────────────────────
describe('mapBtwCode', () => {
  it('LAAG_VERK before 2019 → LAAG_VERK_9', () => {
    expect(mapBtwCode('LAAG_VERK', '2018-12-31')).toBe('LAAG_VERK_9')
  })
  it('LAAG_VERK_9 passes through', () => {
    expect(mapBtwCode('LAAG_VERK_9', '2020-01-01')).toBe('LAAG_VERK_9')
  })
  it('HOOG_VERK before 2012-10-01 → HOOG_VERK_21', () => {
    expect(mapBtwCode('HOOG_VERK', '2012-09-30')).toBe('HOOG_VERK_21')
  })
  it('HOOG_VERK_21 passes through', () => {
    expect(mapBtwCode('HOOG_VERK_21', '2023-01-01')).toBe('HOOG_VERK_21')
  })
  it('LAAG_INK before 2019 → LAAG_INK_9', () => {
    expect(mapBtwCode('LAAG_INK', '2018-01-01')).toBe('LAAG_INK_9')
  })
  it('HOOG_INK before 2012 → HOOG_INK_21', () => {
    expect(mapBtwCode('HOOG_INK', '2011-01-01')).toBe('HOOG_INK_21')
  })
  it('GEEN → GEEN', () => {
    expect(mapBtwCode('GEEN', '2023-01-01')).toBe('GEEN')
  })
  it('null → GEEN', () => {
    expect(mapBtwCode(null, '2023-01-01')).toBe('GEEN')
  })
  it('unknown code → GEEN', () => {
    expect(mapBtwCode('VERL_VERK', '2023-01-01')).toBe('GEEN')
  })
})

// ─── isOpeningBalance ─────────────────────────────────────────────────────────
describe('isOpeningBalance', () => {
  it('detects Memoriaal row with "beginsaldo" in omschrijving', () => {
    // NOTE: Soort field name confirmed/updated after Wave 0 CSV validation
    expect(isOpeningBalance({ Soort: 'Memoriaal', Omschrijving: 'Beginsaldo 2020' } as any)).toBe(true)
  })
  it('detects case-insensitive "opening balance"', () => {
    expect(isOpeningBalance({ Soort: 'Memoriaal', Omschrijving: 'Opening Balance' } as any)).toBe(true)
  })
  it('FactuurVerstuurd → false', () => {
    expect(isOpeningBalance({ Soort: 'FactuurVerstuurd', Omschrijving: 'Factuur 1' } as any)).toBe(false)
  })
  it('Memoriaal without beginsaldo keyword → false', () => {
    expect(isOpeningBalance({ Soort: 'Memoriaal', Omschrijving: 'Correctie boeking' } as any)).toBe(false)
  })
})
```

After creating the file, run:
```bash
npx vitest run src/lib/import.test.ts 2>&1 | head -30
```

Expected: tests FAIL with "Cannot find module './import'" — this is the correct RED state. If the error is a parse/syntax error instead, fix the stub file until the only failure is the missing module.
  </action>
  <verify>
    <automated>npx vitest run src/lib/import.test.ts 2>&1 | grep -E "FAIL|Cannot find module|SyntaxError" | head -5</automated>
  </verify>
  <done>package.json has papaparse in dependencies and @types/papaparse in devDependencies. src/lib/import.test.ts exists with ≥ 3 describe blocks. Vitest output shows FAIL due to missing module — NOT due to syntax error.</done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 2: Validate real e-boekhouden CSV export format [MANUAL — gates Wave 1]</name>
  <what-built>
    The RESEARCH.md section "Assumed CSV Column Headers [ASSUMED — must validate in Wave 0]" documents 8 column assumptions (A1–A8) derived from the e-boekhouden SOAP API schema and Dutch community conventions — but these have NOT been validated against a real export file. Every assumption carries an [ASSUMED] tag.

    Wave 1 builds the parser on these assumptions. If the columns are wrong, the parser will silently produce wrong data.
  </what-built>
  <how-to-verify>
    1. Open e-boekhouden.nl → Mutaties → Exporteer mutaties → download a CSV export (any period works; even a small one)
    2. Open the CSV in a text editor (NOT Excel — Excel will hide the raw headers)
    3. Check each assumption against the real file:

    **A1 — Delimiter:** Is it semicolon (`;`) or comma (`,`)?
    **A2 — Date column name:** Is it `Datum`? What is the date format? (`DD-MM-YYYY` assumed)
    **A3 — Amount column(s):** Are there separate `BedragExclBTW`, `BTWBedrag`, `BedragInclBTW` columns? Or a single amount column?
    **A4 — MutatieSoort column name:** Is it `MutatieSoort`? Or `Soort`?
    **A5 — Account code column:** Is it `Rekening`? Or `RekeningCode`?
    **A6 — BTW code column:** Is it `BTWCode`? Or `Btw`?
    **A7 — Reference column:** Is it `Factuurnummer`? Or `Mutatienummer`?
    **A8 — Row structure:** Is it one row per mutation (header row), or one row per split (multiple rows share a Mutatienummer)?
    **A9 — Opening balance:** What is the `MutatieSoort` value for beginsaldo rows? What is in the `Omschrijving` field?
    **A10 — Encoding:** Check if the file has a BOM or Windows-1252 characters (ë, é, ij) — open in hex viewer or check with `file -i export.csv`

    4. Update `.planning/phases/06-import/06-RESEARCH.md`:
       - In the "Assumed CSV Column Headers" section, change each `[ASSUMED]` tag to `[CONFIRMED]` or `[CORRECTED: actual_value]`
       - Update the `EBoekhoudenRow` interface in the Patterns section to use the real column names
       - Update `isOpeningBalance()` heuristic if the real MutatieSoort / Omschrijving values differ

    5. Update `src/lib/import.test.ts`:
       - If `Soort` field is actually `MutatieSoort`, update the `isOpeningBalance` test stubs accordingly
       - Any other test data that uses assumed column names — fix them now

    6. Type "approved" below once RESEARCH.md is updated with confirmed/corrected column names.
  </how-to-verify>
  <resume-signal>Type "approved" once RESEARCH.md is updated with confirmed column headers and import.test.ts stubs use real field names. If you cannot access a real export file, type "skip-csv-validation" and Wave 1 will proceed with [ASSUMED] values (risk: parser may need correction after first real import).</resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user→file system | User selects a CSV file via OS dialog; file content is untrusted |
| CSV content→parser | Raw CSV text treated as structured data; may contain malformed rows |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-06-P0-01 | Tampering | papaparse output rows | mitigate | All CSV field values passed to parameterized SQL queries in P1 — no string interpolation into SQL ever |
| T-06-P0-02 | Denial of Service | Very large CSV (100k+ rows) | accept | Desktop app; user imports their own data; memory pressure is user's problem |
| T-06-P0-03 | Information Disclosure | dialog.open() path leak | accept | Path only used in readTextFile() and stored in import_batches.source_file (local DB only); no network exposure |
</threat_model>

<verification>
```bash
# papaparse installed
node -e "require('papaparse'); console.log('OK')"

# test stub file exists and has expected describe blocks
grep -c "describe(" src/lib/import.test.ts

# vitest RED state (fails on missing module, not syntax error)
npx vitest run src/lib/import.test.ts 2>&1 | grep -v "^$" | head -20
```
</verification>

<success_criteria>
- `npm install papaparse @types/papaparse` succeeded; both appear in package.json
- `src/lib/import.test.ts` exists with ≥ 3 describe blocks covering parseDutchDate, mapBtwCode, isOpeningBalance
- `npx vitest run src/lib/import.test.ts` fails with "Cannot find module './import'" — NOT a syntax error
- RESEARCH.md column assumptions (A1–A8) replaced with [CONFIRMED] or [CORRECTED] tags from a real export file
- `src/lib/import.test.ts` stubs use confirmed field names (e.g. real MutatieSoort value for beginsaldo)
</success_criteria>

<output>
After completion, create `.planning/phases/06-import/06-P0-SUMMARY.md`
</output>
