# Phase 06 — P3 Summary: Route + Nav Wiring

## Status: COMPLETE

## What Was Done

Two targeted edits to make the import feature reachable:

**src/App.tsx**
- Added `import { ImportPage } from './components/import/ImportPage'`
- Added `<Route path="import" element={<ImportPage />} />` after instellingen route

**src/components/layout/AppShell.tsx**
- Added `{ label: 'Importeer', to: '/import' }` to navItems array (last item, after Instellingen)

## Verification

- `npx vitest run` → 34/34 tests GREEN (import.test.ts 16 + btw.test.ts 15 + KorIndicator.test.tsx 3)
- `npm run build` → ✓ built in 1.55s, zero TypeScript errors

## Commits

- `9357499`: feat(06-P3): wire /import route and Importeer nav item
