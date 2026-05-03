---
phase: 05-btw-engine
plan: P2
type: execute
wave: 2
depends_on:
  - 05-P1-PLAN.md
files_modified:
  - src/components/btw/PeriodSelector.tsx
  - src/components/btw/KorIndicator.tsx
  - src/components/btw/AangifteForm.tsx
autonomous: true
requirements:
  - BTW-03
  - BTW-04

must_haves:
  truths:
    - "PeriodSelector toont 'Q{n} {year}' label en de ‹ ›-knoppen; next is disabled bij huidig kwartaal"
    - "KorIndicator rendert null onder €18K, oranje banner tussen €18K–€20K, rood banner boven €20K"
    - "AangifteForm toont alle OB-aangifte rubrieken in de officiële volgorde met formatCents() bedragen"
    - "AangifteForm r5c-label wisselt dynamisch tussen 'Te betalen' (positief) en 'Terug te vragen' (negatief)"
    - "AangifteForm toont 'Vergrendelen'-knop only bij status=draft, 'Markeer als Ingediend'-knop only bij status=final"
    - "KorIndicator.test.tsx slaagt groen"
    - "npm run build slaagt zonder TypeScript-fouten"
  artifacts:
    - path: src/components/btw/PeriodSelector.tsx
      provides: Kwartaalnavigatie component met ‹ ›-knoppen en disabled-logica
      exports: [PeriodSelector]
    - path: src/components/btw/KorIndicator.tsx
      provides: KOR-drempel banner component (null | oranje | rood)
      exports: [KorIndicator]
    - path: src/components/btw/AangifteForm.tsx
      provides: Read-only OB-aangifte tabel met alle rubrieken en actieknoppen
      exports: [AangifteForm]
  key_links:
    - from: src/components/btw/AangifteForm.tsx
      to: src/lib/format.ts
      via: import { formatCents }
      pattern: "formatCents"
    - from: src/components/btw/KorIndicator.tsx
      to: src/lib/format.ts
      via: import { formatCents }
      pattern: "formatCents"
    - from: src/components/btw/PeriodSelector.tsx
      to: src/lib/btw.ts
      via: import { getCurrentQuarter }
      pattern: "getCurrentQuarter"
---

<objective>
Maak de drie herbruikbare BTW-UI-componenten aan: PeriodSelector (kwartaalnavigatie), KorIndicator (KOR-drempel banner) en AangifteForm (OB-aangifte tabel met actieknoppen).

Purpose: Levert alle UI-bouwblokken die BtwPage (P3) samenvoegt. Elke component is zelfstandig testbaar via build-verificatie.

Output: Drie `.tsx`-bestanden in `src/components/btw/`; `npm run build` slaagt; KorIndicator.test.tsx groen.
</objective>

<execution_context>
@.github/get-shit-done/workflows/execute-plan.md
@.github/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/05-btw-engine/05-UI-SPEC.md
@.planning/phases/05-btw-engine/05-CONTEXT.md
@src/lib/btw.ts
@src/lib/format.ts
@src/components/btw/KorIndicator.test.tsx

<interfaces>
<!-- Geëxporteerde types uit src/lib/btw.ts (aangemaakt in P1) -->
```typescript
export interface BtwRubrieken {
  r1a_omzet: number; r1a_btw: number;
  r1b_omzet: number; r1b_btw: number;
  r1e_omzet: number;
  r5b_voorbelasting: number;
  r5a_subtotaal: number;
  r5c_subtotaal: number;  // positief = te betalen, negatief = terug te vragen
}

export function getCurrentQuarter(): { year: number; quarter: 1 | 2 | 3 | 4 }
export function getKorStatus(omzetCents: number): null | 'warning' | 'exceeded'
```

<!-- formatCents uit src/lib/format.ts -->
```typescript
export function formatCents(cents: number): string
// Voorbeeld: formatCents(121000) → "€ 1.210,00"
// REGEL: Alle geldbedragen in BTW-UI via formatCents() — nooit raw cents
```

<!-- UI-SPEC Tailwind klassen (Design System) -->
Dominant bg: bg-gray-50 / bg-white
Section header: bg-gray-100
KOR oranje: border-orange-200 bg-orange-50 text-orange-800
KOR rood: border-red-200 bg-red-50 text-red-800
Knop primair: px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700
r5c negatief (terug te vragen): text-green-700
Deadline rood (≤7 dagen): text-red-600
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: PeriodSelector.tsx en KorIndicator.tsx aanmaken</name>
  <files>src/components/btw/PeriodSelector.tsx, src/components/btw/KorIndicator.tsx</files>
  <read_first>
    - .planning/phases/05-btw-engine/05-UI-SPEC.md — sectie "PeriodSelector.tsx" (props, navigatieregels, layout) en sectie "KorIndicator.tsx" (drempels, oranje/rood banners)
    - src/lib/btw.ts — getCurrentQuarter, getKorStatus signaturen
    - src/lib/format.ts — formatCents signatuur
    - src/components/btw/KorIndicator.test.tsx — assertions die de component moet slagen
  </read_first>
  <action>
    **Stap A: `src/components/btw/PeriodSelector.tsx`**

    ```tsx
    // src/components/btw/PeriodSelector.tsx
    // Kwartaalnavigatie: ‹ Q1 2025 › met disabled-logica (D-09).
    import { getCurrentQuarter } from '../../lib/btw'

    interface PeriodSelectorProps {
      year: number
      quarter: 1 | 2 | 3 | 4
      onChange: (year: number, quarter: 1 | 2 | 3 | 4) => void
    }

    export function PeriodSelector({ year, quarter, onChange }: PeriodSelectorProps) {
      const cur = getCurrentQuarter()

      // Navigeer naar vorig kwartaal (wraps Q1 → Q4 vorig jaar)
      function handlePrev() {
        if (quarter === 1) {
          onChange(year - 1, 4)
        } else {
          onChange(year, (quarter - 1) as 1 | 2 | 3 | 4)
        }
      }

      // Navigeer naar volgend kwartaal (wraps Q4 → Q1 volgend jaar)
      function handleNext() {
        if (quarter === 4) {
          onChange(year + 1, 1)
        } else {
          onChange(year, (quarter + 1) as 1 | 2 | 3 | 4)
        }
      }

      // Next is disabled als we al op het huidige kwartaal (of toekomst) zitten (D-09)
      const isAtCurrentOrFuture =
        year > cur.year || (year === cur.year && quarter >= cur.quarter)

      return (
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrev}
            className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-40"
            aria-label="Vorig kwartaal"
          >
            ‹
          </button>
          <span className="text-sm font-medium text-gray-900 w-20 text-center">
            Q{quarter} {year}
          </span>
          <button
            onClick={handleNext}
            disabled={isAtCurrentOrFuture}
            className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-40"
            aria-label="Volgend kwartaal"
          >
            ›
          </button>
        </div>
      )
    }
    ```

    **Stap B: `src/components/btw/KorIndicator.tsx`**

    Drempels in eurocenten (D-05):
    - <= 1_800_000 → null (geen banner)
    - 1_800_001 – 2_000_000 → oranje
    - > 2_000_000 → rood

    ```tsx
    // src/components/btw/KorIndicator.tsx
    // KOR-drempel indicator (D-05): toont oranje of rood banner; null bij lage omzet.
    import { formatCents } from '../../lib/format'
    import { getKorStatus } from '../../lib/btw'

    interface KorIndicatorProps {
      annualOmzet: number  // eurocenten, absolute waarde
    }

    export function KorIndicator({ annualOmzet }: KorIndicatorProps) {
      const status = getKorStatus(annualOmzet)

      if (status === null) return null

      if (status === 'warning') {
        return (
          <div className="mb-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 flex items-start gap-3">
            <span className="text-orange-500 text-base mt-0.5">⚠</span>
            <div>
              <p className="text-sm font-medium text-orange-800">Bijna KOR-drempel bereikt</p>
              <p className="text-sm text-orange-700">
                Jaarlijkse omzet: {formatCents(annualOmzet)}. Bij overschrijding van €20.000 vervalt de KOR-vrijstelling.
              </p>
            </div>
          </div>
        )
      }

      // status === 'exceeded'
      return (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3">
          <span className="text-red-500 text-base mt-0.5">⚠</span>
          <div>
            <p className="text-sm font-medium text-red-800">KOR-drempel overschreden</p>
            <p className="text-sm text-red-700">
              Jaarlijkse omzet: {formatCents(annualOmzet)} — boven €20.000. Controleer of de KOR-vrijstelling nog van toepassing is.
            </p>
          </div>
        </div>
      )
    }
    ```
  </action>
  <verify>
    <automated>npx vitest run src/components/btw/KorIndicator.test.tsx --reporter=dot 2>&1 | tail -5</automated>
    Verwacht: alle 3 tests SLAGEN (GREEN — getKorStatus is geïmporteerd vanuit btw.ts)

    <automated>npm run build 2>&1 | tail -5</automated>
    Verwacht: geen fouten (of alleen ongebruikte import waarschuwingen van Vite — geen errors)
  </verify>
  <acceptance_criteria>
    - `src/components/btw/PeriodSelector.tsx` bestaat
    - `src/components/btw/KorIndicator.tsx` bestaat
    - `grep -c "export function PeriodSelector" src/components/btw/PeriodSelector.tsx` geeft 1
    - `grep -c "export function KorIndicator" src/components/btw/KorIndicator.tsx` geeft 1
    - `grep -c "getCurrentQuarter" src/components/btw/PeriodSelector.tsx` geeft >= 1
    - `grep -c "getKorStatus" src/components/btw/KorIndicator.tsx` geeft >= 1
    - `grep -c "formatCents" src/components/btw/KorIndicator.tsx` geeft >= 1
    - `grep -c "isAtCurrentOrFuture" src/components/btw/PeriodSelector.tsx` geeft >= 1 (next-disabled logica)
    - `grep -c "border-orange-200" src/components/btw/KorIndicator.tsx` geeft 1 (oranje banner)
    - `grep -c "border-red-200" src/components/btw/KorIndicator.tsx` geeft 1 (rood banner)
    - KorIndicator.test.tsx: 0 failures
  </acceptance_criteria>
  <done>PeriodSelector en KorIndicator aangemaakt; KOR-tests groen; build slaagt.</done>
</task>

<task type="auto">
  <name>Task 2: AangifteForm.tsx aanmaken (OB-aangifte tabel + actieknoppen)</name>
  <files>src/components/btw/AangifteForm.tsx</files>
  <read_first>
    - .planning/phases/05-btw-engine/05-UI-SPEC.md — sectie "AangifteForm.tsx" (complete JSX voor tabel, sectiescheidingen, r5c-label, actieknoppen)
    - src/lib/btw.ts — BtwRubrieken interface definitie
    - src/lib/format.ts — formatCents
  </read_first>
  <action>
    Maak `src/components/btw/AangifteForm.tsx` aan met exacte inhoud:

    ```tsx
    // src/components/btw/AangifteForm.tsx
    // Read-only OB-aangifte formulier (D-03). Rubrieken 1a, 1b, 1e, 5a, 5b, 5c.
    // Acties: Vergrendelen (draft only), Markeer als Ingediend (final only).
    import { useState } from 'react'
    import type { BtwRubrieken } from '../../lib/btw'
    import { formatCents } from '../../lib/format'

    interface AangifteFormProps {
      rubrieken: BtwRubrieken
      status: 'draft' | 'final' | 'submitted'
      onLock: () => Promise<void>
      onSubmit: () => Promise<void>
    }

    export function AangifteForm({ rubrieken, status, onLock, onSubmit }: AangifteFormProps) {
      const [busy, setBusy] = useState(false)

      async function handleLock() {
        if (busy) return
        setBusy(true)
        try { await onLock() } finally { setBusy(false) }
      }

      async function handleSubmit() {
        if (busy) return
        setBusy(true)
        try { await onSubmit() } finally { setBusy(false) }
      }

      const r5cPositief = rubrieken.r5c_subtotaal >= 0

      return (
        <div className="space-y-4">
          <p className="text-xs text-gray-500">OB-aangifte — Omzetbelasting</p>

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Omschrijving
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Grondslag (excl. BTW)
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Omzetbelasting
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">

                {/* ── Rubriek 1 sectieheader ── */}
                <tr>
                  <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                    Rubriek 1 — Binnenlandse prestaties
                  </td>
                </tr>

                {/* 1a — 21% */}
                <tr className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-700">
                    1a — Leveringen/diensten belast met 21%
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r1a_omzet)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r1a_btw)}
                  </td>
                </tr>

                {/* 1b — 9% */}
                <tr className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-700">
                    1b — Leveringen/diensten belast met 9%
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r1b_omzet)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r1b_btw)}
                  </td>
                </tr>

                {/* 1e — 0% / vrijgesteld; BTW-kolom toont altijd "—" */}
                <tr className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-700">
                    1e — Leveringen/diensten belast met 0% of vrijgesteld
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r1e_omzet)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-400">
                    —
                  </td>
                </tr>

                {/* ── Rubriek 5 sectieheader ── */}
                <tr>
                  <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                    Rubriek 5 — Voorbelasting
                  </td>
                </tr>

                {/* 5a — subtotaal omzetbelasting; grondslag = "—" */}
                <tr className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-700">
                    5a — Subtotaal omzetbelasting (rubriek 1)
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r5a_subtotaal)}
                  </td>
                </tr>

                {/* 5b — voorbelasting; grondslag = "—" */}
                <tr className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-700">
                    5b — Voorbelasting
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
                  <td className="px-4 py-2 text-right font-mono text-gray-900">
                    {formatCents(rubrieken.r5b_voorbelasting)}
                  </td>
                </tr>

                {/* 5c — te betalen / terug te vragen; dikgedrukt, dynamisch label en kleur */}
                <tr className="border-t-2 border-gray-300 bg-gray-50">
                  <td className="px-4 py-2 font-bold text-gray-900">
                    {r5cPositief
                      ? '5c — Te betalen aan Belastingdienst'
                      : '5c — Terug te vragen van Belastingdienst'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
                  <td className={`px-4 py-2 text-right font-bold font-mono ${
                    r5cPositief ? 'text-gray-900' : 'text-green-700'
                  }`}>
                    {formatCents(Math.abs(rubrieken.r5c_subtotaal))}
                  </td>
                </tr>

              </tbody>
            </table>
          </div>

          {/* Actieknoppen onder de tabel */}
          <div className="flex gap-3 justify-end mt-4">
            {status === 'draft' && (
              <button
                onClick={handleLock}
                disabled={busy}
                className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                Vergrendelen
              </button>
            )}
            {status === 'final' && (
              <button
                onClick={handleSubmit}
                disabled={busy}
                className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                Markeer als Ingediend
              </button>
            )}
            {status === 'submitted' && (
              <span className="text-sm text-gray-500 italic">
                Ingediend — geen acties beschikbaar
              </span>
            )}
          </div>
        </div>
      )
    }
    ```

    Let op: `onLock` en `onSubmit` zijn async — de `busy`-state voorkomt dubbel klikken.
    Geen import van `useFiscalYear` — BTW-periodes zijn kalenderjaarbasis, niet FY-basis.
  </action>
  <verify>
    <automated>npm run build 2>&1 | tail -8</automated>
    Verwacht: geen TypeScript-fouten en geen ontbrekende import-fouten

    <automated>grep -c "5c — Te betalen" src/components/btw/AangifteForm.tsx</automated>
    Verwacht: 1

    <automated>grep -c "5c — Terug te vragen" src/components/btw/AangifteForm.tsx</automated>
    Verwacht: 1
  </verify>
  <acceptance_criteria>
    - `src/components/btw/AangifteForm.tsx` bestaat
    - `grep -c "export function AangifteForm" src/components/btw/AangifteForm.tsx` geeft 1
    - `grep -c "formatCents" src/components/btw/AangifteForm.tsx` geeft >= 6 (één per rubriekbedrag)
    - `grep -c "r1a_omzet" src/components/btw/AangifteForm.tsx` geeft >= 1
    - `grep -c "r5c_subtotaal" src/components/btw/AangifteForm.tsx` geeft >= 2 (label-switch + bedrag)
    - `grep -c "Vergrendelen" src/components/btw/AangifteForm.tsx` geeft 1
    - `grep -c "Markeer als Ingediend" src/components/btw/AangifteForm.tsx` geeft 1
    - `grep -c "status === 'draft'" src/components/btw/AangifteForm.tsx` geeft >= 1
    - `grep -c "status === 'final'" src/components/btw/AangifteForm.tsx` geeft >= 1
    - `npm run build` geeft exit code 0
  </acceptance_criteria>
  <done>AangifteForm aangemaakt met complete OB-aangifte tabel, dynamisch r5c-label en conditonele actieknoppen. Build slaagt.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| UI → onLock / onSubmit props | Callbacks van BtwPage — geen directe DB-aanroep in deze componenten |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-05-P2-01 | Tampering | AangifteForm actieknoppen | mitigate | `disabled={busy}` state voorkomt dubbel-click race condition; DB-laag heeft WHERE-guards als tweede verdediging |
| T-05-P2-02 | Spoofing | PeriodSelector next-button | mitigate | `isAtCurrentOrFuture` check voorkomt navigatie naar toekomstige kwartalen (D-09) |
| T-05-P2-03 | Information Disclosure | KorIndicator | accept | Toont eigen financiële data; geen externe netwerkcommunicatie |
</threat_model>

<verification>
Na voltooiing van beide taken:

```bash
npx vitest run src/components/btw/KorIndicator.test.tsx --reporter=dot
```
Verwacht: 3/3 tests geslaagd

```bash
npm run build 2>&1 | tail -5
```
Verwacht: geen fouten

```bash
ls src/components/btw/PeriodSelector.tsx src/components/btw/KorIndicator.tsx src/components/btw/AangifteForm.tsx
```
Verwacht: alle 3 bestanden aanwezig
</verification>

<success_criteria>
- PeriodSelector.tsx: toont Q{n} {year} label; next disabled bij huidig kwartaal; wraps Q1/Q4 correct
- KorIndicator.tsx: null onder €18K; oranje banner €18K–€20K; rood banner >€20K; formatCents() gebruikt
- AangifteForm.tsx: alle 6 rubrieken (1a, 1b, 1e, 5a, 5b, 5c) aanwezig; r5c-label dynamisch; Vergrendelen only bij draft; Markeer als Ingediend only bij final
- KorIndicator.test.tsx: 0 failures
- `npm run build`: 0 TypeScript-fouten
</success_criteria>

<output>
Na voltooiing, maak `.planning/phases/05-btw-engine/05-P2-SUMMARY.md` aan.
</output>
