---
phase: "03"
plan: "P2"
subsystem: "ui-invoice-tracking"
tags: [grootboek, routing, navigation, accounts-click-through]
dependency_graph:
  requires: [03-P1]
  provides: [grootboek-page, accounts-row-click, grootboek-route, facturen-nav-item]
  affects: [src/App.tsx, src/components/layout/AppShell.tsx, src/components/accounts/AccountsPage.tsx]
tech_stack:
  added: []
  patterns:
    - Preset/custom date filter with mutually exclusive state
    - Running balance colour-coding (debet positive / credit negative)
    - Row click-through with closest('button') guard
key_files:
  created:
    - src/components/grootboek/GrootboekPage.tsx
  modified:
    - src/components/accounts/AccountsPage.tsx
    - src/App.tsx
    - src/components/layout/AppShell.tsx
decisions:
  - D-01 implemented: grootboek/:accountId route + AccountsPage row click-through
  - D-02 implemented: preset buttons (Dit boekjaar / Dit kwartaal / Deze maand) + custom date inputs; mutually exclusive
  - D-03 implemented: debet/credit columns with signed amount; running_balance colour-coded
  - D-04 implemented: back link "← Rekeningen" navigates to /accounts
  - D-05 implemented: Facturen nav item in AppShell sidebar
metrics:
  duration: "~12 minutes"
  completed: "2026-05-02T22:32:21Z"
  tasks_completed: 3
  tasks_total: 3
  files_changed: 4
---

# Phase 3 Plan P2: Grootboek Page + Navigation Wiring Summary

## One-liner

Grootboek ledger page (date-filtered, running balance, breadcrumb) wired to account rows via click-through guard; grootboek/:accountId route and Facturen nav item added.

## What Was Built

### Task 1 — `src/components/grootboek/GrootboekPage.tsx` (created)

New ledger page component implementing all D-01 to D-04 decisions:

- **Date filter bar**: Three preset buttons (Dit boekjaar / Dit kwartaal / Deze maand) + custom from/to date inputs. Presets and custom inputs are mutually exclusive — selecting a preset clears custom fields; editing a custom field clears the preset highlight.
- **Initialisation**: `useEffect` keyed on `activeFiscalYear` defaults to `'year'` preset using `getPresetRange('year', activeFiscalYear)`.
- **Account name for breadcrumb**: `getAccounts()` called once on mount; falls back to `Rekening {id}` if not found (handles deactivated accounts, D-constraint).
- **Ledger table**: columns `date | omschrijving | debet | credit | saldo`
  - Debet: `amount_cents > 0` → `formatCents(amount_cents)`, else blank
  - Credit: `amount_cents < 0` → `formatCents(Math.abs(amount_cents))`, else blank
  - Saldo: always shown; `running_balance >= 0` → `text-gray-900`; `< 0` → `text-red-600`
  - Omschrijving: prefixed with `#${reference} ` when reference is non-null
- **Guards**: invalid `accountId` (non-numeric URL param) → Dutch error; missing `activeFiscalYear` → Dutch loading message
- **Empty state**: Dutch "Geen boekingen gevonden voor deze periode."
- **Back link**: "← Rekeningen" button navigates to `/accounts`

### Task 2 — `src/components/accounts/AccountsPage.tsx` (modified)

Added row click-through with button guard:
- Added `import { useNavigate } from 'react-router-dom'`
- Extended `ViewRowProps` with `onNavigate: () => void`
- Added `onClick` to `<tr>` with `closest('button')` guard — prevents navigation when Bewerken/Verwijderen buttons are clicked
- Added `cursor-pointer` to `<tr>` className
- `AccountsPage` calls `const navigate = useNavigate()` and passes `onNavigate={() => navigate('/grootboek/' + account.id)}` to `ViewRow`

### Task 3 — `src/App.tsx` + `src/components/layout/AppShell.tsx` (modified)

- **App.tsx**: Added `import { GrootboekPage }` and route `<Route path="grootboek/:accountId" element={<GrootboekPage />} />`. Facturen route deferred to P3 (avoids importing non-existent file).
- **AppShell.tsx**: Added `{ label: 'Facturen', to: '/facturen' }` to `navItems` between Rekeningen and Instellingen.

## Verification Results

| Check | Result |
|-------|--------|
| `tsc --noEmit` | ✅ No errors |
| `grep "grootboek/:accountId" src/App.tsx` | ✅ 1 match |
| `grep "Facturen" src/components/layout/AppShell.tsx` | ✅ 1 match |
| `grep "closest('button')" src/components/accounts/AccountsPage.tsx` | ✅ 1 match |

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | `6152096` | feat(03-P2): create GrootboekPage with date filter and running balance table |
| 2 | `95de9ab` | feat(03-P2): add row click-through to AccountsPage with button guard |
| 3 | `fed2137` | feat(03-P2): add grootboek route and Facturen nav item |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — all data is wired to live DB via `getGrootboekEntries` and `getAccounts`.

## Threat Flags

None. The `accountId` URL param is validated with `parseInt(..., 10)` and an `isNaN` check before any DB call (mitigating the "invalid accountId in URL" threat from the plan's threat model). No new network endpoints or auth paths introduced.

## Self-Check: PASSED

- `src/components/grootboek/GrootboekPage.tsx` — EXISTS ✅
- `src/components/accounts/AccountsPage.tsx` — modified ✅
- `src/App.tsx` — modified ✅
- `src/components/layout/AppShell.tsx` — modified ✅
- Commits `6152096`, `95de9ab`, `fed2137` — all exist ✅
