# Phase 6: Import — Research

**Researched:** 2025-06-21
**Domain:** e-boekhouden CSV parsing, Tauri file I/O, bulk DB insert, BTW code date-mapping
**Confidence:** HIGH — codebase fully verified; CSV column format confirmed against real export in Wave 0 (2025-06-20)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** CSV only — no Excel (.xlsx) support. Use `<input type="file" accept=".csv">` or `dialog.open()`. Parse with built-in or papaparse.
- **D-02:** Auto-map by account code; flag unresolvable codes in preview for manual remapping; still-unresolved rows excluded from import.
- **D-03:** Skip duplicates by date + reference + amount. Show skipped count in preview summary.
- **D-04:** Skip unparseable/unbalanced rows; show "Overgeslagen rijen" list (row number + reason) in preview.
- **D-05:** Use mutation date to determine fiscal year — no special fiscal-year selection step.
- **D-06:** Historical BTW code mapping table (date-based) — see table in this section below.
- **D-07:** Opening balance rows (beginsaldo/Memoriaal) → contra-account Eigen Vermogen.
- **D-08:** Full-page preview: summary bar + table + inline account remapping + Importeer / Annuleren.
- **D-09:** Route `/import`, nav item "Importeer" in AppShell between Instellingen and bottom.

### the agent's Discretion

- CSV parsing library: built-in if format is simple, papaparse if field escaping is needed — researcher to confirm.

### Deferred Ideas (OUT OF SCOPE)

- Excel (.xlsx) import — defer to v2.
- Automatic Eigen Vermogen account creation if not found in seed.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| IMP-01 | User can import an e-boekhouden CSV mutation export; app parses it and maps each MutatieSoort to correct double-entry template | MutatieSoort enum verified; CSV parsing via papaparse recommended; two-step file ingestion (dialog → FS) documented |
| IMP-02 | Import correctly maps historical BTW codes: LAAG_VERK → 6% pre-2019, LAAG_VERK_9 → 9%, HOOG_VERK → 19% pre-2012, HOOG_VERK_21 → 21% | `mapBtwCode(code, date)` pure function fully specifiable; no external lib needed |
| IMP-03 | Import shows a preview of mapped journal entries before committing; cancelling writes nothing | DB atomicity achieved via single BEGIN/COMMIT in new `importTransactions()`; all writes deferred until user confirms |
| IMP-04 | Import detects and correctly handles beginsaldo opening balance entries (contra: Eigen Vermogen) | Eigen Vermogen = account code `4000` (VERIFIED); detection heuristic documented |
</phase_requirements>

---

## Summary

Phase 6 adds a CSV import pipeline for e-boekhouden mutation history. The feature has two halves: a **parsing/mapping layer** (pure TypeScript, fully unit-testable) and a **commit layer** (DB writes, requires a new `importTransactions()` function because the existing `createJournalEntry()` cannot be composed inside an outer transaction).

**Wave 0 CSV validation complete (2025-06-20).** A real e-boekhouden export was inspected. All column assumptions below are now CONFIRMED or CORRECTED. Key findings that change the implementation plan:

1. **Delimiter is TAB, not semicolon** — papaparse must use `delimiter: '\t'`
2. **Columns are fewer than assumed**: only `Nr`, `Datum`, `Soort`, `Bedrag`, `Rekening`, `Tegenrekening`, `Factuur`, `Boekstuk` — no BTW column, no Omschrijving
3. **`Soort` column uses abbreviated Dutch labels** (not full enum strings like `FactuurVerstuurd`)
4. **Row structure: one row per transaction** (Rekening + Tegenrekening in same row) — no grouping needed
5. **BTW code absent from export** — btw_code inferred from Taxy account.btw_code at import time (safe: Phase 5 already uses `COALESCE(s.btw_code, a.btw_code)`)
6. **Bedrag usually positive**; sign determined by MutatieSoort + account type; Memoriaal and rare corrections may carry negative Bedrag

Eigen Vermogen is account `4000` (VERIFIED from migration 003). Tauri dialog + FS plugin already installed.

**Primary recommendation:** Build the CSV parser, BTW mapper, and MutatieSoort mapper as pure functions in `src/lib/import.ts` first (with Vitest unit tests), then wire up the UI and the DB commit layer.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| File selection (dialog) | Browser/Tauri IPC | — | `@tauri-apps/plugin-dialog` bridges webview → native OS picker |
| CSV file reading | Browser/Tauri IPC | — | `@tauri-apps/plugin-fs readTextFile()` reads the path returned by dialog |
| CSV parsing | Browser (pure TS) | — | String → object array; no DB, no Tauri runtime |
| BTW code mapping | Browser (pure TS) | — | Date + code → Taxy btw_code; pure function, fully unit-testable |
| MutatieSoort mapping | Browser (pure TS) | — | Soort + account lookup → SplitInput[]; pure function |
| Account resolution | Browser (pure TS) + DB | — | One `getAccounts()` DB call at import start; lookup is in-memory after |
| Fiscal year resolution | Browser (pure TS) + DB | — | One `getFiscalYears()` DB call at import start; lookup is in-memory after |
| Duplicate detection | Browser (pure TS) + DB | — | Pre-build a Set of existing `date|ref` keys from DB |
| Preview rendering | Browser (React component) | — | Read-only table, no DB writes until user confirms |
| Bulk DB commit | DB (SQLite) | — | New `importTransactions()` wraps all inserts in single BEGIN/COMMIT |
| Import audit log | DB (SQLite) | — | `import_batches` table already exists (migration 001) |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| papaparse | 5.5.3 | CSV parsing | RFC 4180 compliant; handles semicolons, quoted fields, embedded newlines; auto-detects delimiter; works on raw string (no File object required after readTextFile) |
| @types/papaparse | 5.5.2 | TypeScript types | Companion type package |
| @tauri-apps/plugin-dialog | 2.7.1 ✓ already installed | Native OS file picker | Already in package.json; `open()` adds selected path to FS scope automatically |
| @tauri-apps/plugin-fs | 2.5.1 ✓ already installed | Read file from disk | `readTextFile(path)` reads the path from dialog; no additional scope config needed |

### Supporting (already installed — no new installs except papaparse)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| decimal.js | 10.x | Parse Dutch amount strings to cents | Reuse `parseDutchAmountToCents()` from `src/lib/format.ts` for all amount fields |
| react-hook-form | 7.x | Account remapping form in preview | Reuse existing pattern from JournalEntryForm for inline account pickers |

**Version verification:**
```bash
npm view papaparse version          # → 5.5.3 [VERIFIED: npm registry]
npm view @types/papaparse version   # → 5.5.2 [VERIFIED: npm registry]
```

**Installation (only new packages):**
```bash
npm install papaparse @types/papaparse
```

---

## e-boekhouden CSV Format

> ⚠️ **Critical Gap:** Column names below are ASSUMED from the e-boekhouden SOAP API schema (verified via `dennisbakhuis/eboekhouden-python` Python client) and Dutch bookkeeping community conventions. They have NOT been validated against a real CSV export. Wave 0 must confirm these before the parser is built.

### MutatieSoort Values [VERIFIED: github.com/dennisbakhuis/eboekhouden-python/blob/main/eboekhouden_python/constants/mutatie_soort.py]

| MutatieSoort string | Meaning | Double-entry template |
|---------------------|---------|----------------------|
| `FactuurOntvangen` | Received invoice (supplier → you) | DR: expense/cost accounts + BTW vordering · CR: Crediteuren (3000) |
| `FactuurVerstuurd` | Sent invoice (you → customer) | DR: Debiteuren (1100) · CR: omzet accounts + BTW schuld |
| `FactuurbetalingOntvangen` | Payment received from customer | DR: Bank (1010) · CR: Debiteuren (1100) |
| `FactuurbetalingVerstuurd` | Payment sent to supplier | DR: Crediteuren (3000) · CR: Bank (1010) |
| `GeldOntvangen` | Money received (no invoice) | DR: Bank/Kas (1010/1000) · CR: income account |
| `GeldUitgegeven` | Money spent (no invoice) | DR: expense account · CR: Bank/Kas |
| `Memoriaal` | Journal/memorial entry (generic) | DR/CR derived from split lines; use for opening balances |

**CONFIRMED from real export:** The CSV has `Rekening` (primary account) and `Tegenrekening` (contra account) as separate columns in the same row — one row per transaction. No grouping by Mutatienummer is needed.

**CORRECTED: Soort column uses abbreviated Dutch labels (not full enum strings):**

| CSV `Soort` value | Full MutatieSoort | Double-entry template |
|-------------------|-------------------|-----------------------|
| `Fact verst` | FactuurVerstuurd | DR: Debiteuren (AR) · CR: Omzet + BTW schuld |
| `Fact ontv` | FactuurOntvangen | DR: Kosten · CR: Crediteuren (AP) |
| `Factbet ontv` | FactuurbetalingOntvangen | DR: Bank · CR: Debiteuren (AR) |
| `Factbet verst` | FactuurbetalingVerstuurd | DR: Crediteuren (AP) · CR: Bank |
| `Geld ontv` | GeldOntvangen | DR: Bank · CR: income/AR account |
| `Geld uitg` | GeldUitgegeven | DR: expense account · CR: Bank |
| `Memoriaal` | Memoriaal | DR/CR from account types + Bedrag sign |

**Sign convention:** For most MutatieSoort values, Bedrag is positive and the split sign is determined by account type (asset debit = positive, liability credit = negative). For Memoriaal, Bedrag may be negative — use the sign directly.

### BTW Code Values [VERIFIED: github.com/dennisbakhuis/eboekhouden-python/blob/main/eboekhouden_python/constants/btw_code.py]

The following codes appear in e-boekhouden. Only those relevant to D-06 (HOOG_VERK, HOOG_VERK_21, LAAG_VERK, LAAG_VERK_9) need date-based remapping in import. Others map to `GEEN` or the Taxy equivalent.

| e-boekhouden BTW code | Taxy btw_code (DB) | Condition |
|-----------------------|--------------------|-----------|
| `LAAG_VERK` | `LAAG_VERK_9` | Date < 2019-01-01 (rate was 6%; display only) |
| `LAAG_VERK_9` | `LAAG_VERK_9` | Date ≥ 2019-01-01 (rate is 9%) |
| `HOOG_VERK` | `HOOG_VERK_21` | Date < 2012-10-01 (rate was 19%; display only) |
| `HOOG_VERK_21` | `HOOG_VERK_21` | Date ≥ 2012-10-01 (rate is 21%) |
| `LAAG_INK` | `LAAG_INK_9` | Date < 2019-01-01 |
| `LAAG_INK_9` | `LAAG_INK_9` | Date ≥ 2019-01-01 |
| `HOOG_INK` | `HOOG_INK_21` | Date < 2012-10-01 |
| `HOOG_INK_21` | `HOOG_INK_21` | Always |
| `GEEN` / null / any unrecognized | `GEEN` | Always |

**Taxy DB constraint** — `splits.btw_code` CHECK allows only: `HOOG_VERK_21`, `LAAG_VERK_9`, `GEEN_VERK_0`, `HOOG_INK_21`, `LAAG_INK_9`, `GEEN`, `NULL`. [VERIFIED: migration 001]

Any e-boekhouden BTW codes not listed above (e.g. `VERL_VERK`, `AFW`, `BU_EU_VERK`) → map to `GEEN` (no Taxy equivalent in v1 scope).

### Confirmed CSV Column Headers [CONFIRMED from real export — 2025-06-20]

```
Nr  Datum  Soort  Bedrag  Rekening  Tegenrekening  Factuur  Boekstuk
```

- **Delimiter:** TAB (`\t`) [CORRECTED from semicolon assumption]
- **Date format:** `DD-MM-YYYY` [CONFIRMED]
- **Amount format:** Dutch comma decimal notation e.g. `21,78` — use `parseDutchAmountToCents()` [CONFIRMED]
- **Row structure:** One row per transaction (Rekening + Tegenrekening in same row) [CORRECTED from split-per-row assumption]
- **No BTW code column** [CORRECTED — btw_code inferred from account.btw_code at import time]
- **No Omschrijving column** [CORRECTED — description built from Soort + Factuur/Boekstuk]
- **Header rows:** File has ~3 non-data header lines before column headers (company name, blank, "Mutaties (N)")
- **Encoding:** assumed UTF-8 (TAB-separated files from web apps typically UTF-8)
- **Nr:** mutation sequence number (use as reference/deduplication key)
- **Factuur:** invoice number (can be empty)
- **Boekstuk:** document reference (can be empty)

### Opening Balance Row Detection [UPDATED]

```typescript
// No Omschrijving column available — detect by Soort value only.
// Memoriaal rows with empty Factuur and Boekstuk containing "beginsaldo" are opening balances.
// In practice: look for Soort === 'Memoriaal' — user will need to verify Boekstuk/Factuur content.
export function isOpeningBalance(row: EbRow): boolean {
  return (
    row.Soort === 'Memoriaal' &&
    /beginsaldo|openingsbalans/i.test((row.Boekstuk ?? '') + (row.Factuur ?? ''))
  );
}
```

For opening balance rows, contra-account is Eigen Vermogen (account code `4000` VERIFIED).

---

## Architecture Patterns

### System Architecture Diagram

```
User clicks "Importeer" nav item
        │
        ▼
  ImportPage.tsx  ──── file picker ────►  dialog.open() [plugin-dialog]
        │                                       │
        │                               path: string
        │                                       │
        ▼                                       ▼
  readTextFile(path) [plugin-fs]         raw CSV text
        │
        ▼
  parseEbCsv(text)  ──────────────────►  RawRow[]          ← pure, testable
        │
        ▼
  groupByMutatienummer(rows)  ─────────►  RawMutatie[]     ← pure, testable
        │
        ▼
  mapToJournalEntries(mutaties, accountMap, fiscalYearMap)
        │
        ├──►  PreviewEntry[]    (valid → ready to import)
        ├──►  FlaggedEntry[]    (unknown account → user remaps)
        └──►  SkippedRow[]      (parse error / duplicate → show in list)
                │
                ▼
        ImportPreview.tsx  (full-page preview)
                │
        ┌───────┴────────┐
        │                │
   "Importeer"      "Annuleren"
        │                │
        ▼                ▼
importTransactions()   (no writes)
  BEGIN                  │
  INSERT transactions     │
  INSERT splits          │
  INSERT import_batches  │
  COMMIT                 │
        │                │
        ▼                ▼
   ImportPage shows    ImportPage shows
   success summary     file picker again
```

### Recommended Project Structure
```
src/
├── lib/
│   ├── import.ts            # Pure functions: parseEbCsv, mapBtwCode, mapMutatieSoort,
│   │                        #   groupByMutatienummer, isOpeningBalance, buildPreview
│   ├── import.test.ts       # Vitest unit tests for all pure functions (Wave 0)
│   └── importDb.ts          # DB functions: importTransactions(), checkDuplicates(),
│                            #   loadAccountMap(), loadFiscalYearMap()
└── components/
    └── import/
        ├── ImportPage.tsx   # Page orchestrator: file selection → preview → commit
        └── ImportPreview.tsx # Preview table, summary bar, inline remapping
```

### Recommended Project Structure (files to modify)
```
src/App.tsx                  # Add: import { ImportPage } from './components/import/ImportPage'
                             #      Route path="import" element={<ImportPage />}
src/components/layout/AppShell.tsx  # Add nav item: { label: 'Importeer', to: '/import' }
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CSV field escaping | Custom split-on-semicolon | papaparse | Dutch `Omschrijving` may contain semicolons in quoted fields; papaparse handles RFC 4180 correctly |
| Dutch amount parsing | Custom regex | `parseDutchAmountToCents()` from `src/lib/format.ts` | Already handles `1.234,56` → 123456 with Decimal.js rounding |
| File encoding detection | Manual BOM sniffing | papaparse `encoding` option + `readTextFile` defaults | papaparse can handle encoding; `readTextFile` uses UTF-8 by default |

**Key insight:** Custom CSV splitters break on the first row with a comma inside a quoted Omschrijving field. Papaparse costs 6KB; the failure mode of hand-rolling is unpredictable data corruption on real user files.

---

## Critical Facts from Codebase

### Eigen Vermogen Account Code [VERIFIED: src-tauri/migrations/003_seed_rekeningschema.sql]

```sql
('4000', 'Eigen vermogen', 'EQUITY', 1, NULL)  -- is_system=1
```

**Code is `4000`** — not `0999` as tentatively mentioned in CONTEXT.md D-07. Always in seed (is_system=1, so it cannot be deleted). Opening balance contra-account = account with code `4000`.

### import_batches Table [VERIFIED: src-tauri/migrations/001_initial_schema.sql]

Already exists in migration 001:
```sql
CREATE TABLE IF NOT EXISTS import_batches (
    id              INTEGER PRIMARY KEY,
    imported_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    source_file     TEXT    NOT NULL,
    row_count       INTEGER NOT NULL CHECK (row_count >= 0),
    transaction_ids TEXT    NOT NULL   -- JSON array of created transaction IDs
);
```

No new migration needed for import functionality.

### createJournalEntry Atomicity Constraint [VERIFIED: src/lib/transactions.ts]

`createJournalEntry()` calls `BEGIN` → `INSERT` → `COMMIT` internally. SQLite does not support nested `BEGIN` statements — calling `createJournalEntry()` inside an outer transaction will throw `"cannot start a transaction within a transaction"`.

**Solution:** Write a new `importTransactions()` function in `src/lib/importDb.ts` that runs a single outer `BEGIN` → inserts all transactions/splits directly → `COMMIT`. This enables atomic all-or-nothing import commits.

```typescript
// src/lib/importDb.ts
export async function importTransactions(
  entries: CreateJournalEntryInput[],
  sourceFile: string,
): Promise<number[]> {
  const db = await getDb();
  const createdIds: number[] = [];

  await db.execute('BEGIN', []);
  try {
    for (const entry of entries) {
      // Validate Σ=0 (same as createJournalEntry)
      const sum = entry.splits.reduce((a, s) => a + s.amount_cents, 0);
      if (sum !== 0) throw new Error(`Boeking niet in balans: ${sum}`);

      // Generate reference
      const refRows = await db.select<{ next_ref: number }[]>(
        `SELECT COALESCE(MAX(CAST(reference AS INTEGER)), 0) + 1 AS next_ref
         FROM transactions WHERE fiscal_year_id = $1 AND is_deleted = 0`,
        [entry.fiscal_year_id]
      );
      const reference = String(refRows[0]?.next_ref ?? 1);

      await db.execute(
        `INSERT INTO transactions (date, description, reference, fiscal_year_id, is_deleted)
         VALUES ($1, $2, $3, $4, 0)`,
        [entry.date, entry.description, reference, entry.fiscal_year_id]
      );
      const txRows = await db.select<{ id: number }[]>('SELECT last_insert_rowid() AS id');
      const txId = txRows[0].id;
      createdIds.push(txId);

      for (const s of entry.splits) {
        await db.execute(
          `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
           VALUES ($1, $2, $3, $4, $5)`,
          [txId, s.account_id, s.amount_cents, s.memo ?? null, s.btw_code ?? null]
        );
      }
    }

    // Record audit log
    await db.execute(
      `INSERT INTO import_batches (source_file, row_count, transaction_ids)
       VALUES ($1, $2, $3)`,
      [sourceFile, createdIds.length, JSON.stringify(createdIds)]
    );

    await db.execute('COMMIT', []);
    return createdIds;
  } catch (err) {
    await db.execute('ROLLBACK', []);
    throw err;
  }
}
```

### Account Lookup Pattern [VERIFIED: src/lib/accounts.ts]

```typescript
// Load once at import session start
const accounts = await getAccounts();       // or getActiveAccounts()
const accountMap = new Map<string, Account>(
  accounts.map(a => [a.code, a])
);

// Resolve by e-boekhouden Rekening code
const account = accountMap.get(ebRow.Rekening);
if (!account) {
  // → FlaggedEntry: "Onbekende rekening [code] — selecteer een rekening"
}
```

### Fiscal Year Resolution [VERIFIED: src/lib/fiscalYears.ts]

```typescript
// Load once at import session start
const fiscalYears = await getFiscalYears();

function findFiscalYear(dateIso: string, years: FiscalYear[]): FiscalYear | null {
  return years.find(fy => dateIso >= fy.start_date && dateIso <= fy.end_date) ?? null;
}
```

If no fiscal year found for a date → auto-create it (call `createFiscalYear(year)`) OR skip the row. D-05 says "use existing fiscal_years table" — if the year doesn't exist, auto-create is safest (matches the `ensureCurrentFiscalYear` pattern).

### Duplicate Detection Query [per D-03]

```typescript
// Pre-build Set of existing keys before starting parse
const existingKeys = new Set<string>();
const existing = await db.select<{ date: string; reference: string }[]>(
  `SELECT date, reference FROM transactions WHERE is_deleted = 0`
);
for (const row of existing) {
  existingKeys.add(`${row.date}|${row.reference}`);
}

// During mapping, check each mutatie
function isDuplicate(dateIso: string, ebRef: string, keys: Set<string>): boolean {
  return keys.has(`${dateIso}|${ebRef}`);
}
```

The `reference` stored for imported transactions is the e-boekhouden `Mutatienummer` (or `Factuurnummer` for invoices). This lets duplicate detection work on re-import of the same CSV.

---

## File Ingestion Approach

### Two-step: dialog.open() + readTextFile() [VERIFIED: installed packages]

```typescript
import { open } from '@tauri-apps/plugin-dialog';
import { readTextFile } from '@tauri-apps/plugin-fs';
import Papa from 'papaparse';

async function selectAndReadCsv(): Promise<string | null> {
  const path = await open({
    title: 'Selecteer e-boekhouden mutatie-export',
    filters: [{ name: 'CSV', extensions: ['csv'] }],
    multiple: false,
  });
  if (!path || Array.isArray(path)) return null;

  // dialog.open() automatically adds path to FS scope
  return await readTextFile(path);
}
```

**Why dialog + FS over browser `<input type="file">`:**
- `dialog.open()` returns a path string which can be stored in `import_batches.source_file`
- Matches existing Tauri plugin pattern already established in the codebase
- `readTextFile` handles encoding detection and works without FileReader

### papaparse configuration for e-boekhouden CSV

```typescript
// Skip non-data header lines (company info, blank, "Mutaties (N)" count line)
// then find the actual column header row by looking for "Nr" as first field.
const lines = csvText.split('\n');
const headerIdx = lines.findIndex(l => l.startsWith('Nr\t') || l.startsWith('"Nr"'));
const dataPortion = headerIdx >= 0 ? lines.slice(headerIdx).join('\n') : csvText;

const result = Papa.parse<EbRow>(dataPortion, {
  header: true,           // First row = column names (Nr, Datum, Soort, ...)
  delimiter: '\t',        // [CONFIRMED] TAB delimiter
  skipEmptyLines: true,   // Ignore blank rows at end of file
  dynamicTyping: false,   // Keep everything as strings; we parse amounts manually
});

if (result.errors.length > 0) {
  // Log parse errors as "Overgeslagen rijen" (D-04)
}
const rows: EbRow[] = result.data;
```

**Note:** The file has ~3 header lines before the column row. Skip them by finding the line starting with `Nr\t`.

---

## Code Examples

### BTW Code Mapper (pure function, fully testable)

```typescript
// Source: D-06 from CONTEXT.md + btw_code.py from eboekhouden-python

type TaxyBtwCode = 'HOOG_VERK_21' | 'LAAG_VERK_9' | 'GEEN_VERK_0' | 'HOOG_INK_21' | 'LAAG_INK_9' | 'GEEN';

export function mapBtwCode(ebCode: string | null, dateIso: string): TaxyBtwCode {
  if (!ebCode || ebCode === 'GEEN') return 'GEEN';

  const d = dateIso; // ISO-8601 string comparison works correctly for dates

  switch (ebCode) {
    case 'LAAG_VERK':     return 'LAAG_VERK_9';   // D-06: pre-2019 6% → stored as LAAG_VERK_9
    case 'LAAG_VERK_9':   return 'LAAG_VERK_9';
    case 'HOOG_VERK':     return 'HOOG_VERK_21';  // D-06: pre-2012 19% → stored as HOOG_VERK_21
    case 'HOOG_VERK_21':  return 'HOOG_VERK_21';
    case 'LAAG_INK':      return 'LAAG_INK_9';
    case 'LAAG_INK_9':    return 'LAAG_INK_9';
    case 'HOOG_INK':      return 'HOOG_INK_21';
    case 'HOOG_INK_21':   return 'HOOG_INK_21';
    default:              return 'GEEN';  // VERL_*, AFW, BU_EU_*, BI_EU_* → no v1 equivalent
  }
}
// Note: The date parameter is available for future granularity (the D-06 remapping is already
// handled by the code string itself: LAAG_VERK vs LAAG_VERK_9 is the date signal).
// Keep the date parameter in the signature for documentation clarity.
```

### Opening Balance Detection

```typescript
// Source: D-07 from CONTEXT.md [CONFIRMED format — no Omschrijving column]
// Check Boekstuk and Factuur fields for beginsaldo keywords.
export function isOpeningBalance(row: EbRow): boolean {
  return (
    row.Soort === 'Memoriaal' &&
    /beginsaldo|openingsbalans/i.test(((row.Boekstuk ?? '') + ' ' + (row.Factuur ?? '')).trim())
  );
}
```

### AppShell Nav Item [VERIFIED: src/components/layout/AppShell.tsx pattern]

```typescript
// Add to navItems array in AppShell.tsx — after 'BTW Aangifte', before 'Instellingen' (D-09)
{ label: 'Importeer', to: '/import' },
```

### App.tsx Route Addition [VERIFIED: src/App.tsx pattern]

```typescript
import { ImportPage } from './components/import/ImportPage'
// Inside <Routes>:
<Route path="import" element={<ImportPage />} />
```

---

## Common Pitfalls

### Pitfall 1: Nested Transaction (createJournalEntry in a loop)
**What goes wrong:** Calling `createJournalEntry()` inside any BEGIN block throws `"cannot start a transaction within a transaction"` in SQLite.
**Why it happens:** `createJournalEntry` has its own `BEGIN`/`COMMIT`; SQLite does not support nested BEGIN.
**How to avoid:** Use the new `importTransactions()` function which does a single outer transaction with direct SQL inserts.
**Warning signs:** Test fails with "cannot start a transaction" error.

### Pitfall 2: Wrong Eigen Vermogen Code
**What goes wrong:** Opening balance entries use the wrong contra-account because D-07 in CONTEXT.md tentatively mentions "0999 or equivalent."
**Why it happens:** Confusion between Dutch RGS codes and Taxy's seeded rekeningschema.
**How to avoid:** Use account code `4000` — the actual seed value [VERIFIED from migration 003].
**Warning signs:** Opening balance imports fail account lookup with "Onbekende rekening 0999".

### Pitfall 3: CSV Encoding (Windows-1252 Dutch characters)
**What goes wrong:** Dutch company names with ë, é, ü etc. appear as garbled characters.
**Why it happens:** e-boekhouden may export in Windows-1252; `readTextFile` defaults to UTF-8.
**How to avoid:** If garbled chars appear in Wave 0 testing, try `readFile()` (returns Uint8Array) + `TextDecoder('windows-1252')`.
**Warning signs:** Ë → \x8b or similar in parsed strings.

### Pitfall 4: Amount Sign Convention Mismatch
**What goes wrong:** Debit/credit entries import with reversed signs, breaking Σ=0.
**Why it happens:** e-boekhouden's CSV may encode amounts as always-positive with a separate D/C column, while Taxy uses signed amounts (positive = debit, negative = credit, D-15).
**How to avoid:** Confirm sign convention in Wave 0 test file. If CSV has a `Debet/Credit` or `D/C` column, apply sign: debit → positive, credit → negative.
**Warning signs:** All imported transactions fail the Σ=0 validation.

### Pitfall 5: MutatieSoort Grouping
**What goes wrong:** Parser treats each CSV row as a separate transaction instead of grouping rows by Mutatienummer.
**Why it happens:** [ASSUMED] CSV is one row per split line; grouping by Mutatienummer is required to reconstruct multi-line journal entries.
**How to avoid:** Group rows by `Mutatienummer` before mapping to journal entries. Each group becomes one `CreateJournalEntryInput` with multiple splits.
**Warning signs:** Simple FactuurVerstuurd entries (which should have 2 splits: debit Debiteuren + credit Omzet) appear as two single-split "transactions" that each fail Σ=0.

### Pitfall 6: Fiscal Year Gap
**What goes wrong:** Imported mutation dates span years not yet in `fiscal_years` table.
**Why it happens:** User may have 5 years of history; only current year is auto-seeded.
**How to avoid:** Auto-create missing fiscal years during import (follow `createFiscalYear(year)` pattern). Add created years to `fiscalYearMap` during the import session.
**Warning signs:** "Geen boekjaar gevonden voor datum" errors for historical entries.

---

## Runtime State Inventory

> Not a rename/refactor phase — no runtime state migration required.

None — verified by inspection (new feature addition, no string replacement).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| @tauri-apps/plugin-dialog | File picker | ✓ | 2.7.1 | — |
| @tauri-apps/plugin-fs | File reading | ✓ | 2.5.1 | — |
| papaparse | CSV parsing | ✗ (not installed) | 5.5.3 (npm) | Manual split — NOT recommended (see Don't Hand-Roll) |
| @types/papaparse | TS types | ✗ (not installed) | 5.5.2 (npm) | — |
| vitest | Unit tests | ✓ | 4.x | — |

**Missing dependencies with no fallback:**
- papaparse + @types/papaparse — must install before Wave 1 (`npm install papaparse @types/papaparse`)

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.x |
| Config file | `vitest.config.ts` (exists, `environment: 'node'`, `globals: true`) |
| Quick run command | `npx vitest run src/lib/import.test.ts` |
| Full suite command | `npx vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| IMP-01 | `parseEbCsv(text)` returns correct RawRow[] from sample CSV string | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-01 | `groupByMutatienummer(rows)` groups correctly | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-01 | `mapMutatieSoort` produces correct splits for FactuurVerstuurd | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-02 | `mapBtwCode('LAAG_VERK', '2018-01-01')` returns `'LAAG_VERK_9'` | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-02 | `mapBtwCode('HOOG_VERK', '2011-01-01')` returns `'HOOG_VERK_21'` | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-03 | `isDuplicate(date, ref, existingKeys)` returns true for known key | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-04 | `isOpeningBalance('Memoriaal', 'beginsaldo 2020')` returns true | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |
| IMP-04 | Opening balance entry uses account 4000 as contra | unit | `npx vitest run src/lib/import.test.ts` | ❌ Wave 0 |

**Manual-only tests** (require Tauri runtime):
- `importTransactions()` DB commit — manual: import a 3-row CSV, verify transactions in DB
- File picker dialog — manual: launch app, click Importeer, verify file dialog opens
- Preview rendering — manual: import a CSV, verify preview table matches expected rows

### Sampling Rate
- **Per task commit:** `npx vitest run src/lib/import.test.ts`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/lib/import.test.ts` — covers IMP-01 through IMP-04 pure functions
- [ ] `src/lib/importDb.ts` — stub (export signatures only) so test file can import
- [ ] `npm install papaparse @types/papaparse`

---

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | — |
| V5 Input Validation | yes | Validate Σ=0 before commit; validate account codes exist; reject negative row counts |
| V6 Cryptography | no | — |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Malformed CSV with crafted Omschrijving | Tampering | papaparse handles quoted fields safely; app never executes CSV content |
| CSV with amount overflows | Tampering | `parseDutchAmountToCents` throws on NaN/overflow; row caught by D-04 skip logic |
| Very large CSV file (e.g. 100K rows) | DoS | papaparse streaming (`step` callback) can process row-by-row; for v1 a 5-year history is ~1-5K rows — non-issue |

---

## Proposed File Structure

### New files to create

| File | Purpose |
|------|---------|
| `src/lib/import.ts` | Pure functions: `parseEbCsv`, `groupByMutatienummer`, `mapBtwCode`, `mapMutatieSoort`, `isOpeningBalance`, `buildPreviewEntries`, `isDuplicate`, `findFiscalYear` |
| `src/lib/import.test.ts` | Vitest unit tests for all pure functions in import.ts |
| `src/lib/importDb.ts` | DB functions: `importTransactions`, `checkDuplicateKeys`, `loadAccountMap`, `loadFiscalYearMap` |
| `src/components/import/ImportPage.tsx` | Page orchestrator: file picker → parse → preview → commit |
| `src/components/import/ImportPreview.tsx` | Preview table + summary bar + inline AccountPicker for remapping |

### Files to modify

| File | Change |
|------|--------|
| `src/App.tsx` | Add `import { ImportPage }` + `<Route path="import" element={<ImportPage />} />` |
| `src/components/layout/AppShell.tsx` | Add `{ label: 'Importeer', to: '/import' }` to navItems after BTW Aangifte |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | e-boekhouden CSV uses semicolon (`;`) as field delimiter | CSV Format | Parser reads zero or one giant column; entire import fails |
| A2 | Dates in CSV are formatted `DD-MM-YYYY` (Dutch locale) | CSV Format | Date parsing produces wrong years → wrong fiscal year assignment |
| A3 | Amounts use Dutch comma notation `1.234,56` | CSV Format | `parseDutchAmountToCents` may throw; amounts could be off by 100x |
| A4 | CSV is one row per split line (TegenrekeningCode), grouped by Mutatienummer | CSV Format / MutatieSoort mapping | If one row per mutatie, grouping logic is wrong direction; all entries incorrectly structured |
| A5 | Opening balance rows are `Memoriaal` with `beginsaldo` in Omschrijving | Opening Balance Detection | IMP-04 fails to detect opening balances; they import with wrong contra-account |
| A6 | Column name for mutation type is `MutatieSoort` | CSV Format | Mapping fails; all rows skipped as unparseable |
| A7 | Column name for primary account is `Rekening` | CSV Format | Account lookup fails for all rows |
| A8 | CSV encoding is UTF-8 (or compatible) | File Ingestion | Dutch characters garbled; user-facing names display incorrectly |

**Wave 0 must validate all A1–A8 against a real e-boekhouden CSV before implementation.**

---

## Open Questions

1. **Exact CSV column headers (A1–A8)**
   - What we know: SOAP API field names (Rekening, Omschrijving, Soort, etc.) and community conventions
   - What's unclear: Whether the CSV export uses the same names, and exact delimiter/encoding
   - Recommendation: The planner should add a Wave 0 task "Validate CSV format against real export" as the FIRST task; the parser must not be built until this is confirmed. The user (or a team member) should export 2-3 mutations from e-boekhouden and inspect the raw CSV.

2. **Multiple TegenrekeningCode per Mutatienummer**
   - What we know: The SOAP API supports N split lines per mutatie (`MutatieRegels` is a list)
   - What's unclear: Does the CSV flatten this into N rows per Mutatienummer, or is there only one TegenrekeningCode per row?
   - Recommendation: Assume N rows; test with a multi-line invoice in Wave 0.

3. **Debit/Credit sign encoding in CSV**
   - What we know: Taxy uses signed cents (positive = debit, negative = credit, D-15)
   - What's unclear: Does the CSV have always-positive amounts with a separate D/C column, or signed amounts?
   - Recommendation: Inspect CSV in Wave 0; adjust sign logic before building mapper.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| e-boekhouden SOAP API (XML) | REST API (beta, limited) | ~2024 | SOAP still works; CSV export unchanged |
| BTW laag 6% (`LAAG_VERK`) | BTW laag 9% (`LAAG_VERK_9`) | 2019-01-01 | Historical imports need date-based remapping |
| BTW hoog 19% (`HOOG_VERK`) | BTW hoog 21% (`HOOG_VERK_21`) | 2012-10-01 | Historical imports need date-based remapping |

---

## Sources

### Primary (HIGH confidence)
- `src-tauri/migrations/003_seed_rekeningschema.sql` — Eigen Vermogen account code `4000` (is_system=1)
- `src-tauri/migrations/001_initial_schema.sql` — import_batches table structure; splits.btw_code CHECK constraint
- `src/lib/transactions.ts` — createJournalEntry BEGIN/COMMIT atomicity constraint
- `src/lib/accounts.ts` — getAccounts() signature, Account interface
- `src/lib/fiscalYears.ts` — getFiscalYears() signature, FiscalYear interface
- `src/components/accounts/AccountPicker.tsx` — AccountPicker props interface
- `package.json` — installed packages (plugin-dialog 2.7.1, plugin-fs 2.5.1, no papaparse)
- `vitest.config.ts` — test environment: node, globals: true
- npm registry — papaparse 5.5.3, @types/papaparse 5.5.2

### Secondary (MEDIUM confidence)
- `github.com/dennisbakhuis/eboekhouden-python` — MutatieSoort enum (7 values), BtwCode enum (confirmed against Python client; SOAP API authoritative source)
- Tauri plugin-dialog README v2 — `open()` adds path to FS scope automatically
- `node_modules/@tauri-apps/plugin-dialog/dist-js/index.d.ts` — `open()` TypeScript signature

### Tertiary (LOW confidence — ASSUMED, needs Wave 0 validation)
- Dutch locale CSV convention: semicolons, `DD-MM-YYYY` dates, comma decimal separators
- e-boekhouden CSV column names (Mutatienummer, Rekening, MutatieSoort, BedragExclBTW, TegenrekeningCode, BTWCode)
- One-row-per-split-line grouping pattern

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified from package.json and npm registry
- Eigen Vermogen account: HIGH — verified from migration 003
- MutatieSoort values: HIGH — verified from official Python API client (SOAP-authoritative)
- BTW code mapping logic: HIGH — CONTEXT.md is the authoritative source; codes verified against Python client
- CSV column format: LOW — critical ASSUMED gap; Wave 0 validation is prerequisite to implementation
- Architecture patterns: HIGH — follows established codebase patterns exactly

**Research date:** 2025-06-21
**Valid until:** 2025-07-21 (CSV format findings are ASSUMED and must be validated before implementation regardless of date)
