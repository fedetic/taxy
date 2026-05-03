---
phase: 06-import
plan: P1
type: tdd
wave: 1
depends_on:
  - 06-P0
files_modified:
  - src/lib/import.ts
autonomous: true
requirements:
  - IMP-01
  - IMP-02
  - IMP-04

must_haves:
  truths:
    - "parseDutchDate('31-12-2023') returns '2023-12-31'"
    - "mapBtwCode('LAAG_VERK', '2018-12-31') returns 'LAAG_VERK_9' (historical mapping)"
    - "mapBtwCode('HOOG_VERK', '2012-09-30') returns 'HOOG_VERK_21' (historical mapping)"
    - "mapBtwCode with any unrecognized code returns 'GEEN'"
    - "isOpeningBalance correctly identifies Memoriaal + beginsaldo keyword rows"
    - "importTransactions() wraps all inserts in a single BEGIN/COMMIT (no nested transactions)"
    - "All Vitest tests in import.test.ts are GREEN"
    - "npm run build passes with zero TypeScript errors"
  artifacts:
    - path: "src/lib/import.ts"
      provides: "Interfaces + pure functions + importTransactions DB function"
      contains: "EBoekhoudenRow, ImportedEntry, ParseResult, ImportResult, mapBtwCode, parseDutchDate, isOpeningBalance, parseEBoekhoudenCsv, importTransactions"
    - path: "src/lib/import.test.ts"
      provides: "GREEN Vitest tests for all pure functions"
  key_links:
    - from: "src/lib/import.ts"
      to: "src/lib/db.ts"
      via: "getDb() import"
      pattern: "import { getDb } from './db'"
    - from: "src/lib/import.ts"
      to: "papaparse"
      via: "Papa.parse()"
      pattern: "import Papa from 'papaparse'"
    - from: "importTransactions"
      to: "import_batches table"
      via: "INSERT after COMMIT"
      pattern: "INSERT INTO import_batches"
---

<objective>
Implement `src/lib/import.ts` — the complete data layer for the import feature: interfaces, pure parsing/mapping functions (unit-tested), and the `importTransactions()` DB function.

Purpose: This is the core logic layer. All CSV parsing, BTW date-mapping, duplicate detection, and opening balance detection live here as pure functions. The DB commit layer (`importTransactions()`) is the only function requiring the Tauri runtime.

Output: A fully tested `src/lib/import.ts` (17+ exported symbols) with all Vitest stubs from P0 now GREEN.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/phases/06-import/06-RESEARCH.md
@.planning/phases/06-import/06-PATTERNS.md
@.planning/phases/06-import/06-VALIDATION.md
@.planning/phases/06-import/06-P0-SUMMARY.md

<interfaces>
<!-- Contracts that import.ts will depend on — extracted from codebase. -->

From src/lib/db.ts:
```typescript
export function getDb(): Promise<Database>  // Database = @tauri-apps/plugin-sql Database
```

From src/lib/transactions.ts:
```typescript
export interface SplitInput {
  account_id: number;
  amount_cents: number;   // positive = debit, negative = credit (D-15 sign convention)
  memo?: string;
  btw_code?: string | null;
}
// Note: createJournalEntry() CANNOT be called from importTransactions() — SQLite forbids nested BEGIN
```

From src/lib/accounts.ts:
```typescript
export interface Account {
  id: number;
  code: string;
  name: string;
  type: AccountType;
  is_system: number;
  is_active: number;
  btw_code: string | null;
}
export function getActiveAccounts(): Promise<Account[]>
```

From src/lib/fiscalYears.ts:
```typescript
export interface FiscalYear {
  id: number;
  year: number;
  start_date: string;  // ISO-8601
  end_date: string;    // ISO-8601
}
export function getFiscalYears(): Promise<FiscalYear[]>
```

From src/lib/format.ts:
```typescript
export function parseDutchAmountToCents(input: string): number
// Handles Dutch format: "1.234,56" → 123456 (with Decimal.js ROUND_HALF_UP)
```

DB schema facts (VERIFIED from migration 001):
- splits.btw_code CHECK allows only: 'HOOG_VERK_21','LAAG_VERK_9','GEEN_VERK_0','HOOG_INK_21','LAAG_INK_9','GEEN',NULL
- import_batches(id, imported_at, source_file, row_count, transaction_ids TEXT — JSON array)
- Eigen Vermogen = account code '4000' (VERIFIED from migration 003, is_system=1)
</interfaces>
</context>

<feature>
  <name>src/lib/import.ts — full import data layer</name>
  <files>src/lib/import.ts, src/lib/import.test.ts</files>
  <behavior>
    Pure function behaviors (unit-testable, covered by P0 stubs going GREEN):

    parseDutchDate(str):
    - "31-12-2023" → "2023-12-31"
    - "01-01-2019" → "2019-01-01"
    - "not-a-date" → throws Error("Ongeldige datum: ...")
    - parts fewer than 3 → throws

    mapBtwCode(code, date):
    - null → 'GEEN'
    - 'GEEN' → 'GEEN'
    - 'LAAG_VERK' (any date) → 'LAAG_VERK_9'
    - 'LAAG_VERK_9' (any date) → 'LAAG_VERK_9'
    - 'HOOG_VERK' (any date) → 'HOOG_VERK_21'
    - 'HOOG_VERK_21' (any date) → 'HOOG_VERK_21'
    - 'LAAG_INK' (any date) → 'LAAG_INK_9'
    - 'LAAG_INK_9' (any date) → 'LAAG_INK_9'
    - 'HOOG_INK' (any date) → 'HOOG_INK_21'
    - 'HOOG_INK_21' (any date) → 'HOOG_INK_21'
    - 'VERL_VERK' or any unrecognized → 'GEEN'

    isOpeningBalance(row):
    - { Soort: 'Memoriaal', Omschrijving: 'Beginsaldo 2020' } → true
    - { Soort: 'Memoriaal', Omschrijving: 'Opening Balance' } → true
    - { Soort: 'FactuurVerstuurd', Omschrijving: 'Factuur 1' } → false
    - { Soort: 'Memoriaal', Omschrijving: 'Correctie' } → false

    NOTE: If Wave 0 CSV validation revealed different field names (e.g. MutatieSoort instead of Soort),
    update both EBoekhoudenRow interface AND the isOpeningBalance tests/implementation to match.
    Check 06-P0-SUMMARY.md and the updated RESEARCH.md for confirmed column names before implementing.
  </behavior>
  <implementation>
    Build src/lib/import.ts in three sections (pattern: btw.ts three-section structure):

    SECTION 1 — INTERFACES
    Export these types (update field names based on confirmed columns from RESEARCH.md):
    - EBoekhoudenRow — raw papaparse row (field names = real CSV headers confirmed in P0)
    - MutatieSoort — union type of the 7 verified enum values
    - ImportedEntry — mapped journal entry for preview (not yet in DB)
    - ParseResult — { entries, skippedRows, duplicateCount }
    - ImportResult — { imported, skipped }

    SECTION 2 — PURE FUNCTIONS (no DB, no getDb())
    - parseDutchDate(str: string): string
    - mapBtwCode(code: string | null, date: string): string
    - isOpeningBalance(row: EBoekhoudenRow): boolean
    - parseEBoekhoudenCsv(csvText, accountMap, existingKeys, fiscalYears): ParseResult
      Uses Papa.parse(csvText, { header: true, delimiter: ';', skipEmptyLines: true })
      Per-row try/catch: skip unparseable rows (D-04)
      For each row group (same Mutatienummer):
        - parseDutchDate → skip row if parse fails
        - mapBtwCode → apply historical mapping
        - isOpeningBalance → if true, contra-account = account code '4000'
        - isDuplicate check via existingKeys Set (`${dateIso}|${mutatienummer}`)
        - resolve account by code from accountMap; if not found → unresolvedAccountCode = code
        - build SplitInput[] (D-15: debit = positive, credit = negative)
        - find fiscal year by date range; if none found → skip row with reason "Geen boekjaar voor datum"
      Returns ParseResult { entries[], skippedRows[], duplicateCount }

    SECTION 3 — DB FUNCTIONS (require getDb())
    - importTransactions(entries: ImportedEntry[], sourceFile: string): Promise<ImportResult>
      Single outer BEGIN/COMMIT — do NOT call createJournalEntry() (nested transaction forbidden)
      For each entry:
        - Skip if unresolvedAccountCode && !remappedAccountId (count as skipped)
        - Validate Σ splits = 0; throw if not (causes ROLLBACK)
        - Generate sequential reference: MAX(CAST(reference AS INTEGER))+1 per fiscal_year_id
        - INSERT INTO transactions
        - SELECT last_insert_rowid()
        - INSERT INTO splits for each SplitInput
      After loop: INSERT INTO import_batches(source_file, row_count, transaction_ids JSON)
      COMMIT on success, ROLLBACK on any error

    RED → GREEN cycle:
    After writing each pure function, run:
      npx vitest run src/lib/import.test.ts
    All tests must be GREEN before proceeding to DB section.
  </implementation>
</feature>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| CSV text → papaparse | Raw string from user's file system; all field values untrusted |
| ImportedEntry[] → SQLite | Parsed entries flow into parameterized INSERT statements |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-06-P1-01 | Tampering | papaparse row fields → SQL INSERT | mitigate | All CSV values passed as positional parameters ($1, $2...) to db.execute() — zero string interpolation into SQL |
| T-06-P1-02 | Tampering | amount_cents calculation | mitigate | Use parseDutchAmountToCents() from format.ts (Decimal.js ROUND_HALF_UP); never use parseFloat() on Dutch amounts |
| T-06-P1-03 | Tampering | btw_code constraint violation | mitigate | mapBtwCode() returns only values in the allowed CHECK set; unknown codes → 'GEEN'; importTransactions INSERT will throw on invalid value (DB-level enforcement) |
| T-06-P1-04 | Denial of Service | Unbalanced splits (Σ≠0) reaching importTransactions | mitigate | Validate Σ splits = 0 inside importTransactions before INSERT; throw → ROLLBACK entire batch |
| T-06-P1-05 | Repudiation | No audit trail for import | mitigate | INSERT INTO import_batches records source_file + row_count + JSON array of created transaction_ids |
</threat_model>

<verification>
```bash
# All tests GREEN
npx vitest run src/lib/import.test.ts

# TypeScript clean (pure lib — no Tauri runtime needed for type check)
npx tsc --noEmit 2>&1 | grep -E "import\.ts|Error" | head -20

# Full build
npm run build 2>&1 | tail -20
```
</verification>

<success_criteria>
- `npx vitest run src/lib/import.test.ts` → all tests PASS (GREEN)
- `src/lib/import.ts` exports: EBoekhoudenRow, MutatieSoort, ImportedEntry, ParseResult, ImportResult, parseDutchDate, mapBtwCode, isOpeningBalance, parseEBoekhoudenCsv, importTransactions
- mapBtwCode handles all 9 cases: LAAG_VERK, LAAG_VERK_9, HOOG_VERK, HOOG_VERK_21, LAAG_INK, LAAG_INK_9, HOOG_INK, HOOG_INK_21, and fallback → GEEN
- importTransactions uses single BEGIN/COMMIT (no nested transactions), inserts import_batches audit row
- npm run build passes with zero TypeScript errors
</success_criteria>

<output>
After completion, create `.planning/phases/06-import/06-P1-SUMMARY.md`
</output>
