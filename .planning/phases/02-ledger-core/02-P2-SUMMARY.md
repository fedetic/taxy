---
phase: "02"
plan: "P2"
subsystem: "accounts-ui"
tags: [accounts, ui, tailwind, react, combobox]
dependency_graph:
  requires: [02-P1]
  provides: [AccountsPage, AccountPicker]
  affects: [App.tsx-route-wiring-in-P3, journal-entry-form-in-P4]
tech_stack:
  added: []
  patterns: [inline-edit-rows, toast-feedback, custom-combobox, click-outside-useEffect]
key_files:
  created:
    - src/components/accounts/AccountsPage.tsx
    - src/components/accounts/AccountPicker.tsx
  modified: []
decisions:
  - "Inline edit uses sub-components (ViewRow/EditRow) in same file for clarity"
  - "System accounts get 🔒 badge; no delete button rendered (UI enforcement as defence-in-depth)"
  - "AccountPicker uses mousedown listener via useEffect for click-outside close"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-02T15:25:47Z"
  tasks_completed: 2
  tasks_total: 2
---

# Phase 2 Plan P2: Account Management UI Summary

**One-liner:** Full accounts CRUD screen with inline row editing, soft-delete guard, Dutch error toasts, and standalone searchable combobox component.

## What Was Built

### Task 1: `AccountsPage` — list, inline edit, create, delete

**File:** `src/components/accounts/AccountsPage.tsx`

A complete accounts management page at the `#/accounts` route (wired by P3):

- **List:** Loads all accounts via `getAccounts()`, filters `is_active === 1` for display, sorted by code.
- **ViewRow / EditRow sub-components:** Clicking "Bewerken" replaces the static row with an editable form row in-place (D-08). Only one row can be in edit mode at a time (`editingId: number | null`).
- **System account restrictions (D-03):** `is_system === 1` rows show 🔒 badge and only allow `name` edit; code/type/btw_code are read-only in the edit row. No "Verwijderen" button is rendered.
- **Non-system accounts:** All four fields (code, name, type, btw_code) editable.
- **Delete (D-04):** Calls `softDeleteAccount(id)`; errors (Dutch messages from `accounts.ts`) shown via toast.
- **Create form:** Toggled by "Nieuwe rekening" button; validates 4-digit code and non-empty name before calling `createAccount()`.
- **Toast pattern:** Bottom-right fixed, green/red, 3-second auto-dismiss — matches SettingsPage exactly.
- **Type labels:** ASSET→Activa, LIABILITY→Passiva, EQUITY→Eigen vermogen, INCOME→Omzet, EXPENSE→Kosten.
- **Account count footer** shown below the table.

### Task 2: `AccountPicker` — searchable dropdown component

**File:** `src/components/accounts/AccountPicker.tsx`

A standalone, reusable combobox built for use in P4's journal entry form:

- **Props:** `accounts`, `value` (id | null), `onChange`, `placeholder`, `disabled`.
- **Display:** Shows `"code — naam"` for selected account, placeholder text when empty.
- **Dropdown:** Search input auto-focused on open; filters by `code` OR `name` (case-insensitive).
- **Click-outside:** `useEffect` attaches `mousedown` listener on `document` when open, removes on close/unmount.
- **Keyboard:** Enter/Space opens, Escape closes.
- **Accessibility:** `role="combobox"`, `aria-expanded`, `role="listbox"`, `role="option"`, `aria-selected`.
- **No external deps** — fully custom implementation with plain Tailwind.

## Deviations from Plan

None — plan executed exactly as written.

## Verification

```bash
# TypeScript compiles cleanly
npx tsc --noEmit  # exit 0

# Files exist
ls src/components/accounts/
# AccountPicker.tsx  AccountsPage.tsx

# No new external dependencies
git diff HEAD~1 HEAD -- package.json
# (empty — no changes to package.json)
```

## Known Stubs

None. AccountsPage is fully wired to real data via `getAccounts()` / `createAccount()` / `updateAccount()` / `softDeleteAccount()` from P1. AccountPicker receives its data from the caller (P4 will pass `getActiveAccounts()` results).

**Note:** The `#/accounts` route does not yet exist in `App.tsx` — P3 will wire it. The component is complete and ready.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced. All threat mitigations from the plan are in place:
- System account code/type changes blocked at DB layer (`updateAccount()` in P1)
- React JSX escapes all values (no dangerouslySetInnerHTML)
- Click-outside useEffect cleanup prevents dangling listeners
- Client-side validation backs up DB UNIQUE constraint

## Self-Check: PASSED

- `src/components/accounts/AccountsPage.tsx` — FOUND
- `src/components/accounts/AccountPicker.tsx` — FOUND
- Commit `13911e1` — FOUND
