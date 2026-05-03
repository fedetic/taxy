# Phase 3 — Wave 2a: Grootboek Page + Navigation Wiring

## Goal

Implement the full Grootboek ledger view for a single account (date-filtered, running balance, breadcrumb), wire account-row click-through on the Rekeningen page, and add the new routes and nav item to `App.tsx` / `AppShell.tsx`.

## Dependencies

- **03-P1-PLAN.md** (Wave 1) — requires `src/lib/grootboek.ts`, `src/lib/datePresets.ts`

## Context

**Decisions in effect:**
- D-01: Grootboek reached by clicking account row → `#/grootboek/:accountId`
- D-02: Preset buttons (Dit boekjaar / Dit kwartaal / Deze maand) + custom from/to date inputs; presets and custom are mutually exclusive; default = Dit boekjaar
- D-03: Splits table columns: `date | omschrijving | debet | credit | saldo`; single signed `running_balance`; positive = debit balance; show debet amount when `amount_cents > 0`, credit amount when `amount_cents < 0`, blank in the other column
- D-04: "← Rekeningen" breadcrumb/back link at top-left of the Grootboek page
- D-05: "Facturen" nav item added to sidebar (this plan owns `AppShell.tsx`)

**AccountsPage row-click guard (from research):**
- Add `onClick` to the `<tr>` in the `ViewRow` sub-component
- Guard: `if ((e.target as Element).closest('button')) return;` — prevents navigate when user clicks Bewerken or Verwijderen
- Add `onNavigate: () => void` prop to `ViewRowProps`; pass it from `AccountsPage` via `useNavigate()`
- Add `cursor-pointer` to `<tr>` className (the existing `hover:bg-gray-50` stays)

**Critical constraints:**
- `App.tsx` **owns** the route addition for `grootboek/:accountId` only — the `facturen` route is added by P3 (after P3 creates FacturenPage, avoiding a compile-time import-before-file-exists error)
- `AppShell.tsx` nav item added here — P3 does not touch it
- `GrootboekPage` must guard against a missing `activeFiscalYear` (show Dutch loading message)
- Date preset state machine: one of `{ preset: DatePreset | null; customFrom: string; customTo: string }` — selecting a preset sets `preset` and clears custom inputs; editing a custom date clears `preset` (set to null)
- Initialise date range from `getPresetRange('year', activeFiscalYear)` once the FY is available
- `getAccounts()` (not `getActiveAccounts()`) for the breadcrumb — deactivated accounts may still have splits; their name should still display
- Money display via `formatCents` from `src/lib/format.ts`
- Dutch empty state: `"Geen boekingen gevonden voor deze periode."`

**Files to read before starting:**
- `src/lib/grootboek.ts` (created in P1) — `GrootboekEntry` interface, `getGrootboekEntries`
- `src/lib/datePresets.ts` (created in P1) — `DatePreset`, `getPresetRange`
- `src/lib/accounts.ts` — `getAccounts`, `Account` interface
- `src/components/accounts/AccountsPage.tsx` — `ViewRowProps`, `ViewRow` component, how `<tr>` is rendered
- `src/App.tsx` — current route structure to extend
- `src/components/layout/AppShell.tsx` — current `navItems` array to extend
- `src/contexts/FiscalYearContext.tsx` — `useFiscalYear()` hook, `FiscalYear` type

---

## Tasks

### Task 1: `src/components/grootboek/GrootboekPage.tsx`

Create the directory `src/components/grootboek/` and the page component.

**State shape:**
```typescript
type DatePresetState = {
  preset: DatePreset | null;  // null = custom range active
  customFrom: string;         // YYYY-MM-DD, empty string when preset is active
  customTo: string;           // YYYY-MM-DD, empty string when preset is active
};
```

**Initialisation (in `useEffect` keyed on `activeFiscalYear`):**
```typescript
// When activeFiscalYear becomes available, default to 'year' preset
const range = getPresetRange('year', activeFiscalYear);
setDateState({ preset: 'year', customFrom: '', customTo: '' });
setFrom(range.from);
setTo(range.to);
// then load entries
```

Or track `from`/`to` strings directly alongside the preset:
```typescript
const [preset, setPreset]       = useState<DatePreset | null>('year');
const [from, setFrom]           = useState('');
const [to, setTo]               = useState('');
```
Selecting a preset button:
```typescript
const range = getPresetRange(p, activeFiscalYear);
setPreset(p);
setFrom(range.from);
setTo(range.to);
```
Editing a custom date input:
```typescript
setPreset(null);
setFrom(newFrom); // or setTo(newTo)
```
The button is disabled/not-yet-loaded if `activeFiscalYear` is null.

**Account name for breadcrumb:**
```typescript
const [accountName, setAccountName] = useState<string | null>(null);
// ...
const accounts = await getAccounts();
const found = accounts.find(a => a.id === numericAccountId);
setAccountName(found?.name ?? `Rekening ${numericAccountId}`);
```

**Rendered table structure (D-03):**
```
date | omschrijving | debet | credit | saldo
```
- `debet`: `amount_cents > 0`  → `formatCents(amount_cents)`, else `""`
- `credit`: `amount_cents < 0` → `formatCents(Math.abs(amount_cents))`, else `""`
- `saldo`: `formatCents(running_balance)` — always shown, colour-coded:
  - `running_balance >= 0` → `text-gray-900`
  - `running_balance < 0`  → `text-red-600`
- `omschrijving`: show `entry.omschrijving`; if `entry.reference` is non-null, prefix with `#${entry.reference} `

**Back link (D-04):**
```tsx
<button onClick={() => navigate('/accounts')} className="text-sm text-blue-600 hover:text-blue-800">
  ← Rekeningen
</button>
```

**Preset buttons (D-02):**
```tsx
{(['year', 'quarter', 'month'] as DatePreset[]).map(p => {
  const labels: Record<DatePreset, string> = {
    year: 'Dit boekjaar', quarter: 'Dit kwartaal', month: 'Deze maand',
  };
  return (
    <button
      key={p}
      onClick={() => { /* set preset + range */ }}
      className={`px-3 py-1.5 text-sm rounded border
        ${preset === p
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'}`}
    >
      {labels[p]}
    </button>
  );
})}
```

Custom date inputs clear the preset (`setPreset(null)`) when changed.

**Load trigger:** `useEffect` on `[accountId, from, to]` (or re-run when FY-derived range changes). Guard: skip if `from` or `to` is empty.

**Empty state:**
```tsx
<tr>
  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
    Geen boekingen gevonden voor deze periode.
  </td>
</tr>
```

**No-FY guard:**
```tsx
if (!activeFiscalYear) {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
    </div>
  );
}
```

---

### Task 2: `src/components/accounts/AccountsPage.tsx` — add row click-through

**Changes only; do not alter any existing behaviour.**

1. Add import at the top:
   ```typescript
   import { useNavigate } from 'react-router-dom';
   ```

2. Extend `ViewRowProps` to add the nav callback:
   ```typescript
   interface ViewRowProps {
     account: Account;
     onEdit: (id: number) => void;
     onDelete: (id: number) => void;
     onNavigate: () => void;   // ← add this
   }
   ```

3. In `ViewRow`, change the `<tr>` opening tag:
   ```tsx
   // Before:
   <tr className="hover:bg-gray-50">

   // After:
   <tr
     className="hover:bg-gray-50 cursor-pointer"
     onClick={(e) => {
       if ((e.target as Element).closest('button')) return;
       onNavigate();
     }}
   >
   ```

4. In `AccountsPage` (the main component), call the hook:
   ```typescript
   const navigate = useNavigate();
   ```

5. Where `ViewRow` is rendered, pass the new prop:
   ```tsx
   <ViewRow
     account={account}
     onEdit={...}
     onDelete={...}
     onNavigate={() => navigate('/grootboek/' + account.id)}
   />
   ```

Do not change `EditRow` or any other part of the file.

---

### Task 3: `src/App.tsx` and `src/components/layout/AppShell.tsx` — routing + nav

**`src/App.tsx` — add GrootboekPage import and route only:**

Add this import alongside the existing page imports:
```typescript
import { GrootboekPage } from './components/grootboek/GrootboekPage';
```

Inside the `<Route path="/" element={<AppShell />}>` block, add after the existing routes:
```tsx
<Route path="grootboek/:accountId" element={<GrootboekPage />} />
```

The final route block should look like:
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="instellingen"           element={<SettingsPage />} />
</Route>
```

**Note:** The `facturen` route and `FacturenPage` import are added by P3 (after FacturenPage is created) to avoid importing a not-yet-existing file.

**`src/components/layout/AppShell.tsx` — add Facturen nav item (D-05):**

In the `navItems` array, add between `Rekeningen` and `Instellingen`:
```typescript
const navItems: NavItem[] = [
  { label: 'Dagboek',      to: '/journal' },
  { label: 'Rekeningen',   to: '/accounts' },
  { label: 'Facturen',     to: '/facturen' },   // ← add this
  { label: 'Instellingen', to: '/instellingen' },
];
```

No other changes to either file.

---

## Verification

1. **TypeScript compiles without errors:**
   ```
   npx tsc --noEmit
   ```

2. **Routes are registered in App.tsx:**
   ```
   grep "grootboek/:accountId" src/App.tsx
   ```
   Expected: one match (`grootboek/:accountId` route). The `facturen` route is added by P3.

3. **Nav item exists in AppShell.tsx:**
   ```
   grep "Facturen" src/components/layout/AppShell.tsx
   ```
   Expected: one match.

4. **Row click guard present in AccountsPage:**
   ```
   grep "closest('button')" src/components/accounts/AccountsPage.tsx
   ```
   Expected: one match.

5. **Manual smoke test (run `npm run tauri dev`):**
   - Open Rekeningen page → click any account row (not the Bewerken/Verwijderen buttons) → browser hash changes to `#/grootboek/{id}` → GrootboekPage renders with account name in breadcrumb
   - Click Bewerken on a row → edit form opens; does NOT navigate away
   - "← Rekeningen" link returns to `/accounts`
   - Preset buttons (Dit boekjaar / Dit kwartaal / Deze maand) each update the table
   - Custom date inputs clear the active preset button highlight
   - "Facturen" appears in the sidebar (added by P2); clicking it will navigate to `#/facturen` once P3 wires the route
   - Debet/credit columns: positive splits show amount in Debet column, blank in Credit; negative splits reverse; Saldo column always shows running total

## Threat Model

| Risk | Description | Mitigation |
|------|-------------|------------|
| Invalid accountId in URL | User manually types non-numeric ID in hash URL | Parse with `parseInt(accountId, 10)`; if `isNaN`, render Dutch error: "Ongeldige rekening." |
| XSS via omschrijving/counterparty | DB values rendered into JSX | React JSX escapes all string interpolations; no `dangerouslySetInnerHTML` used |
| Stale FY data after preset select | Preset uses `activeFiscalYear` from context; if user switches FY while on Grootboek, the preset range should update | `useEffect` keyed on `activeFiscalYear` resets to 'year' preset and reloads entries |
| Click-through guard bypass | Touch events may not trigger `closest('button')` guard correctly | Guard uses `e.target as Element` cast which is safe for both mouse and touch; `closest` is available on all Element subtypes |
