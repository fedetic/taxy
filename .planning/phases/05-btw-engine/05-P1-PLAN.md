---
phase: 05-btw-engine
plan: P1
type: execute
wave: 1
depends_on:
  - 05-P0-PLAN.md
files_modified:
  - src/lib/btw.ts
autonomous: true
requirements:
  - BTW-01
  - BTW-04
  - BTW-05

must_haves:
  truths:
    - "calcRubriekenLive(year, quarter) voert de correcte GROUP BY SQL uit en geeft BtwRubrieken terug"
    - "mapRowsToRubrieken past ABS() toe op negatieve credits en berekent r5a/r5c correct"
    - "getBtwDeadline(year, quarter) geeft de laatste dag van de maand na het kwartaaleinde"
    - "getDaysUntilDeadline(year, quarter) geeft een correct aantal kalenderdagen"
    - "getKorStatus(cents) geeft null / 'warning' / 'exceeded' op basis van €18K / €20K drempels"
    - "lockBtwPeriod voert eerst live calc uit en freezet dan alle rubrieken via UPDATE met WHERE status='draft'"
    - "Alle btw.test.ts assertions slagen (GREEN stage)"
  artifacts:
    - path: src/lib/btw.ts
      provides: Volledig BTW data-laag — interfaces, pure functies, SQL-constanten, DB-functies
      exports:
        - BtwRubrieken
        - BtwPeriodRow
        - mapRowsToRubrieken
        - getQuarterDateRange
        - getCurrentQuarter
        - getBtwDeadline
        - getDaysUntilDeadline
        - getKorStatus
        - statusLabel
        - statusBadgeClass
        - calcRubriekenLive
        - ensureBtwPeriod
        - getBtwPeriod
        - lockBtwPeriod
        - submitBtwPeriod
        - getKorOmzetAnnual
  key_links:
    - from: src/lib/btw.ts
      to: src/lib/db.ts
      via: import { getDb }
      pattern: "getDb()"
    - from: src/lib/btw.ts
      to: btw_periods table
      via: db.select / db.execute
      pattern: "btw_periods"
    - from: src/lib/btw.ts
      to: splits + accounts JOIN
      via: LIVE_RUBRIEK_SQL constant
      pattern: "COALESCE.*btw_code"
---

<objective>
Maak `src/lib/btw.ts` aan — de volledige BTW data-laag met alle TypeScript-interfaces, pure functies, SQL-constanten en asynchrone DB-functies. Dit is de enige implementatiestap in Wave 1.

Purpose: Levert de logische kern van de BTW-engine. UI-componenten (P2) en de pagina (P3) importeren alles vanuit dit ene bestand.

Output: `src/lib/btw.ts` (volledig geïmplementeerd); `npx vitest run src/lib/btw.test.ts` slaagt groen.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/05-btw-engine/05-CONTEXT.md
@.planning/phases/05-btw-engine/05-RESEARCH.md
@.planning/phases/05-btw-engine/05-VALIDATION.md
@src/lib/db.ts
@src/lib/reports.ts
@src/lib/btw.test.ts
@src-tauri/migrations/001_initial_schema.sql

<interfaces>
<!-- getDb() singleton — elk DB-aanroep gebruikt dit patroon -->
```typescript
import { getDb } from './db'
// Gebruik: const db = await getDb()
// db.select<T[]>(sql, params) — geeft array terug
// db.execute(sql, params)     — geen return value
```

<!-- reports.ts patroon (analog voor btw.ts) -->
```typescript
// Signed convention: positieve amount_cents = debet; negatief = credit
// INCOME/LIABILITY rows zijn credits → total_cents < 0 → ABS() nodig voor display
// ASSET rows zijn debets → total_cents > 0 → direct gebruiken
```

<!-- btw_periods tabel kolommen (uit migration 001) -->
```sql
btw_periods: id, year, quarter, r1a_omzet, r1a_btw, r1b_omzet, r1b_btw,
             r1c_omzet, r1c_btw, r1e_omzet, r5b_voorbelasting, r5d_kor,
             r5e_schatting, r5a_subtotaal, r5c_subtotaal, r5f_totaal,
             status ('draft'|'final'|'submitted'), locked_at, submitted_at, digipoort_ref
UNIQUE INDEX op (year, quarter)
```

<!-- splits.btw_code CHECK constraint (uit migration 001) -->
```sql
CHECK (btw_code IN ('HOOG_VERK_21','LAAG_VERK_9','GEEN_VERK_0','HOOG_INK_21','LAAG_INK_9','GEEN', NULL))
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Interfaces, pure functies en SQL-constanten aanmaken in btw.ts</name>
  <files>src/lib/btw.ts</files>
  <read_first>
    - src/lib/btw.test.ts — LEES alle test-assertions; de implementatie moet précies aan die API voldoen
    - .planning/phases/05-btw-engine/05-RESEARCH.md — sectie 2 (mapRowsToRubrieken code), sectie 7 (getQuarterDateRange, getCurrentQuarter), sectie 8 (getBtwDeadline, getDaysUntilDeadline)
    - src/lib/db.ts — import pad voor getDb
  </read_first>
  <behavior>
    - mapRowsToRubrieken([]): r.r1a_omzet === 0, r.r5c_subtotaal === 0
    - mapRowsToRubrieken([{HOOG_VERK_21, INCOME, -100000}]): r.r1a_omzet === 100000
    - mapRowsToRubrieken([{HOOG_VERK_21, LIABILITY, -21000}, {LAAG_VERK_9, LIABILITY, -9000}]): r.r5a_subtotaal === 30000
    - getQuarterDateRange(2025, 1): {from:'2025-01-01', to:'2025-03-31'}
    - getQuarterDateRange(2025, 4): {from:'2025-10-01', to:'2025-12-31'}
    - getBtwDeadline(2025, 1): Date met getMonth()===3 (april), getDate()===30
    - getBtwDeadline(2025, 4): Date met getFullYear()===2026, getMonth()===0, getDate()===31
    - getKorStatus(1_800_000): null; getKorStatus(1_800_001): 'warning'; getKorStatus(2_000_001): 'exceeded'
  </behavior>
  <action>
    Maak `src/lib/btw.ts` aan. De bestandsstructuur is als volgt (schrijf ALLE secties in één keer):

    **Sectie 1 — Imports:**
    ```typescript
    import { getDb } from './db'
    ```

    **Sectie 2 — Interfaces:**
    ```typescript
    export interface BtwRubrieken {
      r1a_omzet: number;        // eurocenten, absolute waarde
      r1a_btw: number;          // eurocenten, absolute waarde
      r1b_omzet: number;
      r1b_btw: number;
      r1e_omzet: number;        // 0% / vrijgesteld
      r5b_voorbelasting: number; // inkoopBTW (debet, al positief)
      r5a_subtotaal: number;    // r1a_btw + r1b_btw
      r5c_subtotaal: number;    // r5a - r5b; positief = te betalen, negatief = terug te vragen
    }

    export interface BtwPeriodRow {
      id: number;
      year: number;
      quarter: 1 | 2 | 3 | 4;
      r1a_omzet: number | null;
      r1a_btw: number | null;
      r1b_omzet: number | null;
      r1b_btw: number | null;
      r1e_omzet: number | null;
      r5b_voorbelasting: number | null;
      r5a_subtotaal: number | null;
      r5c_subtotaal: number | null;
      status: 'draft' | 'final' | 'submitted';
      locked_at: string | null;
      submitted_at: string | null;
    }

    interface AggRow {
      btw_tag: string;
      account_type: string;
      total_cents: number;
    }
    ```

    **Sectie 3 — Status-hulpobjecten (D-02 + UI-SPEC kleurentabel):**
    ```typescript
    export const statusLabel: Record<string, string> = {
      draft:     'Open',
      final:     'Vergrendeld',
      submitted: 'Ingediend',
    };

    export const statusBadgeClass: Record<string, string> = {
      draft:     'bg-gray-100 text-gray-700',
      final:     'bg-amber-100 text-amber-700',
      submitted: 'bg-green-100 text-green-700',
    };
    ```

    **Sectie 4 — SQL-constanten:**

    LIVE_RUBRIEK_SQL — aggregeert splits op btw_tag en account_type:
    ```typescript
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
      AND COALESCE(s.btw_code, a.btw_code) IN (
          'HOOG_VERK_21', 'LAAG_VERK_9', 'GEEN_VERK_0', 'HOOG_INK_21', 'LAAG_INK_9'
      )
    GROUP BY btw_tag, account_type
    ` as const;

    const KOR_ANNUAL_SQL = `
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
    ` as const;
    ```

    **Sectie 5 — Pure functies:**

    ```typescript
    /** Geeft de ISO-8601 start- en einddatum van een kwartaal. */
    export function getQuarterDateRange(
      year: number, quarter: 1 | 2 | 3 | 4
    ): { from: string; to: string } {
      const startMonth = (quarter - 1) * 3 + 1;
      const endMonth   = quarter * 3;
      const from = `${year}-${String(startMonth).padStart(2, '0')}-01`;
      const lastDay = new Date(year, endMonth, 0).getDate();
      const to = `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { from, to };
    }

    /** Geeft het huidige jaar en kwartaal op basis van de systeemklok. */
    export function getCurrentQuarter(): { year: number; quarter: 1 | 2 | 3 | 4 } {
      const now   = new Date();
      const year  = now.getFullYear();
      const month = now.getMonth() + 1;
      const quarter = Math.ceil(month / 3) as 1 | 2 | 3 | 4;
      return { year, quarter };
    }

    /**
     * Berekent de BTW-aangifte deadline (D-06):
     * Q1 → 30 april, Q2 → 31 juli, Q3 → 31 oktober, Q4 → 31 januari volgend jaar.
     * Techniek: new Date(year, month, 0) geeft de LAATSTE dag van month-1.
     * Verificatie: new Date(2025, 4, 0) = 30 april ✓  new Date(2026, 1, 0) = 31 januari ✓
     */
    export function getBtwDeadline(year: number, quarter: 1 | 2 | 3 | 4): Date {
      const deadlineMonthRaw = quarter * 3 + 1;
      const deadlineYear  = deadlineMonthRaw > 12 ? year + 1 : year;
      const deadlineMonth = deadlineMonthRaw > 12 ? deadlineMonthRaw - 12 : deadlineMonthRaw;
      return new Date(deadlineYear, deadlineMonth, 0);
    }

    /** Geeft het aantal kalenderdagen tot de BTW-aangifte deadline (negatief = verstreken). */
    export function getDaysUntilDeadline(year: number, quarter: 1 | 2 | 3 | 4): number {
      const deadline = getBtwDeadline(year, quarter);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      deadline.setHours(23, 59, 59, 0);
      return Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    }

    /**
     * Mapt SQL-aggregatierijen naar BtwRubrieken (D-08).
     * Sign convention: INCOME/LIABILITY credits → negatief total_cents → ABS()
     *                  ASSET debets → positief total_cents → direct gebruiken
     */
    export function mapRowsToRubrieken(rows: AggRow[]): BtwRubrieken {
      const get = (tag: string, type: string): number =>
        rows.find(r => r.btw_tag === tag && r.account_type === type)?.total_cents ?? 0;

      const r1a_btw    = Math.abs(get('HOOG_VERK_21', 'LIABILITY'));
      const r1a_omzet  = Math.abs(get('HOOG_VERK_21', 'INCOME'));
      const r1b_btw    = Math.abs(get('LAAG_VERK_9',  'LIABILITY'));
      const r1b_omzet  = Math.abs(get('LAAG_VERK_9',  'INCOME'));
      const r1e_omzet  = Math.abs(get('GEEN_VERK_0',  'INCOME'));

      const r5b_voorbelasting =
        get('HOOG_INK_21', 'ASSET') + get('LAAG_INK_9', 'ASSET');

      const r5a_subtotaal = r1a_btw + r1b_btw;
      const r5c_subtotaal = r5a_subtotaal - r5b_voorbelasting;

      return { r1a_omzet, r1a_btw, r1b_omzet, r1b_btw, r1e_omzet,
               r5b_voorbelasting, r5a_subtotaal, r5c_subtotaal };
    }

    /**
     * KOR-drempelstatus (D-05):
     * <= 1_800_000 eurocenten (€18.000) → null (geen banner)
     * 1_800_001 – 2_000_000 eurocenten  → 'warning' (oranje)
     * > 2_000_000 eurocenten (>€20.000) → 'exceeded' (rood)
     */
    export function getKorStatus(omzetCents: number): null | 'warning' | 'exceeded' {
      if (omzetCents <= 1_800_000) return null;
      if (omzetCents <= 2_000_000) return 'warning';
      return 'exceeded';
    }
    ```

    Verifieer na het schrijven van sectie 1–5:
  </action>
  <verify>
    <automated>npx vitest run src/lib/btw.test.ts --reporter=dot 2>&1 | tail -10</automated>
    Verwacht: ALLE tests SLAGEN. Als tests falen, pas de implementatie aan — de tests zijn leidend (TDD).
  </verify>
  <acceptance_criteria>
    - `src/lib/btw.ts` bestaat
    - `grep -c "export function getQuarterDateRange" src/lib/btw.ts` geeft 1
    - `grep -c "export function getBtwDeadline" src/lib/btw.ts` geeft 1
    - `grep -c "export function getKorStatus" src/lib/btw.ts` geeft 1
    - `grep -c "export function mapRowsToRubrieken" src/lib/btw.ts` geeft 1
    - `grep -c "export const statusLabel" src/lib/btw.ts` geeft 1
    - `npx vitest run src/lib/btw.test.ts --reporter=dot` eindigt met 0 failures
  </acceptance_criteria>
  <done>Pure functies, interfaces en SQL-constanten aangemaakt; alle btw.test.ts assertions groen.</done>
</task>

<task type="auto">
  <name>Task 2: Asynchrone DB-functies toevoegen aan btw.ts</name>
  <files>src/lib/btw.ts</files>
  <read_first>
    - src/lib/btw.ts — het bestand dat Task 1 heeft aangemaakt (zodat Task 2 eronder kan toevoegen)
    - .planning/phases/05-btw-engine/05-RESEARCH.md — secties 3 (lockBtwPeriod SQL), 4 (submitBtwPeriod SQL), 5 (ensureBtwPeriod/getBtwPeriod), 6 (getKorOmzetAnnual)
    - src/lib/db.ts — bevestig import pad
  </read_first>
  <action>
    VOEG onderaan `src/lib/btw.ts` (na de pure functies) de volgende asynchrone DB-functies toe.
    Wijzig NIETS aan de bestaande code — dit is een append-only operatie.

    **DB-functies toevoegen:**

    ```typescript
    // ─────────────────────────────────────────────────────────────────────────
    // DB-functies — vereisen Tauri runtime; niet unit-testbaar via Vitest
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Berekent rubrieken live vanuit splits voor een draft-kwartaal (D-01).
     * Gebruik NIET voor final/submitted periodes — lees dan uit btw_periods kolommen.
     */
    export async function calcRubriekenLive(
      year: number, quarter: 1 | 2 | 3 | 4
    ): Promise<BtwRubrieken> {
      const { from, to } = getQuarterDateRange(year, quarter);
      const db = await getDb();
      const rows = await db.select<AggRow[]>(LIVE_RUBRIEK_SQL, [from, to]);
      return mapRowsToRubrieken(rows);
    }

    /**
     * Maakt een btw_periods rij aan als die nog niet bestaat (D-04).
     * INSERT OR IGNORE is veilig dankzij UNIQUE INDEX op (year, quarter).
     */
    export async function ensureBtwPeriod(
      year: number, quarter: 1 | 2 | 3 | 4
    ): Promise<void> {
      const db = await getDb();
      await db.execute(
        `INSERT OR IGNORE INTO btw_periods (year, quarter) VALUES ($1, $2)`,
        [year, quarter]
      );
    }

    /** Haalt de btw_periods rij op voor een specifiek kwartaal. */
    export async function getBtwPeriod(
      year: number, quarter: 1 | 2 | 3 | 4
    ): Promise<BtwPeriodRow | null> {
      const db = await getDb();
      const rows = await db.select<BtwPeriodRow[]>(
        `SELECT * FROM btw_periods WHERE year = $1 AND quarter = $2`,
        [year, quarter]
      );
      return rows[0] ?? null;
    }

    /**
     * Vergrendelt een draft-kwartaal (D-01, D-10):
     * 1. Voert live SQL één laatste keer uit
     * 2. Schrijft alle rubriekkolommen + locked_at, zet status = 'final'
     * WHERE status = 'draft' beschermt tegen dubbel-vergrendelen.
     */
    export async function lockBtwPeriod(
      year: number, quarter: 1 | 2 | 3 | 4
    ): Promise<void> {
      const { from, to } = getQuarterDateRange(year, quarter);
      const db = await getDb();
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
    }

    /**
     * Markeert een vergrendeld kwartaal als ingediend (D-10).
     * WHERE status = 'final' beschermt: draft-periodes kunnen niet direct ingediend worden.
     */
    export async function submitBtwPeriod(
      year: number, quarter: 1 | 2 | 3 | 4
    ): Promise<void> {
      const db = await getDb();
      await db.execute(
        `UPDATE btw_periods
           SET status = 'submitted', submitted_at = datetime('now')
         WHERE year = $1 AND quarter = $2 AND status = 'final'`,
        [year, quarter]
      );
    }

    /**
     * Berekent de jaarlijkse KOR-omzet live vanuit splits (D-05).
     * Omzet = HOOG_VERK_21 + LAAG_VERK_9 op INCOME-rekeningen, heel kalenderjaar.
     * Wordt altijd live berekend (niet uit btw_periods) voor actuele KOR-indicatie.
     */
    export async function getKorOmzetAnnual(year: number): Promise<number> {
      const db = await getDb();
      const rows = await db.select<{ annual_omzet_cents: number }[]>(
        KOR_ANNUAL_SQL,
        [`${year}-01-01`, `${year}-12-31`]
      );
      return rows[0]?.annual_omzet_cents ?? 0;
    }
    ```

    Verifieer na het toevoegen dat de bestaande tests nog steeds slagen (append mag niets breken):
  </action>
  <verify>
    <automated>npx vitest run src/lib/btw.test.ts --reporter=dot 2>&1 | tail -5</automated>
    Verwacht: 0 failures (bestaande pure functie tests blijven groen)

    <automated>npm run build 2>&1 | tail -5</automated>
    Verwacht: geen TypeScript-fouten
  </verify>
  <acceptance_criteria>
    - `grep -c "export async function calcRubriekenLive" src/lib/btw.ts` geeft 1
    - `grep -c "export async function lockBtwPeriod" src/lib/btw.ts` geeft 1
    - `grep -c "export async function getKorOmzetAnnual" src/lib/btw.ts` geeft 1
    - `grep -c "WHERE status = 'draft'" src/lib/btw.ts` geeft >= 1 (guard aanwezig in lockBtwPeriod)
    - `grep -c "WHERE status = 'final'" src/lib/btw.ts` geeft >= 1 (guard aanwezig in submitBtwPeriod)
    - `npx vitest run src/lib/btw.test.ts --reporter=dot` geeft 0 failures
    - `npm run build` geeft geen TypeScript-fouten
  </acceptance_criteria>
  <done>Volledige btw.ts aangemaakt met alle interfaces, pure functies, SQL-constanten en DB-functies; btw.test.ts volledig groen (GREEN stage).</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| TypeScript → SQLite (via getDb) | Parameterized queries — geen string-concatenatie |
| UI → lockBtwPeriod | WHERE status='draft' guard — dubbel vergrendelen onmogelijk |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-05-P1-01 | Tampering | lockBtwPeriod | mitigate | `WHERE year=$9 AND quarter=$10 AND status='draft'` — DB weigert update als al vergrendeld; 0 affected rows = silent ignore (correct) |
| T-05-P1-02 | Tampering | submitBtwPeriod | mitigate | `WHERE status='final'` — draft-periodes kunnen niet direct ingediend worden |
| T-05-P1-03 | Information Disclosure | BtwPeriodRow | accept | Lokale SQLite DB; single-user desktop app; geen netwerkcommunicatie |
| T-05-P1-04 | Denial of Service | LIVE_RUBRIEK_SQL | accept | Lokale query op eigen data; geen externe input in SQL (parameterized) |
</threat_model>

<verification>
Na voltooiing van beide taken:

```bash
npx vitest run src/lib/btw.test.ts --reporter=dot
```
Verwacht: alle tests SLAGEN (GREEN)

```bash
npm run build 2>&1 | tail -5
```
Verwacht: geen TypeScript-fouten

```bash
grep -c "export" src/lib/btw.ts
```
Verwacht: >= 14 (interfaces + statusLabel + statusBadgeClass + 7 pure functies + 6 DB-functies)
</verification>

<success_criteria>
- `src/lib/btw.ts` bestaat met alle exports zoals gespecificeerd in must_haves.artifacts
- `npx vitest run src/lib/btw.test.ts` geeft 0 failures
- `npm run build` geeft geen TypeScript-fouten
- lockBtwPeriod bevat WHERE status='draft' guard
- submitBtwPeriod bevat WHERE status='final' guard
- statusBadgeClass gebruikt UI-SPEC kleuren: draft→gray, final→amber, submitted→green
</success_criteria>

<output>
Na voltooiing, maak `.planning/phases/05-btw-engine/05-P1-SUMMARY.md` aan.
</output>
