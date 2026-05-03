---
phase: 05-btw-engine
plan: P3
type: execute
wave: 3
depends_on:
  - 05-P2-PLAN.md
files_modified:
  - src/components/btw/BtwPage.tsx
  - src/App.tsx
  - src/components/layout/AppShell.tsx
autonomous: true
requirements:
  - BTW-02
  - BTW-03
  - BTW-05

must_haves:
  truths:
    - "Navigeren naar /btw-aangifte toont de BTW Aangifte pagina met het huidige kwartaal ingesteld"
    - "Paginakop toont 'BTW Aangifte' als h1 met een statusbadge (Open/Vergrendeld/Ingediend)"
    - "Deadline-countdown toont het aantal kalenderdagen tot de aangifte deadline; rood bij ≤7 dagen"
    - "KorIndicator verschijnt conditoneel boven AangifteForm op basis van jaarlijkse omzet"
    - "Klikken op 'Vergrendelen' (na bevestiging) roept lockBtwPeriod aan, herlaadt de data en toont succes-toast"
    - "Klikken op 'Markeer als Ingediend' (na bevestiging) roept submitBtwPeriod aan en toont succes-toast"
    - "AppShell navItems bevat 'BTW Aangifte' tussen 'Rapporten' en 'Instellingen'"
    - "App.tsx heeft route path='btw-aangifte' met BtwPage component"
    - "npm run build slaagt zonder TypeScript-fouten"
  artifacts:
    - path: src/components/btw/BtwPage.tsx
      provides: Hoofd-orchestrator pagina voor BTW aangifte
      exports: [BtwPage]
    - path: src/App.tsx
      provides: Route /btw-aangifte → BtwPage
      contains: btw-aangifte
    - path: src/components/layout/AppShell.tsx
      provides: Navitem BTW Aangifte tussen Rapporten en Instellingen
      contains: BTW Aangifte
  key_links:
    - from: src/components/btw/BtwPage.tsx
      to: src/lib/btw.ts
      via: ensureBtwPeriod, getBtwPeriod, calcRubriekenLive, getKorOmzetAnnual, lockBtwPeriod, submitBtwPeriod
      pattern: "ensureBtwPeriod|getBtwPeriod|calcRubriekenLive"
    - from: src/components/btw/BtwPage.tsx
      to: src/components/btw/PeriodSelector.tsx
      via: <PeriodSelector year={...} quarter={...} onChange={...} />
      pattern: "PeriodSelector"
    - from: src/components/btw/BtwPage.tsx
      to: src/components/btw/AangifteForm.tsx
      via: <AangifteForm rubrieken={...} status={...} onLock={...} onSubmit={...} />
      pattern: "AangifteForm"
    - from: src/App.tsx
      to: src/components/btw/BtwPage.tsx
      via: Route path="btw-aangifte"
      pattern: "btw-aangifte"
---

<objective>
Maak BtwPage.tsx aan (de hoofd-orchestrator) en koppel de route en nav-item aan in App.tsx en AppShell.tsx. Dit voltooit de volledige BTW Engine feature.

Purpose: Verbindt alle data-laag functies (P1) en UI-componenten (P2) tot een werkende pagina. Implementeert state management, data fetching, actie-afhandeling en toast-notificaties.

Output: `BtwPage.tsx` aangemaakt; route `/btw-aangifte` geregistreerd; nav-item `BTW Aangifte` toegevoegd; `npm run build` slaagt.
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
@src/App.tsx
@src/components/layout/AppShell.tsx
@src/components/rapporten/RapportenPage.tsx

<interfaces>
<!-- Geëxporteerde functies uit src/lib/btw.ts (aangemaakt in P1) -->
```typescript
export function getCurrentQuarter(): { year: number; quarter: 1 | 2 | 3 | 4 }
export function getBtwDeadline(year: number, quarter: 1|2|3|4): Date
export function getDaysUntilDeadline(year: number, quarter: 1|2|3|4): number
export function getKorStatus(omzetCents: number): null | 'warning' | 'exceeded'
export const statusLabel: Record<string, string>   // { draft:'Open', final:'Vergrendeld', submitted:'Ingediend' }
export const statusBadgeClass: Record<string, string>  // { draft:'bg-gray-100 text-gray-700', ... }

export async function ensureBtwPeriod(year, quarter): Promise<void>
export async function getBtwPeriod(year, quarter): Promise<BtwPeriodRow | null>
export async function calcRubriekenLive(year, quarter): Promise<BtwRubrieken>
export async function lockBtwPeriod(year, quarter): Promise<void>
export async function submitBtwPeriod(year, quarter): Promise<void>
export async function getKorOmzetAnnual(year): Promise<number>

export interface BtwRubrieken { r1a_omzet, r1a_btw, r1b_omzet, r1b_btw, r1e_omzet,
                                r5b_voorbelasting, r5a_subtotaal, r5c_subtotaal }
export interface BtwPeriodRow { id, year, quarter, ..., status:'draft'|'final'|'submitted', ... }
```

<!-- Component-props uit P2 -->
```typescript
// PeriodSelector props
{ year: number; quarter: 1|2|3|4; onChange: (y: number, q: 1|2|3|4) => void }

// KorIndicator props
{ annualOmzet: number }

// AangifteForm props
{ rubrieken: BtwRubrieken; status: 'draft'|'final'|'submitted';
  onLock: () => Promise<void>; onSubmit: () => Promise<void> }
```

<!-- App.tsx bestaande route-structuur -->
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"              element={<JournalPage />} />
  <Route path="accounts"             element={<AccountsPage />} />
  <Route path="grootboek/:accountId" element={<GrootboekPage />} />
  <Route path="facturen"             element={<FacturenPage />} />
  <Route path="rapporten"            element={<RapportenPage />} />
  <Route path="instellingen"         element={<SettingsPage />} />
</Route>
<!-- TOEVOEGEN: <Route path="btw-aangifte" element={<BtwPage />} /> -->
```

<!-- AppShell.tsx bestaande navItems -->
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },
  { label: 'Rapporten',    to: '/rapporten' },
  // ← HIER INVOEGEN: { label: 'BTW Aangifte', to: '/btw-aangifte' }
  { label: 'Instellingen', to: '/instellingen' },
]
```

<!-- Toast-patroon (van FacturenPage) -->
```tsx
{toast && (
  <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50
    ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
    {toast.message}
  </div>
)}
// Auto-dismiss: setTimeout(() => setToast(null), 3000)
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: BtwPage.tsx aanmaken</name>
  <files>src/components/btw/BtwPage.tsx</files>
  <read_first>
    - .planning/phases/05-btw-engine/05-UI-SPEC.md — secties "BtwPage.tsx" (state variabelen, page load sequence, Vergrendelen handler, Markeer als Ingediend handler, deadline countdown inline spec, toast patroon)
    - src/components/rapporten/RapportenPage.tsx — useEffect patroon, loading/error state patroon (directe analog)
    - src/lib/btw.ts — alle geëxporteerde functies en interfaces
    - .planning/phases/05-btw-engine/05-CONTEXT.md — D-01 (draft=live, final=frozen), D-04 (auto-create), D-06 (deadline), D-09 (current quarter default), D-10 (irreversible lock)
  </read_first>
  <action>
    Maak `src/components/btw/BtwPage.tsx` aan met de onderstaande volledige implementatie.

    **State variabelen (conform UI-SPEC):**
    - `year: number` — initieel `getCurrentQuarter().year`
    - `quarter: 1|2|3|4` — initieel `getCurrentQuarter().quarter`
    - `period: BtwPeriodRow | null` — initieel `null`
    - `rubrieken: BtwRubrieken | null` — initieel `null`
    - `korOmzet: number` — initieel `0`
    - `loading: boolean` — initieel `true`
    - `error: string | null` — initieel `null`
    - `toast: { message: string; type: 'success' | 'error' } | null` — initieel `null`

    **loadData functie (intern helper):**
    Roept achtereenvolgens aan:
    1. `ensureBtwPeriod(y, q)` — auto-aanmaken (D-04)
    2. `getBtwPeriod(y, q)` — ophalen status
    3. Op basis van status:
       - `'draft'` → `calcRubriekenLive(y, q)` (D-01 live pad)
       - `'final'` of `'submitted'` → bouw BtwRubrieken vanuit period-kolommen (D-01 bevroren pad)
    4. `getKorOmzetAnnual(y)` — jaarlijkse KOR-omzet (altijd live)

    **Bevroren pad (D-01):** Wanneer period.status ≠ 'draft', haal rubrieken op uit de btw_periods rij:
    ```typescript
    const frozenRubrieken: BtwRubrieken = {
      r1a_omzet:         period.r1a_omzet ?? 0,
      r1a_btw:           period.r1a_btw ?? 0,
      r1b_omzet:         period.r1b_omzet ?? 0,
      r1b_btw:           period.r1b_btw ?? 0,
      r1e_omzet:         period.r1e_omzet ?? 0,
      r5b_voorbelasting: period.r5b_voorbelasting ?? 0,
      r5a_subtotaal:     period.r5a_subtotaal ?? 0,
      r5c_subtotaal:     period.r5c_subtotaal ?? 0,
    }
    ```

    **useEffect:** Voert `loadData(year, quarter)` uit wanneer `year` of `quarter` verandert. Zet `loading=true` voordat de aanroepen beginnen; `loading=false` in finally.

    **handleLock (D-10):**
    1. `window.confirm('Periode vergrendelen? Dit kan niet ongedaan worden gemaakt. De BTW-bedragen worden bevroren op basis van de huidige boekingen.')`
    2. Als geannuleerd → return
    3. await `lockBtwPeriod(year, quarter)`
    4. await `loadData(year, quarter)` (herlaadt frozen values)
    5. `showToast('Periode vergrendeld.', 'success')`
    6. Bij fout: `showToast('Vergrendelen mislukt. Probeer het opnieuw.', 'error')`

    **handleSubmit (D-10):**
    1. `window.confirm('Periode markeren als ingediend bij de Belastingdienst?')`
    2. Als geannuleerd → return
    3. await `submitBtwPeriod(year, quarter)`
    4. await `loadData(year, quarter)`
    5. `showToast('Periode gemarkeerd als ingediend.', 'success')`
    6. Bij fout: `showToast('Markeren als ingediend mislukt.', 'error')`

    **showToast helper:**
    ```typescript
    function showToast(message: string, type: 'success' | 'error') {
      setToast({ message, type })
      setTimeout(() => setToast(null), 3000)
    }
    ```

    **Deadline countdown (inline in JSX, D-06):**
    ```typescript
    const daysUntil = getDaysUntilDeadline(year, quarter)
    // Display-logica:
    // daysUntil > 7  → <span className="text-sm text-gray-600">{daysUntil} dagen tot aangifte deadline</span>
    // 1-7           → <span className="text-sm text-red-600 font-medium">Nog {daysUntil} dagen tot aangifte deadline!</span>
    // === 0         → <span className="text-sm text-red-600 font-medium">Aangifte deadline is vandaag!</span>
    // < 0           → <span className="text-sm text-red-600">Aangifte deadline verstreken</span>
    ```

    **Volledige JSX-structuur (conform UI-SPEC layout-volgorde):**
    ```tsx
    <div className="max-w-5xl mx-auto p-6">

      {/* 1. Paginakop: h1 + statusbadge */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">BTW Aangifte</h1>
        {period && (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass[period.status]}`}>
            {statusLabel[period.status]}
          </span>
        )}
      </div>

      {/* 2. Bedieningsrij: PeriodSelector + deadline */}
      <div className="flex items-center justify-between mb-4">
        <PeriodSelector
          year={year}
          quarter={quarter}
          onChange={(y, q) => { setYear(y); setQuarter(q) }}
        />
        <DeadlineDisplay /> {/* inline JSX — geen aparte component */}
      </div>

      {/* 3. KorIndicator (conditoneel) */}
      <KorIndicator annualOmzet={korOmzet} />

      {/* 4. Loading guard */}
      {loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}

      {/* 5. Error guard */}
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {/* 6. AangifteForm (alleen tonen als data beschikbaar en niet aan het laden) */}
      {rubrieken && period && !loading && (
        <AangifteForm
          rubrieken={rubrieken}
          status={period.status}
          onLock={handleLock}
          onSubmit={handleSubmit}
        />
      )}

      {/* 7. Toast (fixed bottom-right) */}
      {toast && (
        <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50
          ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
    ```

    **Imports die nodig zijn:**
    ```typescript
    import { useState, useEffect } from 'react'
    import {
      getCurrentQuarter, getDaysUntilDeadline,
      ensureBtwPeriod, getBtwPeriod, calcRubriekenLive,
      lockBtwPeriod, submitBtwPeriod, getKorOmzetAnnual,
      statusLabel, statusBadgeClass,
    } from '../../lib/btw'
    import type { BtwRubrieken, BtwPeriodRow } from '../../lib/btw'
    import { PeriodSelector } from './PeriodSelector'
    import { KorIndicator } from './KorIndicator'
    import { AangifteForm } from './AangifteForm'
    ```

    **GEEN import van `useFiscalYear`** — BTW-periodes zijn kalenderjaarbasis (CONTEXT.md: "use the quarter's calendar year, not the active FY").
  </action>
  <verify>
    <automated>npm run build 2>&1 | tail -8</automated>
    Verwacht: geen TypeScript-fouten en geen ontbrekende imports
  </verify>
  <acceptance_criteria>
    - `src/components/btw/BtwPage.tsx` bestaat
    - `grep -c "export function BtwPage" src/components/btw/BtwPage.tsx` geeft 1
    - `grep -c "ensureBtwPeriod" src/components/btw/BtwPage.tsx` geeft >= 1 (D-04 auto-create)
    - `grep -c "calcRubriekenLive" src/components/btw/BtwPage.tsx` geeft >= 1 (D-01 live pad)
    - `grep -c "getDaysUntilDeadline" src/components/btw/BtwPage.tsx` geeft >= 1 (D-06 deadline)
    - `grep -c "lockBtwPeriod" src/components/btw/BtwPage.tsx` geeft >= 1
    - `grep -c "submitBtwPeriod" src/components/btw/BtwPage.tsx` geeft >= 1
    - `grep -c "window.confirm" src/components/btw/BtwPage.tsx` geeft >= 2 (lock + submit confirmatie)
    - `grep -c "setTimeout" src/components/btw/BtwPage.tsx` geeft >= 1 (toast auto-dismiss)
    - `grep -c "Aangifte deadline" src/components/btw/BtwPage.tsx` geeft >= 3 (meerdere deadline teksten)
    - `grep -c "useFiscalYear" src/components/btw/BtwPage.tsx` geeft 0 (kalenderjaarbasis)
    - `npm run build 2>&1 | grep -c "error TS"` geeft 0
  </acceptance_criteria>
  <done>BtwPage.tsx aangemaakt met volledige state management, data fetching, actie-handlers, deadline countdown en toast-notificaties.</done>
</task>

<task type="auto">
  <name>Task 2: Route en nav-item koppelen in App.tsx en AppShell.tsx</name>
  <files>src/App.tsx, src/components/layout/AppShell.tsx</files>
  <read_first>
    - src/App.tsx — bestaande import-lijst en Route-structuur (LEES het bestand volledig vóór aanpassen)
    - src/components/layout/AppShell.tsx — navItems array (LEES volledig)
    - .planning/phases/05-btw-engine/05-CONTEXT.md — D-07: "BTW Aangifte nav item tussen Rapporten en Instellingen, route /btw-aangifte"
  </read_first>
  <action>
    **Stap A: App.tsx — import + route toevoegen**

    Voeg toe aan de import-sectie (na de bestaande component-imports, op alfabetische volgorde niet vereist):
    ```typescript
    import { BtwPage } from './components/btw/BtwPage'
    ```

    Voeg de route toe BINNEN de `<Route path="/" element={<AppShell />}>` group,
    VÓÓR de `<Route path="instellingen" .../>` regel:
    ```tsx
    <Route path="btw-aangifte" element={<BtwPage />} />
    ```

    Wijzig NIETS anders in App.tsx.

    **Stap B: AppShell.tsx — nav-item invoegen**

    Zoek in `navItems` de entry `{ label: 'Rapporten', to: '/rapporten' }`.
    VOEG DIRECT DAARNA in (vóór `{ label: 'Instellingen', to: '/instellingen' }`):
    ```typescript
    { label: 'BTW Aangifte', to: '/btw-aangifte' },
    ```

    Na de aanpassing moet navItems er zo uitzien:
    ```typescript
    const navItems: NavItem[] = [
      { label: 'Dagboek',      to: '/journal' },
      { label: 'Rekeningen',   to: '/accounts' },
      { label: 'Facturen',     to: '/facturen' },
      { label: 'Rapporten',    to: '/rapporten' },
      { label: 'BTW Aangifte', to: '/btw-aangifte' },
      { label: 'Instellingen', to: '/instellingen' },
    ]
    ```

    Wijzig NIETS anders in AppShell.tsx.
  </action>
  <verify>
    <automated>npm run build 2>&1 | tail -8</automated>
    Verwacht: exit 0, geen TypeScript-fouten

    <automated>grep -c "btw-aangifte" src/App.tsx</automated>
    Verwacht: 1

    <automated>grep -c "BTW Aangifte" src/components/layout/AppShell.tsx</automated>
    Verwacht: 1

    <automated>npx vitest run --reporter=dot 2>&1 | tail -5</automated>
    Verwacht: alle tests (btw.test.ts + KorIndicator.test.tsx) slagen
  </verify>
  <acceptance_criteria>
    - `grep -c "BtwPage" src/App.tsx` geeft >= 2 (import + route element)
    - `grep -c "btw-aangifte" src/App.tsx` geeft 1 (route path)
    - `grep -c "BTW Aangifte" src/components/layout/AppShell.tsx` geeft 1 (nav-item label)
    - `grep -c "btw-aangifte" src/components/layout/AppShell.tsx` geeft 1 (nav-item to)
    - Volgorde in navItems: 'Rapporten' verschijnt VÓÓR 'BTW Aangifte', 'BTW Aangifte' verschijnt VÓÓR 'Instellingen'
    - `npm run build 2>&1 | grep -c "error TS"` geeft 0
    - `npx vitest run --reporter=dot` geeft 0 failures
  </acceptance_criteria>
  <done>Route /btw-aangifte geregistreerd in App.tsx; 'BTW Aangifte' nav-item ingevoegd in AppShell.tsx op de correcte positie (D-07). Build en tests slagen.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| window.confirm → lockBtwPeriod / submitBtwPeriod | Gebruikersbevestiging vóór onomkeerbare DB-acties |
| BtwPage → btw.ts DB functies | Tauri IPC boundary — async calls naar SQLite plugin |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-05-P3-01 | Tampering | handleLock | mitigate | `window.confirm(...)` met expliciete onomkeerbare-tekst (D-10) vóór DB-aanroep; DB-laag heeft WHERE status='draft' als tweede verdediging |
| T-05-P3-02 | Tampering | handleSubmit | mitigate | `window.confirm(...)` vóór DB-aanroep; DB-laag heeft WHERE status='final' als tweede verdediging |
| T-05-P3-03 | Denial of Service | BtwPage useEffect | accept | Geen externe input; loadData haalt eigen DB-data op; max één pending load tegelijk (loading state guard) |
| T-05-P3-04 | Spoofing | PeriodSelector (D-09) | mitigate | `isAtCurrentOrFuture` check in PeriodSelector voorkomt navigatie naar toekomstige kwartalen |
| T-05-P3-05 | Information Disclosure | BtwPage kalenderjaarbasis | accept | BTW-data is lokaal; geen FiscalYear context geëxposeerd via netwerk; useFiscalYear bewust NIET geïmporteerd |
</threat_model>

<verification>
Volledige wave-verificatie na P3:

```bash
npm run build 2>&1 | tail -5
```
Verwacht: exit 0

```bash
npx vitest run --reporter=dot 2>&1 | tail -8
```
Verwacht: 0 failures (btw.test.ts 14+ tests + KorIndicator.test.tsx 3 tests = 17+ groen)

```bash
grep -c "BTW Aangifte" src/components/layout/AppShell.tsx
grep -c "btw-aangifte" src/App.tsx
grep -c "BtwPage" src/App.tsx
```
Verwacht: 1, 1, >= 2

```bash
ls src/components/btw/BtwPage.tsx \
   src/components/btw/AangifteForm.tsx \
   src/components/btw/KorIndicator.tsx \
   src/components/btw/PeriodSelector.tsx \
   src/lib/btw.ts \
   vitest.config.ts \
   src-tauri/migrations/004_btw_income_account_codes.sql
```
Verwacht: alle 7 bestanden aanwezig
</verification>

<success_criteria>
- BtwPage.tsx: volledige state management met loadData useEffect, deadline countdown, handleLock + handleSubmit met window.confirm, toast auto-dismiss na 3000ms
- BtwPage.tsx: draft pad → calcRubriekenLive; final/submitted pad → frozen period-kolommen
- BtwPage.tsx: GEEN useFiscalYear import (kalenderjaarbasis)
- App.tsx: route path="btw-aangifte" element={BtwPage} aanwezig
- AppShell.tsx: 'BTW Aangifte' nav-item staat TUSSEN 'Rapporten' en 'Instellingen'
- `npm run build`: 0 TypeScript-fouten
- `npx vitest run`: 0 failures (alle waves gecombineerd)
- Phase 5 BTW Engine: alle 5 requirements (BTW-01 t/m BTW-05) geïmplementeerd
</success_criteria>

<output>
Na voltooiing, maak `.planning/phases/05-btw-engine/05-P3-SUMMARY.md` aan.
</output>
