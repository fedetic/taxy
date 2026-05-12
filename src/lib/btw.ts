// src/lib/btw.ts
// BTW (omzetbelasting) data-laag — interfaces, pure functies, SQL-constanten en DB-functies.
// Tekenconventie (D-15 Phase 2): positieve amount_cents = debet; negatief = credit.
//   INCOME-rekeningen: credit splits → negatief → Math.abs() voor weergave en rubrieken
//   LIABILITY-rekeningen: credit splits → negatief → Math.abs() voor BTW-bedragen
//   ASSET-rekeningen: debet splits → positief → direct gebruiken voor voorbelasting
import { getDb } from './db'

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────────────────────────────────────

export interface BtwRubriekRow {
  btw_tag: string
  account_type: string
  total_cents: number
}

export interface BtwRubrieken {
  r1a_omzet: number
  r1a_btw: number
  r1b_omzet: number
  r1b_btw: number
  r1e_omzet: number
  r5a_subtotaal: number
  r5b_voorbelasting: number
  r5c_subtotaal: number
}

export type ValidationState = 'pass' | 'warn' | 'info'

export interface ValidationCheck {
  state: ValidationState
  label: string
  detail?: string
}

export interface BtwPeriodRow {
  id: number
  year: number
  quarter: number
  status: 'draft' | 'final' | 'submitted'
  locked_at: string | null
  submitted_at: string | null
  r1a_omzet: number | null
  r1a_btw: number | null
  r1b_omzet: number | null
  r1b_btw: number | null
  r1e_omzet: number | null
  r5a_subtotaal: number | null
  r5b_voorbelasting: number | null
  r5c_subtotaal: number | null
}

// ─────────────────────────────────────────────────────────────────────────────
// Status helpers — mapping DB-waarden naar Nederlandse UI-labels en stijlen
// ─────────────────────────────────────────────────────────────────────────────

export const statusLabel: Record<string, string> = {
  draft: 'Open',
  final: 'Vergrendeld',
  submitted: 'Ingediend',
}

export const statusBadgeClass: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  final: 'bg-amber-100 text-amber-700',
  submitted: 'bg-green-100 text-green-700',
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure datumhulpfuncties
// ─────────────────────────────────────────────────────────────────────────────

/** Geeft de begin- en einddatum van een kwartaal als ISO-8601 strings. */
export function getQuarterDateRange(
  year: number,
  quarter: 1 | 2 | 3 | 4,
): { from: string; to: string } {
  // Startmaand (1-gebaseerd) per kwartaal
  const startMonths = [1, 4, 7, 10]
  // Eindmaand (1-gebaseerd) per kwartaal
  const endMonths = [3, 6, 9, 12]
  // Laatste dag per eindmaand (voor niet-schrikkeljaar; dec/mrt/jun/sep zijn altijd correct)
  const endDays = [31, 30, 30, 31]

  const idx = quarter - 1
  const startMonth = String(startMonths[idx]).padStart(2, '0')
  const endMonth = String(endMonths[idx]).padStart(2, '0')
  const endDay = String(endDays[idx]).padStart(2, '0')

  return {
    from: `${year}-${startMonth}-01`,
    to: `${year}-${endMonth}-${endDay}`,
  }
}

/** Geeft het huidige kwartaal op basis van de systeemtijd. */
export function getCurrentQuarter(): { year: number; quarter: 1 | 2 | 3 | 4 } {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() // 0-gebaseerd
  const quarter = Math.ceil((month + 1) / 3) as 1 | 2 | 3 | 4
  return { year, quarter }
}

/**
 * Geeft de indieningsdeadline voor een BTW-kwartaal.
 * Deadline = laatste dag van de maand volgend op het kwartaaleinde (D-06).
 *   Q1 → 30 april, Q2 → 31 juli, Q3 → 31 oktober, Q4 → 31 januari volgend jaar
 *
 * Truc: new Date(year, month, 0) geeft de laatste dag van de maand vóór month (0-gebaseerd).
 * Voorbeeld: new Date(2025, 4, 0) = 30 april 2025 (want month=4 = mei in 0-index).
 */
export function getBtwDeadline(year: number, quarter: 1 | 2 | 3 | 4): Date {
  // Deadlinemaanden als 0-gebaseerde "volgende maand" zodat day=0 de laatste dag geeft
  // Q1→ april=3 → pass 4; Q2→ juli=6 → pass 7; Q3→ okt=9 → pass 10; Q4→ jan=0 → pass 1
  const nextMonths = [4, 7, 10, 1]
  const nextMonth = nextMonths[quarter - 1]
  // Q4 deadline valt in het volgende kalenderjaar
  const deadlineYear = quarter === 4 ? year + 1 : year
  // new Date(year, nextMonth, 0) = laatste dag van (nextMonth - 1) in 0-index = deadlinemaand
  const d = new Date(deadlineYear, nextMonth, 0)
  // D-01 Phase 9: weekend shift — zaterdag (6) of zondag (0) → verschuift naar maandag
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
  return d
}

/**
 * Geeft het aantal kalenderdagen tot de BTW-aangifte deadline.
 * Negatief = deadline al verstreken.
 */
export function getDaysUntilDeadline(year: number, quarter: 1 | 2 | 3 | 4): number {
  const deadline = getBtwDeadline(year, quarter)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  deadline.setHours(0, 0, 0, 0)
  return Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

// ─────────────────────────────────────────────────────────────────────────────
// KOR-drempelcheck (Kleine Ondernemersregeling)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Geeft de KOR-status op basis van de jaarlijkse omzet in eurocenten.
 *   <= €18.000 (1_800_000 ct) → null (geen waarschuwing)
 *   €18.001 – €20.000        → 'warning' (gele banner)
 *   > €20.000 (2_000_000 ct) → 'exceeded' (rode banner)
 */
export function getKorStatus(annualOmzetCents: number): 'warning' | 'exceeded' | null {
  if (annualOmzetCents <= 1_800_000) return null
  if (annualOmzetCents <= 2_000_000) return 'warning'
  return 'exceeded'
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation helpers — pure functies, geen DB (Phase 9)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Evalueert de BTW-aangifte-validatieregels (D-03, Phase 9).
 * Pure functie — testbaar zonder DOM.
 */
export function computeValidationResult(
  rubrieken: BtwRubrieken | null,
  status: BtwPeriodRow['status'],
): ValidationCheck[] {
  const checks: ValidationCheck[] = []

  // INFO: periode al ingediend — geen verdere checks nodig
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

// ─────────────────────────────────────────────────────────────────────────────
// Rubriek-berekening (pure, geen DB)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Zet een array van geaggregeerde split-rijen om naar BtwRubrieken.
 * Pure functie — geen DB-aanroepen.
 *
 * Tekenconventie:
 *   INCOME / LIABILITY rows zijn credits → total_cents negatief → Math.abs() nodig
 *   ASSET rows zijn debets → total_cents positief → direct gebruiken
 */
export function mapRowsToRubrieken(rows: BtwRubriekRow[]): BtwRubrieken {
  // Hulpfunctie: zoek een rij op basis van btw_tag + account_type; standaard 0
  const get = (btw_tag: string, account_type: string): number => {
    const row = rows.find(r => r.btw_tag === btw_tag && r.account_type === account_type)
    return row ? row.total_cents : 0
  }

  // Rubriek 1a — 21% omzet en BTW (VERK = verkoop = credit → ABS)
  const r1a_omzet = Math.abs(get('HOOG_VERK_21', 'INCOME'))
  const r1a_btw = Math.abs(get('HOOG_VERK_21', 'LIABILITY'))

  // Rubriek 1b — 9% omzet en BTW
  const r1b_omzet = Math.abs(get('LAAG_VERK_9', 'INCOME'))
  const r1b_btw = Math.abs(get('LAAG_VERK_9', 'LIABILITY'))

  // Rubriek 1e — 0% / vrijgestelde omzet (INCOME + LIABILITY)
  const r1e_omzet =
    Math.abs(get('GEEN_VERK_0', 'INCOME')) + Math.abs(get('GEEN_VERK_0', 'LIABILITY'))

  // Rubriek 5b — voorbelasting (INK = inkoop = debet → positief, direct gebruiken)
  const r5b_voorbelasting =
    get('HOOG_INK_21', 'ASSET') + get('LAAG_INK_9', 'ASSET')

  // Rubriek 5a — subtotaal verschuldigde BTW
  const r5a_subtotaal = r1a_btw + r1b_btw

  // Rubriek 5c — te betalen (positief) of terug te vragen (negatief)
  const r5c_subtotaal = r5a_subtotaal - r5b_voorbelasting

  return {
    r1a_omzet,
    r1a_btw,
    r1b_omzet,
    r1b_btw,
    r1e_omzet,
    r5a_subtotaal,
    r5b_voorbelasting,
    r5c_subtotaal,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SQL — live rubriek-berekening vanuit splits
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Groepeert splits per btw_code en account-type voor de opgegeven periode.
 * COALESCE(s.btw_code, a.btw_code) pakt de split-level code; valt terug op
 * de account-level code (ingesteld via migratie 004 op omzetrekeningen).
 * Rijen met btw_code = 'GEEN' of NULL worden uitgesloten.
 */
const LIVE_RUBRIEK_SQL = `
  SELECT
    COALESCE(s.btw_code, a.btw_code) AS btw_tag,
    a.type                            AS account_type,
    SUM(s.amount_cents)               AS total_cents
  FROM splits s
  JOIN transactions t ON s.transaction_id = t.id
  JOIN accounts     a ON s.account_id     = a.id
  WHERE t.is_deleted = 0
    AND t.date BETWEEN $1 AND $2
    AND COALESCE(s.btw_code, a.btw_code) IS NOT NULL
    AND COALESCE(s.btw_code, a.btw_code) != 'GEEN'
  GROUP BY btw_tag, account_type
`

// ─────────────────────────────────────────────────────────────────────────────
// DB-functies
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maakt een btw_periods rij aan voor het opgegeven kwartaal als die nog niet bestaat.
 * Veilig om meerdere keren aan te roepen (INSERT OR IGNORE).
 */
export async function ensureBtwPeriod(year: number, quarter: number): Promise<void> {
  const db = await getDb()
  await db.execute(
    'INSERT OR IGNORE INTO btw_periods (year, quarter) VALUES ($1, $2)',
    [year, quarter],
  )
}

/**
 * Geeft de btw_periods rij voor het opgegeven kwartaal, of null als die niet bestaat.
 */
export async function getBtwPeriod(year: number, quarter: number): Promise<BtwPeriodRow | null> {
  const db = await getDb()
  const rows = await db.select<BtwPeriodRow[]>(
    'SELECT * FROM btw_periods WHERE year=$1 AND quarter=$2 LIMIT 1',
    [year, quarter],
  )
  return rows[0] ?? null
}

/**
 * Berekent de BTW-rubrieken live vanuit de splits voor het opgegeven kwartaal.
 * Alleen voor periodes met status 'draft' — vergrendelde periodes lezen uit btw_periods.
 */
export async function calcRubriekenLive(
  year: number,
  quarter: 1 | 2 | 3 | 4,
): Promise<BtwRubrieken> {
  const db = await getDb()
  const { from, to } = getQuarterDateRange(year, quarter)
  const rows = await db.select<BtwRubriekRow[]>(LIVE_RUBRIEK_SQL, [from, to])
  return mapRowsToRubrieken(rows)
}

/**
 * Vergrendelt een BTW-kwartaal: berekent rubrieken live en slaat ze op in btw_periods.
 * Werkt alleen als status = 'draft'. Na vergrendeling is status = 'final'.
 * Actie is onomkeerbaar (D-10).
 */
export async function lockBtwPeriod(year: number, quarter: 1 | 2 | 3 | 4): Promise<void> {
  const r = await calcRubriekenLive(year, quarter)
  const db = await getDb()
  await db.execute(
    `UPDATE btw_periods
     SET r1a_omzet=$1, r1a_btw=$2, r1b_omzet=$3, r1b_btw=$4, r1e_omzet=$5,
         r5b_voorbelasting=$6, r5a_subtotaal=$7, r5c_subtotaal=$8,
         status='final', locked_at=datetime('now')
     WHERE year=$9 AND quarter=$10 AND status='draft'`,
    [
      r.r1a_omzet,
      r.r1a_btw,
      r.r1b_omzet,
      r.r1b_btw,
      r.r1e_omzet,
      r.r5b_voorbelasting,
      r.r5a_subtotaal,
      r.r5c_subtotaal,
      year,
      quarter,
    ],
  )
}

/**
 * Zet een vergrendeld kwartaal terug naar concept (draft).
 * Wist de bevroren rubrieken zodat ze opnieuw live worden berekend.
 * Werkt alleen als status = 'final' (niet voor 'submitted' — al ingediend bij BD).
 */
export async function unlockBtwPeriod(year: number, quarter: 1 | 2 | 3 | 4): Promise<void> {
  const db = await getDb()
  await db.execute(
    `UPDATE btw_periods
     SET status='draft',
         r1a_omzet=NULL, r1a_btw=NULL, r1b_omzet=NULL, r1b_btw=NULL, r1e_omzet=NULL,
         r5b_voorbelasting=NULL, r5a_subtotaal=NULL, r5c_subtotaal=NULL,
         locked_at=NULL
     WHERE year=$1 AND quarter=$2 AND status='final'`,
    [year, quarter],
  )
}

/**
 * Markeert een vergrendeld kwartaal als ingediend bij de Belastingdienst.
 * Werkt alleen als status = 'final'. Na indienen is status = 'submitted'.
 */
export async function submitBtwPeriod(year: number, quarter: number): Promise<void> {
  const db = await getDb()
  await db.execute(
    `UPDATE btw_periods SET status='submitted', submitted_at=datetime('now')
     WHERE year=$1 AND quarter=$2 AND status='final'`,
    [year, quarter],
  )
}

/**
 * Geeft de totale jaaromzet (r1a + r1b) voor KOR-drempelcontrole.
 * Telt alleen vastgestelde periodes (status != 'draft') mee.
 */
export async function getKorOmzetAnnual(year: number): Promise<number> {
  const db = await getDb()
  const rows = await db.select<{ total: number }[]>(
    `SELECT COALESCE(SUM(r1a_omzet), 0) + COALESCE(SUM(r1b_omzet), 0) AS total
     FROM btw_periods
     WHERE year=$1 AND status != 'draft'`,
    [year],
  )
  return rows[0]?.total ?? 0
}
