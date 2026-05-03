---
phase: "03"
plan: "P3"
subsystem: "ui-invoice-tracking"
tags: [facturen, invoices, btw, transaction-picker, inline-form, soft-delete]
dependency_graph:
  requires: [03-P1, 03-P2]
  provides: [InvoiceForm, FacturenPage, facturen-route]
  affects: [src/App.tsx, src/components/facturen/]
tech_stack:
  added: []
  patterns:
    - BTW auto-calculation via decimal.js ROUND_HALF_UP
    - Dutch locale amount input (parseDutchAmountToCents)
    - Inline create/edit form pattern (no modal)
    - Soft delete with archief confirm dialog (D-09)
    - TransactionPicker for journal-entry linking (D-10/D-11)
    - Tab-driven direction filtering (SENT/RECEIVED)
key_files:
  created:
    - src/components/facturen/InvoiceForm.tsx
    - src/components/facturen/FacturenPage.tsx
  modified:
    - src/App.tsx
decisions:
  - D-06 implemented: Dutch comma notation via parseDutchAmountToCents for all amount inputs
  - D-09 implemented: soft delete with window.confirm; factuur blijft bewaard in archief
  - D-10 implemented: TransactionPicker dropdown to link invoice to journal entry
  - D-11 implemented: explicit transaction_id null unlink via 'transaction_id' in input key-presence check
  - D-12 implied: 🔗 indicator in table for linked invoices
metrics:
  duration: "~10 minutes"
  completed: "2025-01-31"
  tasks_completed: 3
  files_created: 2
  files_modified: 1
---

# Phase 03 Plan P3: Facturen Page — Verzonden/Ontvangen Tabs, Inline Form, BTW Auto-Calc Summary

**One-liner:** Facturen UI with Verzonden/Ontvangen tabs, BTW auto-calculation via decimal.js, inline create/edit form, TransactionPicker linking, and soft-delete with archief confirm.

## What Was Built

### Task 1: `src/components/facturen/InvoiceForm.tsx`

Inline form component for both create mode (`initial=null/undefined`) and edit mode (`initial=Invoice`). Key features:

- BTW auto-calculation using `decimal.js` `ROUND_HALF_UP` on every `exclInput` or `btwRatePct` change
- Dutch comma notation input parsed via `parseDutchAmountToCents`
- Read-only BTW-bedrag and Totaal fields with `bg-gray-100 text-gray-700` to signal non-editable
- `TransactionPicker` integration for journal-entry linking (D-10)
- `transaction_id` key always present in `updateInvoice` call → explicit `null` unlinks (D-11)
- Dutch error messages for all validation paths

### Task 2: `src/components/facturen/FacturenPage.tsx`

Full page component with:

- Verzonden / Ontvangen tabs with `border-blue-600 text-blue-700` active indicator
- Tab switch resets `showForm` and `editingId`, re-fetches invoices for new direction
- Inline add-form above table; hidden when editing an existing row
- Inline edit-form replacing the table row (`colSpan={8}`)
- Soft-delete with Dutch `window.confirm` (`De factuur blijft bewaard in het archief.`)
- 🔗 link indicator column for invoices with `transaction_id !== null`
- Toast notifications (3s auto-dismiss) for save / update / delete / errors
- No-FY guard returning a Dutch message when `activeFiscalYear` is null
- Parallel `Promise.all` for invoice + transaction data loading

### Task 3: `src/App.tsx`

- Added `import { FacturenPage } from './components/facturen/FacturenPage'`
- Added `<Route path="facturen" element={<FacturenPage />} />` after the `grootboek/:accountId` route

## Verification Results

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| Route wired | `grep "FacturenPage\|facturen" src/App.tsx` | ✅ Import + route both match |
| ROUND_HALF_UP | `grep "ROUND_HALF_UP" src/components/facturen/InvoiceForm.tsx` | ✅ 1 match |
| Dutch delete | `grep "verwijderd\|archief" src/components/facturen/FacturenPage.tsx` | ✅ 3 matches |

## Commits

| Hash | Message |
|------|---------|
| cb805cd | feat(03-P3): create InvoiceForm with BTW auto-calc and TransactionPicker |
| a97874d | feat(03-P3): create FacturenPage with tabs, inline form, and soft delete |
| 128d9ff | feat(03-P3): add FacturenPage import and facturen route to App.tsx |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed unused `React` default import**

- **Found during:** Task 3 — `npx tsc --noEmit` check
- **Issue:** TypeScript reported `'React' is declared but its value is never read` in both InvoiceForm.tsx and FacturenPage.tsx (new JSX transform; explicit `React` import not required)
- **Fix:** Changed `import React, { useState, useEffect }` → `import { useState, useEffect }` in InvoiceForm.tsx; same for FacturenPage.tsx
- **Files modified:** src/components/facturen/InvoiceForm.tsx, src/components/facturen/FacturenPage.tsx
- **Included in:** commit 128d9ff

## Known Stubs

None — all form fields wire to real DB via `createInvoice`/`updateInvoice`; all list data from `getInvoices`; TransactionPicker pulls live transaction data.

## Threat Flags

None — no new network endpoints, auth paths, or trust-boundary changes. All DB access via existing sqlite helpers in `src/lib/invoices.ts`.

## Self-Check: PASSED

- [x] `src/components/facturen/InvoiceForm.tsx` exists
- [x] `src/components/facturen/FacturenPage.tsx` exists
- [x] Commits cb805cd, a97874d, 128d9ff all present in git log
- [x] `npx tsc --noEmit` exits 0
