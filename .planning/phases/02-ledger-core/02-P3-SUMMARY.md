---
phase: "02"
plan: "P3"
subsystem: "ledger-core"
tags: [fiscal-year, context, routing, appshell, react-context]
dependency-graph:
  requires: [02-P1]
  provides: [FiscalYearContext, AppShell-nav, route-tree]
  affects: [02-P4, all-future-pages]
tech-stack:
  added: [React Context API, useCallback, useEffect]
  patterns: [Provider pattern, HashRouter nested routes, sidebar FY selector]
key-files:
  created:
    - src/contexts/FiscalYearContext.tsx
    - src/components/journal/JournalPage.tsx
  modified:
    - src/main.tsx
    - src/App.tsx
    - src/components/layout/AppShell.tsx
decisions:
  - "D-10: activeFiscalYear lives in React state, not DB; defaults to most recent year"
  - "D-11: switching fiscal year updates context state only — no page reload"
  - "D-09: ensureCurrentFiscalYear called on startup AND after wizard onComplete"
  - "FiscalYearProvider wraps HashRouter so all routed pages receive context"
  - "Default route changed from /instellingen to /journal (Phase 2 default)"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-02T15:31:12Z"
  tasks-completed: 2
  files-changed: 5
---

# Phase 2 Plan P3: Fiscal Year Context + AppShell + Routing Summary

**One-liner:** React context provider for global fiscal year state with sidebar year selector, startup DB seeding, and full route tree wiring for Phase 2 pages.

## What Was Built

### Task 1: FiscalYearContext + startup seeding

**`src/contexts/FiscalYearContext.tsx`** — new file:
- `FiscalYearProvider`: loads fiscal years from DB on mount via `getFiscalYears()`, exposes `fiscalYears`, `activeFiscalYear`, `setActiveFiscalYear`, and `reloadFiscalYears` via context
- `useFiscalYear()` hook: throws with clear message if called outside provider
- D-10: default `activeFiscalYear` = most recent year (last element of ASC-sorted list); keeps current selection if it still exists after reload
- D-11: switching year only updates React state — no page navigation or reload

**`src/main.tsx`** — updated:
- Added `import { ensureCurrentFiscalYear }` from fiscalYears lib
- `startApp()` now calls `ensureCurrentFiscalYear()` after `runLaunchBackup()` inside the `try/catch` block (D-09); errors remain non-fatal

### Task 2: AppShell nav + App.tsx routes + JournalPage stub

**`src/components/layout/AppShell.tsx`** — rewritten:
- Nav items: Dagboek (`/journal`), Rekeningen (`/accounts`), Instellingen (`/instellingen`)
- Fiscal year selector widget below nav: `<select>` bound to `activeFiscalYear.id`, calls `setActiveFiscalYear` on change (D-10/D-11)
- "Nieuw boekjaar" button: calls `createFiscalYear(nextYear)` then `reloadFiscalYears()`; shows `window.confirm` before creation and `window.alert` on error
- `useFiscalYear()` consumed at top of component

**`src/App.tsx`** — updated:
- Imports `AccountsPage`, `JournalPage`, `FiscalYearProvider`, `ensureCurrentFiscalYear`
- `<FiscalYearProvider>` wraps `<HashRouter>` so all pages have fiscal year context
- Route tree: `/journal` → JournalPage, `/accounts` → AccountsPage, `/instellingen` → SettingsPage
- Index route redirects to `/journal` (default)
- `onComplete` callback is now async: calls `ensureCurrentFiscalYear()` before `setIsSetupComplete(true)` (D-09/Warning 3)

**`src/components/journal/JournalPage.tsx`** — stub created:
- Minimal placeholder to satisfy TypeScript imports; full implementation in P4

## Deviations from Plan

None — plan executed exactly as written.

The plan mentioned creating an `AccountsPage` stub but noted P2 already built the real one; confirmed P2 was complete (`AccountsPage.tsx` exists) so no stub was created.

## Known Stubs

| File | Description |
|------|-------------|
| `src/components/journal/JournalPage.tsx` | Intentional stub — renders placeholder text; P4 will replace with full journal entry UI |

## Threat Flags

None — no new network endpoints, auth paths, or trust boundary changes introduced. All DB access goes through existing `fiscalYears.ts` helpers (already covered in P1 threat model).

## Self-Check: PASSED

- `src/contexts/FiscalYearContext.tsx` — FOUND ✓
- `src/components/journal/JournalPage.tsx` — FOUND ✓
- `src/main.tsx` has `ensureCurrentFiscalYear` — FOUND ✓
- `src/App.tsx` has `FiscalYearProvider` — FOUND ✓
- `src/App.tsx` has `/journal` and `/accounts` routes — FOUND ✓
- `src/components/layout/AppShell.tsx` has Dagboek/Rekeningen nav — FOUND ✓
- `tsc --noEmit` — exit 0 ✓
- Task 1 commit: `993cbc2` ✓
- Task 2 commit: `8eb562f` ✓
