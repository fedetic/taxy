// src/lib/import.ts
// Import data layer for e-boekhouden CSV mutation export.
// IMP-01: Parse e-boekhouden CSV and map to double-entry journal entries.
// IMP-02: Map historical BTW codes correctly (date-based remapping).
// IMP-04: Detect and handle opening balance entries (contra: Eigen Vermogen code '4000').
//
// Three-section structure (pattern: btw.ts):
//   1. Interfaces
//   2. Pure functions (no DB, unit-testable via Vitest)
//   3. DB functions (require getDb() + Tauri runtime)
//
// D-15: positive amount_cents = debit; negative = credit.
// NEVER call createJournalEntry() from importTransactions() — SQLite forbids nested BEGIN.

import Papa from 'papaparse'
import { getDb } from './db'
import { parseDutchAmountToCents } from './format'
import type { Account } from './accounts'
import type { FiscalYear } from './fiscalYears'

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Raw row from a parsed e-boekhouden TAB-delimited CSV export.
 * Column names are CONFIRMED from a real export (Wave 0, 2025-06-20).
 * Delimiter: TAB (\t). No BTW column. No Omschrijving column.
 */
export interface EbRow {
  Nr: string               // Mutation sequence number (deduplication key)
  Datum: string            // DD-MM-YYYY
  Soort: string            // Abbreviated Dutch label — see MutatieSoort
  Bedrag: string           // Dutch decimal: '21,78' (usually positive)
  Rekening: string         // Primary account code e.g. '1010'
  Tegenrekening: string    // Contra account code e.g. '1700'
  Factuur: string          // Invoice number (may be empty)
  Boekstuk: string         // Document reference (may be empty)
}

/** @deprecated Use EbRow — alias kept for backward compat with plan references */
export type EBoekhoudenRow = EbRow

/**
 * Abbreviated Soort values as they appear in a real e-boekhouden CSV export.
 * CONFIRMED from Wave 0 validation.
 */
export type MutatieSoort =
  | 'Fact verst'    // FactuurVerstuurd   — sent invoice (DR AR, CR omzet)
  | 'Fact ontv'     // FactuurOntvangen   — received invoice (DR expense, CR AP)
  | 'Factbet ontv'  // FactuurbetalingOntvangen — payment received (DR bank, CR AR)
  | 'Factbet verst' // FactuurbetalingVerstuurd  — payment sent (DR AP, CR bank)
  | 'Geld ontv'     // GeldOntvangen      — money received (DR bank, CR source)
  | 'Geld uitg'     // GeldUitgegeven     — money spent (DR target, CR bank)
  | 'Memoriaal'     // Memoriaal          — journal entry; DR/CR from Bedrag sign

/** A mapped journal entry ready for preview (not yet written to DB). */
export interface ImportedEntry {
  /** Row number in the source CSV (1-based, after header). */
  rowNumber: number
  /** ISO-8601 date derived from Datum. */
  date: string
  /** Human-readable description built from Soort + Factuur/Boekstuk. */
  description: string
  /** Original Nr value used as reference and for deduplication. */
  reference: string
  /** Resolved fiscal year ID; null if no matching fiscal year found. */
  fiscal_year_id: number | null
  /** Double-entry splits (D-15: positive = debit, negative = credit). */
  splits: SplitInput[]
  /**
   * Account code that could not be resolved from the account map.
   * Set when Rekening or Tegenrekening is not in Taxy's accounts table.
   * Undefined means all accounts resolved successfully.
   */
  unresolvedAccountCode?: string
}

/** Input for a single split (mirrors SplitInput from transactions.ts). */
export interface SplitInput {
  account_id: number
  amount_cents: number   // positive = debit, negative = credit (D-15)
  memo?: string
  btw_code?: string | null
}

/** Result of parsing a CSV text string. */
export interface ParseResult {
  entries: ImportedEntry[]
  skippedRows: { rowNumber: number; reason: string }[]
  duplicateCount: number
}

/** Result of the DB commit step. */
export interface ImportResult {
  imported: number
  skipped: number
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure functions — no DB, no getDb(), fully unit-testable
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse a Dutch date string (DD-MM-YYYY) to ISO-8601 (YYYY-MM-DD).
 * Throws an Error with a Dutch message for invalid formats.
 */
export function parseDutchDate(str: string): string {
  const parts = str.split('-')
  if (parts.length !== 3) {
    throw new Error(`Ongeldige datum: "${str}" — verwacht DD-MM-YYYY`)
  }
  const [dd, mm, yyyy] = parts
  if (!dd || !mm || !yyyy || dd.length > 2 || mm.length > 2 || yyyy.length !== 4) {
    throw new Error(`Ongeldige datum: "${str}" — verwacht DD-MM-YYYY`)
  }
  const day = Number(dd)
  const month = Number(mm)
  const year = Number(yyyy)
  if (isNaN(day) || isNaN(month) || isNaN(year) ||
      day < 1 || day > 31 || month < 1 || month > 12 || year < 1000) {
    throw new Error(`Ongeldige datum: "${str}" — dag, maand of jaar buiten bereik`)
  }
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
}

/**
 * Map an e-boekhouden BTW code to the Taxy internal btw_code.
 * Applies historical date-based remapping (D-06).
 *
 * @param code  - e-boekhouden BTW code string, or null
 * @param _date - ISO-8601 date string (reserved for future use — all historical
 *                variants already map 1:1 to their modern Taxy equivalent)
 * @returns     - Taxy btw_code string (always one of the valid CHECK values)
 */
export function mapBtwCode(code: string | null, _date: string): string {
  if (code === null || code === 'GEEN' || code === '') return 'GEEN'

  switch (code) {
    case 'LAAG_VERK':
    case 'LAAG_VERK_9':
      return 'LAAG_VERK_9'
    case 'HOOG_VERK':
    case 'HOOG_VERK_21':
      return 'HOOG_VERK_21'
    case 'LAAG_INK':
    case 'LAAG_INK_9':
      return 'LAAG_INK_9'
    case 'HOOG_INK':
    case 'HOOG_INK_21':
      return 'HOOG_INK_21'
    default:
      // VERL_VERK, AFW, BU_EU_VERK, and any other unrecognized codes → GEEN
      return 'GEEN'
  }
}

/**
 * Detect whether a row is an opening balance entry (beginsaldo).
 * Detection: Soort === 'Memoriaal' AND Boekstuk or Factuur contains
 * 'beginsaldo' or 'openingsbalans' (case-insensitive).
 * Confirmed approach from Wave 0: no Omschrijving column; use Boekstuk + Factuur.
 */
export function isOpeningBalance(row: EbRow): boolean {
  if (row.Soort !== 'Memoriaal') return false
  const combined = (row.Boekstuk ?? '') + (row.Factuur ?? '')
  return /beginsaldo|openingsbalans/i.test(combined)
}

/**
 * Strip the non-data header lines from a raw e-boekhouden CSV text.
 * The file has ~3 pre-header lines (company name, blank, "Mutaties (N)") before
 * the actual column header line that starts with 'Nr\t'.
 * Returns the substring starting from the 'Nr\t' line.
 */
function stripEbHeader(text: string): string {
  const lines = text.split('\n')
  const headerIdx = lines.findIndex(l => l.startsWith('Nr\t'))
  if (headerIdx === -1) {
    // No standard header found — return as-is and let papaparse deal with it
    return text
  }
  return lines.slice(headerIdx).join('\n')
}

/**
 * Build a human-readable description for a journal entry row.
 */
function buildDescription(row: EbRow): string {
  const parts: string[] = [row.Soort]
  if (row.Factuur) parts.push(row.Factuur)
  if (row.Boekstuk) parts.push(row.Boekstuk)
  return parts.join(' — ')
}

/**
 * Determine the rekeningSign for a given Soort value.
 * rekeningSign = +1 means Rekening is debited (positive); Tegenrekening is credited.
 * rekeningSign = -1 means Rekening is credited (negative); Tegenrekening is debited.
 *
 * Returns null for 'Memoriaal' (sign is determined by Bedrag sign instead).
 */
function getRekeningSign(soort: string): 1 | -1 | null {
  switch (soort) {
    case 'Fact verst':    return +1   // DR Rekening (AR), CR Tegenrekening
    case 'Fact ontv':     return -1   // CR Rekening (AP), DR Tegenrekening
    case 'Factbet ontv':  return +1   // DR Rekening (bank), CR Tegenrekening
    case 'Factbet verst': return -1   // CR Rekening (bank), DR Tegenrekening
    case 'Geld ontv':     return +1   // DR Rekening (bank), CR Tegenrekening
    case 'Geld uitg':     return -1   // CR Rekening (bank), DR Tegenrekening
    case 'Memoriaal':     return null // determined by Bedrag sign
    default:              return null
  }
}

/**
 * Parse an e-boekhouden CSV export text into ImportedEntry[] (for preview).
 *
 * @param csvText      - Raw text content of the CSV file (TAB-delimited)
 * @param accountMap   - Map of account code → Account (loaded from Taxy DB)
 * @param existingKeys - Set of `${dateIso}|${nr}` strings for duplicate detection (D-03)
 * @param fiscalYears  - All fiscal years from Taxy DB (for date→fiscal_year_id lookup)
 * @param eigenVermogenCode - Account code for Eigen Vermogen (default: '4000') used for opening balances
 * @returns ParseResult with entries, skippedRows, duplicateCount
 */
export function parseEBoekhoudenCsv(
  csvText: string,
  accountMap: Map<string, Account>,
  existingKeys: Set<string>,
  fiscalYears: FiscalYear[],
  eigenVermogenCode = '4000'
): ParseResult {
  const entries: ImportedEntry[] = []
  const skippedRows: { rowNumber: number; reason: string }[] = []
  let duplicateCount = 0

  // Strip non-data header lines
  const cleanedText = stripEbHeader(csvText)

  // Parse with papaparse — TAB delimiter, header mode
  const parseResult = Papa.parse<EbRow>(cleanedText, {
    header: true,
    delimiter: '\t',
    skipEmptyLines: true,
  })

  for (let i = 0; i < parseResult.data.length; i++) {
    const row = parseResult.data[i]
    const rowNumber = i + 1  // 1-based for user display

    try {
      // Parse date
      const dateIso = parseDutchDate(row.Datum)

      // Duplicate detection (D-03): date + Nr
      const dupKey = `${dateIso}|${row.Nr}`
      if (existingKeys.has(dupKey)) {
        duplicateCount++
        continue
      }

      // Find fiscal year for this date (D-05)
      const fiscalYear = fiscalYears.find(
        fy => dateIso >= fy.start_date && dateIso <= fy.end_date
      )
      if (!fiscalYear) {
        skippedRows.push({ rowNumber, reason: `Geen boekjaar voor datum ${row.Datum}` })
        continue
      }

      // Parse amount
      const absCents = parseDutchAmountToCents(row.Bedrag.replace(/^-/, ''))
      const isNegativeBedrag = row.Bedrag.trim().startsWith('-')

      // Resolve accounts
      const rekeningAccount = accountMap.get(row.Rekening)
      const tegenrekeningAccount = accountMap.get(row.Tegenrekening)

      // Detect opening balance → override Tegenrekening with Eigen Vermogen (IMP-04)
      const openingBalance = isOpeningBalance(row)
      const effectiveTegenrekening = openingBalance ? eigenVermogenCode : row.Tegenrekening
      const effectiveTegenrekeningAccount = openingBalance
        ? accountMap.get(eigenVermogenCode)
        : tegenrekeningAccount

      // Check for unresolvable accounts (D-02)
      let unresolvedAccountCode: string | undefined
      if (!rekeningAccount) {
        unresolvedAccountCode = row.Rekening
      } else if (!effectiveTegenrekeningAccount) {
        unresolvedAccountCode = effectiveTegenrekening
      }

      // Determine split signs (D-15: positive = debit, negative = credit)
      let rekeningSign: number
      const soortSign = getRekeningSign(row.Soort)
      if (soortSign !== null) {
        rekeningSign = soortSign
      } else {
        // Memoriaal: positive Bedrag → DR Tegenrekening / CR Rekening → rekeningSign = -1
        //            negative Bedrag → DR Rekening / CR Tegenrekening → rekeningSign = +1
        rekeningSign = isNegativeBedrag ? +1 : -1
      }

      const rekeningCents = absCents * rekeningSign
      const tegenrekeningCents = -rekeningCents

      // Build splits — account_id = 0 placeholder for unresolved accounts
      const splits: SplitInput[] = [
        {
          account_id: rekeningAccount?.id ?? 0,
          amount_cents: rekeningCents,
          btw_code: null,  // no BTW column in export; inferred from account.btw_code via COALESCE in Phase 5 SQL
        },
        {
          account_id: effectiveTegenrekeningAccount?.id ?? 0,
          amount_cents: tegenrekeningCents,
          btw_code: null,
        },
      ]

      entries.push({
        rowNumber,
        date: dateIso,
        description: buildDescription(row),
        reference: row.Nr,
        fiscal_year_id: fiscalYear.id,
        splits,
        unresolvedAccountCode,
      })
    } catch (err) {
      // D-04: skip unparseable rows, log reason
      const reason = err instanceof Error ? err.message : String(err)
      skippedRows.push({ rowNumber, reason })
    }
  }

  return { entries, skippedRows, duplicateCount }
}

// ─────────────────────────────────────────────────────────────────────────────
// DB functions — require getDb() and Tauri runtime
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Commit a batch of ImportedEntry[] to the database in a single transaction.
 * NEVER calls createJournalEntry() — SQLite forbids nested BEGIN.
 *
 * Steps:
 *   BEGIN
 *   For each entry (skipping unresolved accounts):
 *     - Validate Σ splits = 0 (T-06-P1-04)
 *     - Generate sequential reference within fiscal year (D-14)
 *     - INSERT INTO transactions
 *     - INSERT INTO splits (with parameterised values — T-06-P1-01)
 *   INSERT INTO import_batches (audit trail — T-06-P1-05)
 *   COMMIT (or ROLLBACK on any error)
 *
 * @param entries    - Parsed/previewed entries to import
 * @param sourceFile - Original filename for audit trail
 * @returns ImportResult { imported, skipped }
 */
export async function importTransactions(
  entries: ImportedEntry[],
  sourceFile: string
): Promise<ImportResult> {
  const db = await getDb()

  let imported = 0
  let skipped = 0
  const transactionIds: number[] = []

  await db.execute('BEGIN', [])
  try {
    for (const entry of entries) {
      // Skip entries with unresolved accounts (D-02)
      if (entry.unresolvedAccountCode) {
        skipped++
        continue
      }

      // T-06-P1-04: Validate Σ splits = 0 before inserting
      const sum = entry.splits.reduce((acc, s) => acc + s.amount_cents, 0)
      if (sum !== 0) {
        throw new Error(
          `Boeking Nr ${entry.reference} is niet in balans: saldo is ${sum} cent.`
        )
      }

      // D-14: Generate sequential reference within fiscal year
      const refRows = await db.select<{ next_ref: number }[]>(
        `SELECT COALESCE(MAX(CAST(reference AS INTEGER)), 0) + 1 AS next_ref
         FROM transactions WHERE fiscal_year_id = $1 AND is_deleted = 0`,
        [entry.fiscal_year_id]
      )
      const reference = String(refRows[0]?.next_ref ?? 1)

      // INSERT transaction header
      await db.execute(
        `INSERT INTO transactions (date, description, reference, fiscal_year_id, is_deleted)
         VALUES ($1, $2, $3, $4, 0)`,
        [entry.date, entry.description, reference, entry.fiscal_year_id]
      )

      const txRows = await db.select<{ id: number }[]>(
        'SELECT last_insert_rowid() AS id'
      )
      const transactionId = txRows[0].id
      transactionIds.push(transactionId)

      // INSERT splits — T-06-P1-01: parameterised, zero string interpolation
      for (const split of entry.splits) {
        await db.execute(
          `INSERT INTO splits (transaction_id, account_id, amount_cents, memo, btw_code)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            transactionId,
            split.account_id,
            split.amount_cents,
            split.memo ?? null,
            split.btw_code ?? null,
          ]
        )
      }

      imported++
    }

    // T-06-P1-05: Audit trail — record the import batch
    await db.execute(
      `INSERT INTO import_batches (source_file, row_count, transaction_ids)
       VALUES ($1, $2, $3)`,
      [sourceFile, imported, JSON.stringify(transactionIds)]
    )

    await db.execute('COMMIT', [])
  } catch (err) {
    await db.execute('ROLLBACK', [])
    throw err
  }

  return { imported, skipped }
}
