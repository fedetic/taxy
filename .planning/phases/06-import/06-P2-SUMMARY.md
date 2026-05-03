---
phase: 06-import
plan: P2
subsystem: import-ui
tags: [react, typescript, tauri, import, csv, preview]
dependency_graph:
  requires:
    - 06-P1  # src/lib/import.ts — data layer this UI consumes
  provides:
    - ImportPage   # route-ready page component (wired in P3)
    - ImportPreview  # preview table with summary bar + inline remapping
  affects:
    - src/components/import/
decisions:
  - "Adapted plan interface references to match actual P1 output: rowNumber (not rowIndex), unresolvedAccountCode?: string (optional), no remappedAccountId field — remaps held in local UI state"
  - "handleConfirm applies remaps by replacing account_id=0 placeholder in splits before calling importTransactions()"
  - "Primary account name displayed from accounts prop lookup (code — name format), not from split account_id alone"
tech_stack:
  added: []
  patterns:
    - "pick→preview→commit phase state machine in ImportPage (clone of BtwPage.tsx)"
    - "remaps: Record<rowNumber, accountId> UI state for inline account overrides"
    - "Tauri open() + readTextFile() for CSV file I/O"
    - "Promise.all([getActiveAccounts(), getFiscalYears()]) on mount"
    - "Pre-fetch existingKeys Set for duplicate detection before parse"
key_files:
  created:
    - src/components/import/ImportPreview.tsx
    - src/components/import/ImportPage.tsx
  modified: []
metrics:
  duration: "~3 minutes"
  completed: "2026-05-03T13:18:54Z"
  tasks_completed: 2
  tasks_total: 2
  files_created: 2
  files_modified: 0
---

# Phase 6 Plan 2: Import UI Components Summary

**One-liner:** React pick→preview→commit flow with Tauri file dialog, ParseResult summary bar, and inline AccountPicker for unresolvable account codes.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | ImportPreview.tsx — summary bar, table, inline remapping, action buttons | `6e29e5a` | `src/components/import/ImportPreview.tsx` |
| 2 | ImportPage.tsx — two-phase orchestrator (pick → preview → commit) | `037465e` | `src/components/import/ImportPage.tsx` |

## What Was Built

### ImportPreview.tsx
Full-page preview component that renders the `ParseResult` from `parseEBoekhoudenCsv()`:
- **Summary bar** (D-08): "N rijen te importeren · M overgeslagen · K onbekende rekeningen" with amber highlight for unresolved account count
- **Preview table**: date, reference, description, `formatCents(totalDebitCents)`, primary account (code — name)
- **Inline AccountPicker** (D-02): amber-highlighted rows with `entry.unresolvedAccountCode` show a searchable AccountPicker dropdown for remapping
- **handleConfirm**: applies user `remaps` dict to splits (replacing `account_id=0` placeholder) before calling `onConfirm(resolved)`; `window.confirm` gate when unknown accounts remain
- **Skipped rows details** (D-04): collapsible `<details>` list with row number + reason
- **Action buttons**: Annuleren + "Importeer N boekingen" with `busy` / `disabled:opacity-50` guard

### ImportPage.tsx
Two-phase orchestrator cloned from `BtwPage.tsx` structure:
- **Initialisation**: `Promise.all([getActiveAccounts(), getFiscalYears()])` on mount
- **Pick phase**: dashed-border drop zone with "Kies CSV bestand…" button; calls `dialog.open()` filtered to `.csv`
- **File processing**: `readTextFile(path)` → build `accountMap` + `existingKeys` Set → `parseEBoekhoudenCsv()` → transition to preview phase
- **Preview phase**: renders `<ImportPreview>` passing `result`, `accounts`, `onConfirm`, `onCancel`
- **handleCancel**: `window.confirm` gate before resetting to pick phase (no DB writes)
- **handleCommit**: calls `importTransactions(entries, selectedFilePath)` → success/error toast → reset to pick
- **Toast**: fixed-bottom, 4-second auto-dismiss, green/red by type

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Adapted interface references to match actual P1 output**
- **Found during:** Task 1 (creating ImportPreview.tsx)
- **Issue:** Plan used `rowIndex`, `remappedAccountId`, `unresolvedAccountCode: string | null` (non-optional); actual P1 `ImportedEntry` uses `rowNumber`, no `remappedAccountId` field, `unresolvedAccountCode?: string` (optional). Plan `skippedRows[].rowIndex` → actual `skippedRows[].rowNumber`.
- **Fix:** All references updated to match actual P1 types. Remapping logic implemented in UI state (`Record<rowNumber, accountId>`) and applied in `handleConfirm` by replacing `account_id=0` placeholder splits.
- **Files modified:** `src/components/import/ImportPreview.tsx`, `src/components/import/ImportPage.tsx`

**2. [Rule 2 - Enhancement] Show actual account name in resolved rows**
- **Found during:** Task 1
- **Issue:** Plan suggested `rekening #id` as placeholder for resolved account display.
- **Fix:** Implemented `accounts.find(a => a.id === primarySplit.account_id)` lookup to display `code — name` format, matching AccountPicker display convention.
- **Files modified:** `src/components/import/ImportPreview.tsx`

## Known Stubs

None — both components are fully wired to `src/lib/import.ts` data layer. Route registration (App.tsx + AppShell.tsx nav item) is intentionally deferred to P3 (Wave 3) per plan constraint.

## Self-Check

- [x] `src/components/import/ImportPreview.tsx` exists
- [x] `src/components/import/ImportPage.tsx` exists
- [x] `npm run build` passes with zero TypeScript errors (confirmed: `✓ built in 1.93s`)
- [x] Commits `6e29e5a` and `037465e` exist in `gsd/phase-6-import`
- [x] No file deletions in commits

## Self-Check: PASSED
