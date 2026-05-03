---
phase: 05-btw-engine
plan: P0
type: execute
wave: 0
depends_on: []
files_modified:
  - package.json
  - vitest.config.ts
  - src-tauri/migrations/004_btw_income_account_codes.sql
  - src-tauri/src/db.rs
  - src/lib/btw.test.ts
  - src/components/btw/KorIndicator.test.tsx
autonomous: true
requirements:
  - BTW-01

must_haves:
  truths:
    - "`npx vitest run` executes without 'vitest not found' error and exits with failure (RED — btw.ts does not exist yet)"
    - "Migration 004 SQL file exists with UPDATE statements for accounts 5000, 5010, 5100, 5110 btw_code"
    - "`src-tauri/src/db.rs` has a version 4 Migration entry pointing to 004_btw_income_account_codes.sql"
    - "btw.test.ts contains 8+ failing test assertions covering mapRowsToRubrieken, getQuarterDateRange, getBtwDeadline, getDaysUntilDeadline, getKorStatus"
    - "KorIndicator.test.tsx contains a describe block with 3 threshold test stubs for getKorStatus"
  artifacts:
    - path: vitest.config.ts
      provides: Vitest configuration with node environment and @ path alias
      contains: defineConfig
    - path: src-tauri/migrations/004_btw_income_account_codes.sql
      provides: UPDATE statements for income account btw_code
      contains: UPDATE accounts SET btw_code
    - path: src-tauri/src/db.rs
      provides: Migration vector with version 4 entry
      contains: "004_btw_income_account_codes"
    - path: src/lib/btw.test.ts
      provides: Failing RED tests for btw.ts pure functions
      contains: mapRowsToRubrieken
    - path: src/components/btw/KorIndicator.test.tsx
      provides: Failing RED tests for KOR threshold logic
      contains: getKorStatus
  key_links:
    - from: src/lib/btw.test.ts
      to: src/lib/btw.ts
      via: import { mapRowsToRubrieken, ... } from './btw'
      pattern: "from './btw'"
    - from: src-tauri/src/db.rs
      to: src-tauri/migrations/004_btw_income_account_codes.sql
      via: include_str!
      pattern: "004_btw_income_account_codes"
---

<objective>
Install test infrastructure (Vitest), create migration 004 that sets btw_code on income accounts, and write RED failing test stubs that P1 will make green.

Purpose: Enables test-driven development for the BTW data layer. Migration 004 is required for the live rubriek SQL to retrieve correct omzet amounts (without it, income accounts have btw_code = NULL and the aggregation returns zeros).

Output: Vitest installed and configured, migration 004 created and registered, failing test stubs written.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/phases/05-btw-engine/05-CONTEXT.md
@.planning/phases/05-btw-engine/05-RESEARCH.md
@.planning/phases/05-btw-engine/05-VALIDATION.md
@src-tauri/src/db.rs
@src-tauri/migrations/003_seed_rekeningschema.sql
@vite.config.ts

<interfaces>
<!-- Existing migration pattern in src-tauri/src/db.rs -->
```rust
use tauri_plugin_sql::{Migration, MigrationKind};

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_schema_v1",
            sql: include_str!("../migrations/001_initial_schema.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "ledger_core_columns",
            sql: include_str!("../migrations/002_ledger_core.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "seed_rekeningschema",
            sql: include_str!("../migrations/003_seed_rekeningschema.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
```

<!-- accounts.btw_code CHECK constraint (from migration 002) — ALLEEN deze waarden toegestaan -->
```sql
CHECK (btw_code IN ('HOOG_INK_21','LAAG_INK_9','HOOG_VERK_21','LAAG_VERK_9') OR btw_code IS NULL)
```
<!-- GEEN_VERK_0 is NIET toegestaan op accounts.btw_code — alleen op splits.btw_code -->

<!-- Seed data relevant for migration 004 (from migration 003) -->
('5000', 'Omzet dienstverlening 21%', 'INCOME', 0, NULL)  -- moet HOOG_VERK_21 worden
('5010', 'Omzet dienstverlening 9%',  'INCOME', 0, NULL)  -- moet LAAG_VERK_9 worden
('5020', 'Omzet dienstverlening 0%',  'INCOME', 0, NULL)  -- NIET updaten (GEEN_VERK_0 niet toegestaan)
('5100', 'Omzet goederenverkoop 21%', 'INCOME', 0, NULL)  -- moet HOOG_VERK_21 worden
('5110', 'Omzet goederenverkoop 9%',  'INCOME', 0, NULL)  -- moet LAAG_VERK_9 worden
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Vitest installeren en vitest.config.ts aanmaken</name>
  <files>package.json, vitest.config.ts</files>
  <read_first>
    - vite.config.ts — kopieer het resolve.alias patroon (@ → ./src)
    - package.json — verifieer dat vitest nog niet aanwezig is
  </read_first>
  <action>
    Voer uit: `npm install -D vitest @vitest/ui`

    Maak `vitest.config.ts` aan in de projectroot (naast vite.config.ts) met exacte inhoud:

    ```typescript
    import { defineConfig } from 'vitest/config'
    import path from 'path'

    export default defineConfig({
      test: {
        environment: 'node',
        globals: true,
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'),
        },
      },
    })
    ```

    Toelichting op keuzes:
    - `environment: 'node'` — alle testbare BTW-functies zijn pure TS zonder DOM
    - `globals: true` — zodat describe/it/expect beschikbaar zijn zonder import
    - `@tauri-apps/plugin-sql` is NIET mockbaar in Vitest (geen Tauri runtime); DB-functies worden NIET getest via unit tests (zie VALIDATION.md manual-only sectie)
    - `plugins: [react()]` is NIET nodig want we testen geen React-componenten in Phase 5 unit tests
  </action>
  <verify>
    <automated>npx vitest run --reporter=dot 2>&1 | head -5</automated>
    Verwacht: "No test files found" of een import-fout (niet "vitest: command not found")
  </verify>
  <acceptance_criteria>
    - `vitest.config.ts` bestaat op projectroot niveau
    - `package.json` devDependencies bevat `"vitest"` en `"@vitest/ui"`
    - `grep -c "defineConfig" vitest.config.ts` geeft 1
    - `grep -c "environment.*node" vitest.config.ts` geeft 1
  </acceptance_criteria>
  <done>Vitest geïnstalleerd; vitest.config.ts aanwezig met node environment en @ alias.</done>
</task>

<task type="auto">
  <name>Task 2: Migration 004 aanmaken en registreren in db.rs</name>
  <files>src-tauri/migrations/004_btw_income_account_codes.sql, src-tauri/src/db.rs</files>
  <read_first>
    - src-tauri/src/db.rs — zie het patroon voor Migration struct (version, description, sql, kind)
    - src-tauri/migrations/002_ledger_core.sql — verifieer de btw_code CHECK constraint opnieuw
    - src-tauri/migrations/003_seed_rekeningschema.sql — verifieer welke accounts code 5000/5010/5100/5110 hebben
  </read_first>
  <action>
    Stap A: Maak `src-tauri/migrations/004_btw_income_account_codes.sql` aan met exacte inhoud:

    ```sql
    -- Migration 004: Stel btw_code in op omzetrekeningen zodat splits COALESCE(s.btw_code, a.btw_code)
    -- correct werkt voor rubriekaggregatie in Phase 5.
    --
    -- De CHECK constraint op accounts.btw_code staat alleen toe:
    --   'HOOG_INK_21', 'LAAG_INK_9', 'HOOG_VERK_21', 'LAAG_VERK_9' (of NULL)
    -- GEEN_VERK_0 is NIET toegestaan op accountniveau; splits voor 0%-omzet
    -- moeten expliciet btw_code = 'GEEN_VERK_0' krijgen bij invoer.
    --
    -- AND btw_code IS NULL maakt de migratie idempotent:
    -- al getagde rekeningen worden niet overschreven.

    UPDATE accounts SET btw_code = 'HOOG_VERK_21'
      WHERE code IN ('5000', '5100') AND btw_code IS NULL;

    UPDATE accounts SET btw_code = 'LAAG_VERK_9'
      WHERE code IN ('5010', '5110') AND btw_code IS NULL;
    ```

    Stap B: Bewerk `src-tauri/src/db.rs` — voeg Migration versie 4 toe ONDERAAN de vec![] vóór de afsluitende `]`:

    ```rust
        Migration {
            version: 4,
            description: "btw_income_account_codes",
            sql: include_str!("../migrations/004_btw_income_account_codes.sql"),
            kind: MigrationKind::Up,
        },
    ```

    Let op: de vector MOET alle migraties bevatten in oplopende versienummervolgorde (1, 2, 3, 4).
    Verwijder NIETS uit de bestaande vector.
  </action>
  <verify>
    <automated>grep -c "004_btw_income_account_codes" src-tauri/src/db.rs</automated>
    Verwacht: 1

    <automated>grep -c "HOOG_VERK_21" src-tauri/migrations/004_btw_income_account_codes.sql</automated>
    Verwacht: 1
  </verify>
  <acceptance_criteria>
    - `src-tauri/migrations/004_btw_income_account_codes.sql` bestaat
    - `grep "version: 4" src-tauri/src/db.rs` geeft resultaat
    - `grep "btw_income_account_codes" src-tauri/src/db.rs` geeft resultaat
    - SQL bevat `AND btw_code IS NULL` (idempotentie-guard)
    - SQL bevat GEEN update voor code '5020' (GEEN_VERK_0 verboden op accounts)
  </acceptance_criteria>
  <done>Migration 004 aangemaakt en geregistreerd; btw_code wordt gezet op 5000/5010/5100/5110 bij app-start.</done>
</task>

<task type="auto">
  <name>Task 3: Falende test-stubs aanmaken (RED fase)</name>
  <files>src/lib/btw.test.ts, src/components/btw/KorIndicator.test.tsx</files>
  <read_first>
    - .planning/phases/05-btw-engine/05-RESEARCH.md — secties 2, 7, 8 (mapRowsToRubrieken, getQuarterDateRange, getBtwDeadline)
    - .planning/phases/05-btw-engine/05-VALIDATION.md — Per-Task Verification Map
  </read_first>
  <action>
    Maak eerst de map aan: `src/components/btw/` (als die nog niet bestaat).

    Stap A: Maak `src/lib/btw.test.ts` aan met exacte inhoud:

    ```typescript
    // src/lib/btw.test.ts
    // RED: These tests fail until P1 creates src/lib/btw.ts
    // Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
    import { describe, it, expect } from 'vitest'
    import {
      mapRowsToRubrieken,
      getQuarterDateRange,
      getBtwDeadline,
      getDaysUntilDeadline,
      getKorStatus,
      getCurrentQuarter,
    } from './btw'

    describe('mapRowsToRubrieken', () => {
      it('zet HOOG_VERK_21 INCOME om naar r1a_omzet (ABS van negatief creditbedrag)', () => {
        const rows = [
          { btw_tag: 'HOOG_VERK_21', account_type: 'INCOME', total_cents: -100000 },
        ]
        const r = mapRowsToRubrieken(rows)
        expect(r.r1a_omzet).toBe(100000)
        expect(r.r1a_btw).toBe(0)
      })

      it('zet HOOG_VERK_21 LIABILITY om naar r1a_btw (ABS van negatief creditbedrag)', () => {
        const rows = [
          { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
        ]
        const r = mapRowsToRubrieken(rows)
        expect(r.r1a_btw).toBe(21000)
        expect(r.r1a_omzet).toBe(0)
      })

      it('berekent r5a_subtotaal als som van r1a_btw + r1b_btw', () => {
        const rows = [
          { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
          { btw_tag: 'LAAG_VERK_9',  account_type: 'LIABILITY', total_cents: -9000  },
        ]
        const r = mapRowsToRubrieken(rows)
        expect(r.r5a_subtotaal).toBe(30000)
      })

      it('berekent r5c_subtotaal als r5a - r5b (positief = te betalen)', () => {
        const rows = [
          { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
          { btw_tag: 'HOOG_INK_21',  account_type: 'ASSET',      total_cents:  5000  },
        ]
        const r = mapRowsToRubrieken(rows)
        expect(r.r5b_voorbelasting).toBe(5000)
        expect(r.r5c_subtotaal).toBe(16000) // 21000 - 5000
      })

      it('geeft r5c_subtotaal negatief wanneer voorbelasting groter is (terug te vragen)', () => {
        const rows = [
          { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -5000  },
          { btw_tag: 'HOOG_INK_21',  account_type: 'ASSET',      total_cents:  20000 },
        ]
        const r = mapRowsToRubrieken(rows)
        expect(r.r5c_subtotaal).toBe(-15000)
      })

      it('geeft alle nullen bij lege rows', () => {
        const r = mapRowsToRubrieken([])
        expect(r.r1a_omzet).toBe(0)
        expect(r.r1a_btw).toBe(0)
        expect(r.r5a_subtotaal).toBe(0)
        expect(r.r5c_subtotaal).toBe(0)
      })
    })

    describe('getQuarterDateRange', () => {
      it('Q1 2025 → 2025-01-01 tot 2025-03-31', () => {
        const { from, to } = getQuarterDateRange(2025, 1)
        expect(from).toBe('2025-01-01')
        expect(to).toBe('2025-03-31')
      })

      it('Q2 2025 → 2025-04-01 tot 2025-06-30', () => {
        const { from, to } = getQuarterDateRange(2025, 2)
        expect(from).toBe('2025-04-01')
        expect(to).toBe('2025-06-30')
      })

      it('Q4 2025 → 2025-10-01 tot 2025-12-31', () => {
        const { from, to } = getQuarterDateRange(2025, 4)
        expect(from).toBe('2025-10-01')
        expect(to).toBe('2025-12-31')
      })
    })

    describe('getBtwDeadline', () => {
      it('Q1 deadline = 30 april', () => {
        const d = getBtwDeadline(2025, 1)
        expect(d.getFullYear()).toBe(2025)
        expect(d.getMonth()).toBe(3) // 0-gebaseerd: april = 3
        expect(d.getDate()).toBe(30)
      })

      it('Q4 deadline = 31 januari volgend jaar', () => {
        const d = getBtwDeadline(2025, 4)
        expect(d.getFullYear()).toBe(2026)
        expect(d.getMonth()).toBe(0) // januari = 0
        expect(d.getDate()).toBe(31)
      })
    })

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

      it('geeft "exceeded" bij omzet > 2_000_000 eurocenten (>€20.000)', () => {
        expect(getKorStatus(2_000_001)).toBe('exceeded')
        expect(getKorStatus(5_000_000)).toBe('exceeded')
      })
    })

    describe('getCurrentQuarter', () => {
      it('geeft een object met year (getal) en quarter (1-4)', () => {
        const { year, quarter } = getCurrentQuarter()
        expect(typeof year).toBe('number')
        expect([1, 2, 3, 4]).toContain(quarter)
        expect(year).toBeGreaterThan(2020)
      })
    })
    ```

    Stap B: Maak `src/components/btw/KorIndicator.test.tsx` aan met exacte inhoud:

    ```typescript
    // src/components/btw/KorIndicator.test.tsx
    // RED: These tests fail until P1 creates src/lib/btw.ts
    // Tests verifiëren getKorStatus drempelwaarden (€18K / €20K, D-05).
    // React component rendering wordt handmatig geverifieerd (zie VALIDATION.md).
    import { describe, it, expect } from 'vitest'
    import { getKorStatus } from '../../lib/btw'

    describe('KorIndicator drempelwaarden (D-05)', () => {
      it('onder €18.000 (1_800_000 cent) → geen banner (null)', () => {
        expect(getKorStatus(1_799_999)).toBeNull()
      })

      it('tussen €18.001 en €20.000 → oranje waarschuwing (warning)', () => {
        expect(getKorStatus(1_900_000)).toBe('warning')
      })

      it('boven €20.000 (2_000_001 cent) → rood banner (exceeded)', () => {
        expect(getKorStatus(2_000_001)).toBe('exceeded')
      })
    })
    ```

    Verifieer dat de stubs daadwerkelijk FALEN (RED stage) — dat is het doel:
  </action>
  <verify>
    <automated>npx vitest run src/lib/btw.test.ts --reporter=dot 2>&1 | tail -5</automated>
    Verwacht: fout wegens ontbrekende module './btw' (dit IS correct — RED stage)

    <automated>ls src/components/btw/KorIndicator.test.tsx</automated>
    Verwacht: bestand bestaat
  </verify>
  <acceptance_criteria>
    - `src/lib/btw.test.ts` bestaat
    - `src/components/btw/KorIndicator.test.tsx` bestaat
    - `grep -c "mapRowsToRubrieken" src/lib/btw.test.ts` geeft >= 3
    - `grep -c "getKorStatus" src/lib/btw.test.ts` geeft >= 3
    - `grep -c "getBtwDeadline" src/lib/btw.test.ts` geeft >= 2
    - `grep -c "getKorStatus" src/components/btw/KorIndicator.test.tsx` geeft >= 3
    - Test run eindigt met fout (module niet gevonden) — NIET met "all tests passed"
  </acceptance_criteria>
  <done>Testbestanden aangemaakt; btw.test.ts bevat 14+ assertions die falen omdat btw.ts nog niet bestaat (RED). P1 maakt ze groen.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Migration SQL → SQLite | UPDATE statements schrijven naar lokale DB zonder netwerk |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-05-P0-01 | Tampering | 004 migration SQL | accept | AND btw_code IS NULL guard maakt de migratie idempotent; meerdere runs zijn veilig |
| T-05-P0-02 | Tampering | accounts.btw_code | mitigate | CHECK constraint op accounts.btw_code (migration 002) weigert ongeldige waarden op DB-laag |
</threat_model>

<verification>
Na alle taken:

```bash
npx vitest run --reporter=dot 2>&1 | tail -10
```
Verwacht: tests FALEN wegens ontbrekende btw.ts (dit is correct — P0 is slechts de RED-fase).

```bash
grep -c "version: 4" src-tauri/src/db.rs
```
Verwacht: 1

```bash
ls src-tauri/migrations/004_btw_income_account_codes.sql src/lib/btw.test.ts src/components/btw/KorIndicator.test.tsx vitest.config.ts
```
Verwacht: alle 4 bestanden gevonden.
</verification>

<success_criteria>
- Vitest geïnstalleerd en geconfigureerd (node environment, @ alias)
- Migration 004 aangemaakt en geregistreerd in db.rs (version 4, idempotent)
- btw.test.ts bevat 14+ failing assertions voor mapRowsToRubrieken, getQuarterDateRange, getBtwDeadline, getKorStatus
- KorIndicator.test.tsx bevat 3 threshold-tests voor getKorStatus
- Alle tests FALEN (RED — dit is de verwachte eindtoestand van P0)
</success_criteria>

<output>
Na voltooiing, maak `.planning/phases/05-btw-engine/05-P0-SUMMARY.md` aan.
</output>
