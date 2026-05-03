# Phase 2 — Wave 2 (parallel): Account Management UI

## Goal

Deliver a fully working accounts management screen at `#/accounts`: list all accounts with inline edit, create new non-system accounts, and soft-delete accounts — with Dutch error messages for blocked cases.

## Dependencies

- **P1** must be complete: `src/lib/accounts.ts` (with `Account` type, `getAccounts`, `getActiveAccounts`, `createAccount`, `updateAccount`, `softDeleteAccount`), `src/lib/format.ts`.

## Context

**Decisions in effect:**
- D-01: Flat list, 4-digit Dutch codes; seeded accounts displayed first, user-created ones intermixed by code sort
- D-03: System accounts (`is_system=1`): show 🔒 badge, only name editable, no delete button shown
- D-04: Non-system accounts with splits: delete blocked with Dutch error "Dit account heeft boekingen; verwijderen niet mogelijk."
- D-07: Account picker is a separate reusable component (used in P4) — build it here
- D-08: Inline edit — clicking "Bewerken" on a row expands that row into an editable form in-place; no modals
- D-11: No page reloads — all state managed in React

**Critical constraints:**
- No shadcn/ui — plain HTML + Tailwind CSS v4
- No external dropdown library — implement AccountPicker as custom combobox
- `is_active=0` = soft-deleted; still in DB, NOT shown in the active accounts list
  (but the AccountsPage admin view may optionally show inactive accounts for reference — see Task 1)
- The page is reachable only after P3 adds the route to `App.tsx`; write the component now, it will be wired in P3

**Files to read before starting:**
- `src/lib/accounts.ts` — full `Account` type and all helper function signatures (created in P1)
- `src/components/settings/SettingsPage.tsx` — inline-state toast pattern, form structure, Tailwind class conventions
- `src/components/layout/AppShell.tsx` — understand the `<Outlet />` content area width (max-w-2xl mx-auto p-6 pattern)

---

## Tasks

### Task 1: `AccountsPage` — list, inline edit, create, and delete

Create `src/components/accounts/AccountsPage.tsx`.

The component:

1. **On mount:** calls `getAccounts()` and stores result in `useState<Account[]>`. Shows "Laden…" while loading. Shows error if fetch fails.

2. **Layout:** Page heading "Rekeningschema" with a "Nieuwe rekening" button top-right. Below it, a table with columns: Code | Naam | Type | BTW-code | Acties. Only `is_active=1` rows shown by default.

3. **Row display (view mode):**
   - Code (monospace `font-mono text-sm`), Name, Type label (see type labels below), BTW-code badge or `—`, then action buttons.
   - System accounts (`is_system=1`): show a small `🔒` after the name and render only a "Bewerken" button (no delete button).
   - Non-system accounts: show both "Bewerken" and "Verwijderen" buttons.

4. **Type display labels:**
   ```
   ASSET     → "Activa"
   LIABILITY → "Passiva"
   EQUITY    → "Eigen vermogen"
   INCOME    → "Omzet"
   EXPENSE   → "Kosten"
   ```

5. **Inline edit (D-08):** Clicking "Bewerken" sets `editingId` state to that account's `id`. The row switches to editable inputs:
   - System account: only a `<input>` for `name`, code shown read-only.
   - Non-system account: `<input>` for `code` and `name`, `<select>` for `type` (5 options), `<select>` for `btw_code` (options: `—`, `HOOG_INK_21`, `LAAG_INK_9`, `HOOG_VERK_21`, `LAAG_VERK_9`).
   - "Opslaan" button calls `updateAccount(id, { name, code, type, btw_code })` then re-fetches accounts, clears `editingId`.
   - "Annuleren" button clears `editingId` without saving.
   - Show inline validation: code must match `/^\d{4}$/`, name required.

6. **Delete (D-03, D-04):** "Verwijderen" button calls `softDeleteAccount(id)`. On success, re-fetch accounts. On error, show the Dutch error message from the thrown `Error` in an inline toast (same pattern as SettingsPage: fixed bottom-right, disappears after 3 s).

7. **Create form:** Toggled by "Nieuwe rekening" button — sets `showCreateForm` state. When open, render a horizontal form row above the table (or below the heading):
   - `<input>` for `code` (4-digit, required), `<input>` for `name` (required), `<select>` for `type`, `<select>` for `btw_code` (optional).
   - "Aanmaken" button calls `createAccount({ code, name, type, btw_code })`. On success: re-fetch, clear form, close.
   - "Sluiten" button closes the form without saving.
   - On error (e.g. duplicate code): show Dutch error in the toast.

8. **Toast pattern** (copy exactly from SettingsPage pattern):
   ```tsx
   const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
   function showToast(message: string, type: 'success' | 'error') {
     setToast({ message, type });
     setTimeout(() => setToast(null), 3000);
   }
   ```

**Minimal Tailwind structure for the table:**
```tsx
<div className="max-w-5xl mx-auto p-6">
  <div className="flex items-center justify-between mb-6">
    <h1 className="text-xl font-semibold text-gray-900">Rekeningschema</h1>
    <button onClick={() => setShowCreateForm(v => !v)} className="...">Nieuwe rekening</button>
  </div>

  {/* Create form — shown when showCreateForm=true */}

  <div className="border border-gray-200 rounded-lg overflow-hidden">
    <table className="w-full text-sm">
      <thead className="bg-gray-50 border-b border-gray-200">
        <tr>
          <th className="px-4 py-3 text-left font-medium text-gray-600">Code</th>
          <th className="px-4 py-3 text-left font-medium text-gray-600">Naam</th>
          <th className="px-4 py-3 text-left font-medium text-gray-600">Type</th>
          <th className="px-4 py-3 text-left font-medium text-gray-600">BTW-code</th>
          <th className="px-4 py-3 text-right font-medium text-gray-600">Acties</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {accounts.filter(a => a.is_active === 1).map(account => (
          editingId === account.id
            ? <EditRow key={account.id} account={account} onSave={...} onCancel={...} />
            : <ViewRow key={account.id} account={account} onEdit={...} onDelete={...} />
        ))}
      </tbody>
    </table>
  </div>

  {/* Toast */}
</div>
```

Use sub-components `ViewRow` and `EditRow` defined in the same file for clarity.

**Button styles (consistent with SettingsPage pattern):**
- Primary (Opslaan/Aanmaken): `bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded`
- Secondary (Annuleren/Sluiten): `border border-gray-300 text-gray-700 text-xs px-3 py-1.5 rounded hover:bg-gray-50`
- Danger (Verwijderen): `text-red-600 hover:text-red-800 text-xs px-3 py-1.5`

---

### Task 2: `AccountPicker` — searchable dropdown component

Create `src/components/accounts/AccountPicker.tsx`.

This component is used by the journal entry form in P4. Build it standalone and correct.

**Props interface:**
```typescript
interface AccountPickerProps {
  accounts: Account[];           // pre-loaded list (caller provides)
  value: number | null;          // currently selected account id
  onChange: (id: number) => void;
  placeholder?: string;          // default: "Zoek rekening…"
  disabled?: boolean;
}
```

**Behaviour:**
1. Display: shows `"code — naam"` for the selected account (e.g., `"1010 — Bank betaalrekening"`). If nothing selected, shows placeholder text in `text-gray-400`.
2. Clicking the display area opens a dropdown panel below the input.
3. Dropdown contains a search `<input type="text">` at the top. User types to filter accounts. Filter matches `code` OR `name` (case-insensitive, using `toLowerCase().includes(...)`).
4. Below the search input, a scrollable list (`max-h-48 overflow-y-auto`) of matching accounts, each rendered as `"code — naam"`. Active accounts only.
5. Clicking an account item calls `onChange(account.id)`, closes the dropdown, clears the search.
6. Pressing `Escape` closes the dropdown without selecting.
7. Clicking outside the component closes it — implement with a `useEffect` that adds a `mousedown` listener on `document` when open, removes it when closed.
8. Tab/focus: the display div has `tabIndex={0}` and opens on `onKeyDown` Enter/Space.

**Implementation skeleton:**
```typescript
import { useState, useEffect, useRef } from 'react';
import type { Account } from '@/lib/accounts';

export function AccountPicker({ accounts, value, onChange, placeholder = 'Zoek rekening…', disabled }: AccountPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = accounts.find(a => a.id === value) ?? null;

  const filtered = accounts.filter(a =>
    a.is_active === 1 &&
    (a.code.toLowerCase().includes(search.toLowerCase()) ||
     a.name.toLowerCase().includes(search.toLowerCase()))
  );

  // Click-outside to close
  useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  function handleSelect(account: Account) {
    onChange(account.id);
    setOpen(false);
    setSearch('');
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <div
        tabIndex={disabled ? -1 : 0}
        role="combobox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); !disabled && setOpen(v => !v); } if (e.key === 'Escape') setOpen(false); }}
        className={`flex items-center justify-between border rounded px-3 py-1.5 text-sm cursor-pointer bg-white
          ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500'}
          ${open ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-300'}`}
      >
        <span className={selected ? 'text-gray-900' : 'text-gray-400'}>
          {selected ? `${selected.code} — ${selected.name}` : placeholder}
        </span>
        <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded shadow-lg">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && (setOpen(false), setSearch(''))}
              placeholder="Typ om te zoeken…"
              className="w-full text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <ul className="max-h-48 overflow-y-auto py-1" role="listbox">
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-400">Geen rekeningen gevonden</li>
            )}
            {filtered.map(account => (
              <li
                key={account.id}
                role="option"
                aria-selected={account.id === value}
                onClick={() => handleSelect(account)}
                className={`px-3 py-2 text-sm cursor-pointer
                  ${account.id === value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                <span className="font-mono text-xs text-gray-500 mr-2">{account.code}</span>
                {account.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
```

---

## Verification

1. **TypeScript compiles:**
   ```bash
   npx tsc --noEmit
   ```

2. **Components exist:**
   ```bash
   ls src/components/accounts/
   # AccountsPage.tsx  AccountPicker.tsx
   ```

3. **No external dropdown dependencies introduced:**
   ```bash
   git diff package.json
   # Must show no new dependencies
   ```

4. **Manual functional check** (after P3 wires the route):
   - Navigate to `#/accounts` — table shows 51 seeded accounts.
   - Click "Bewerken" on "Kas" (1000, is_system=1): only name field editable, no code/type/btw selects visible.
   - Click "Bewerken" on a non-system account (e.g., "0100"): code, name, type, btw_code all editable.
   - Click "Verwijderen" on a system account: button not rendered (not applicable, since UI only shows it for non-system).
   - Click "Nieuwe rekening" → fill in code "9100", name "Test rekening", type "EXPENSE" → "Aanmaken" → row appears in list.
   - Click "Verwijderen" on the newly created "9100" → it disappears from the active list.
   - Verify Dutch error: create an account, then (in SQLite tool or after P4 is done) add a split for it, then try to delete → toast shows "Dit account heeft boekingen; verwijderen niet mogelijk."

5. **AccountPicker isolation check:** Import `AccountPicker` in browser devtools or in a simple wrapper — it renders, filters on keypress, and fires `onChange` with the correct `id`.

---

## Threat Model

| Risk | Mitigation |
|------|------------|
| Inline edit exposes code change on system accounts | `updateAccount()` in `accounts.ts` re-fetches `is_system` from DB and ignores code/btw_code changes — UI restriction is defence-in-depth only. |
| XSS via account name/code in rendered JSX | React escapes all string values in JSX by default. No `dangerouslySetInnerHTML` used. |
| Open dropdown left dangling when component unmounts | `useEffect` cleanup removes the `mousedown` listener when `open` becomes false or component unmounts. |
| Create form submits with empty code/name | Client-side validation checks `code.match(/^\d{4}$/)` and `name.trim().length > 0` before calling `createAccount`. DB UNIQUE constraint is the backstop. |
| Concurrent edit clicks on two rows | `editingId` is a single `number | null` value — only one row can be in edit mode at a time. |
