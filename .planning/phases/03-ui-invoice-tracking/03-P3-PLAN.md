# Phase 3 — Wave 2b: Invoice Page

## Goal

Implement the complete Facturen page — Verzonden/Ontvangen tabs, inline invoice form with BTW auto-calculation and journal-entry linking, inline edit, and soft-delete confirmation — consuming the data layer from Wave 1.

## Dependencies

- **03-P1-PLAN.md** (Wave 1) — requires `src/lib/invoices.ts`, `src/components/facturen/TransactionPicker.tsx`
- **03-P2-PLAN.md** (Wave 2a) — requires `AppShell.tsx` to add "Facturen" sidebar nav item. P3 adds the `facturen` route + `FacturenPage` import to `App.tsx` (after the component file exists).

## Context

**Decisions in effect:**
- D-05: Single `#/facturen` page; Verzonden/Ontvangen tabs; default tab = Verzonden
- D-06: Inline form above list — click "+ Factuur toevoegen" to expand; inline edit on row (edit button expands InvoiceForm pre-filled inline, not in a modal)
- D-07: Fields: `factuurnummer` (text), `date` (date), counterparty label = "Klant" for SENT / "Leverancier" for RECEIVED, `excl_amount_cents` (Dutch comma input), `btw_rate_pct` dropdown (0/9/21%), `btw_amount_cents` (auto-calc read-only), `transaction_id` (optional picker)
- D-08: BTW auto-calc: `new Decimal(exclCents).mul(ratePct).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()`
- D-09: Soft delete invoices (`is_deleted = 1`); Dutch confirm dialog: `window.confirm('Factuur ${inv.factuurnummer} verwijderen? De factuur blijft bewaard in het archief.')`
- D-10: TransactionPicker shows active FY journal entries; sets `invoices.transaction_id` FK
- D-11: Link optional at create time; editable later (edit button opens InvoiceForm with current `transaction_id`)
- D-12: 🔗 icon when `transaction_id` is non-null; `"–"` when null

**Facturen FY filter:**
Filter invoices to `activeFiscalYear.start_date` / `activeFiscalYear.end_date` by passing `dateRange` to `getInvoices()`. Reload on `activeFiscalYear` change (same pattern as `JournalPage`).

**TransactionPicker data source:**
Load transactions with `getTransactions(activeFiscalYear.id)` from `src/lib/transactions.ts`. Map `TransactionWithSplits[]` → `TransactionSummary[]` (pick `id`, `reference`, `date`, `description`).

**BTW calc trigger:**
Recalculate `btw_amount_cents` whenever `exclInput` (the raw Dutch-comma string) or `btwRatePct` changes in `InvoiceForm`. Parse with `parseDutchAmountToCents`; if parsing throws, set `btw_amount_cents` to 0 and do not show an error yet (only validate on submit).

**Critical constraints:**
- P3 creates two new files (`InvoiceForm.tsx`, `FacturenPage.tsx`) and makes one addition to `App.tsx` (FacturenPage import + facturen route — done last, after the component exists)
- Do **not** modify `AppShell.tsx` or any file outside `src/components/facturen/` and `src/App.tsx`
- All money display via `formatCents` from `src/lib/format.ts`
- All money input parsing via `parseDutchAmountToCents` from `src/lib/format.ts`
- Dutch locale throughout — labels, error messages, empty states
- Tab switch must reset `showForm` and `editingId` to avoid a Verzonden form staying visible on the Ontvangen tab

**Files to read before starting:**
- `src/lib/invoices.ts` (P1) — `Invoice`, `CreateInvoiceInput`, `UpdateInvoiceInput`, all functions
- `src/components/facturen/TransactionPicker.tsx` (P1) — `TransactionSummary`, `TransactionPicker` component
- `src/lib/format.ts` — `parseDutchAmountToCents`, `formatCents`
- `src/lib/transactions.ts` — `getTransactions`, `TransactionWithSplits`
- `src/contexts/FiscalYearContext.tsx` — `useFiscalYear()`, `FiscalYear`
- `src/components/journal/JournalPage.tsx` — pattern for reload-on-FY-change, toast, loading state

---

## Tasks

### Task 1: `src/components/facturen/InvoiceForm.tsx`

Inline form component used for both create and edit. It is **not** a modal; it renders in the normal document flow above or within the list.

**Props:**
```typescript
interface InvoiceFormProps {
  direction: InvoiceDirection;
  initial?: Invoice | null;              // null/undefined = create mode; Invoice = edit mode
  transactions: TransactionSummary[];    // for TransactionPicker
  onSave: () => void;                    // called after successful save; caller reloads list
  onCancel: () => void;
}
```

**Local state:**
```typescript
const [factuurnummer, setFactuurnummer] = useState(initial?.factuurnummer ?? '');
const [date, setDate]                   = useState(initial?.date ?? new Date().toISOString().slice(0, 10));
const [counterparty, setCounterparty]   = useState(initial?.counterparty ?? '');
const [exclInput, setExclInput]         = useState(
  initial ? (initial.excl_amount_cents / 100).toFixed(2).replace('.', ',') : ''
);
const [btwRatePct, setBtwRatePct]       = useState<0 | 9 | 21>(initial?.btw_rate_pct ?? 21);
const [btwCents, setBtwCents]           = useState<number>(initial?.btw_amount_cents ?? 0);
const [transactionId, setTransactionId] = useState<number | null>(initial?.transaction_id ?? null);
const [saving, setSaving]               = useState(false);
const [error, setError]                 = useState<string | null>(null);
```

**BTW auto-calc effect — runs when `exclInput` or `btwRatePct` changes:**
```typescript
useEffect(() => {
  try {
    const cents = parseDutchAmountToCents(exclInput);
    const btw   = new Decimal(cents)
      .mul(btwRatePct)
      .div(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
    setBtwCents(btw);
  } catch {
    setBtwCents(0);
  }
}, [exclInput, btwRatePct]);
```

**Submit handler:**
```typescript
async function handleSubmit() {
  // Validate
  if (!factuurnummer.trim()) { setError('Factuurnummer is verplicht.'); return; }
  if (!date)                 { setError('Datum is verplicht.'); return; }
  if (!counterparty.trim())  { setError(direction === 'SENT' ? 'Klant is verplicht.' : 'Leverancier is verplicht.'); return; }

  let exclCents: number;
  try {
    exclCents = parseDutchAmountToCents(exclInput);
  } catch (e) {
    setError(e instanceof Error ? e.message : 'Ongeldig bedrag.');
    return;
  }

  setSaving(true);
  setError(null);
  try {
    if (initial?.id) {
      await updateInvoice(initial.id, {
        factuurnummer,
        date,
        counterparty,
        excl_amount_cents: exclCents,
        btw_amount_cents: btwCents,
        btw_rate_pct: btwRatePct,
        transaction_id: transactionId,  // key always present → D-11 unlink works
      });
    } else {
      await createInvoice({
        direction,
        factuurnummer,
        date,
        counterparty,
        excl_amount_cents: exclCents,
        btw_amount_cents: btwCents,
        btw_rate_pct: btwRatePct,
        transaction_id: transactionId,
      });
    }
    onSave();
  } catch (e) {
    setError(e instanceof Error ? e.message : 'Opslaan mislukt.');
  } finally {
    setSaving(false);
  }
}
```

**Rendered form layout** (inside a `<div className="border border-gray-200 rounded-lg p-4 bg-gray-50 mb-4 space-y-3">`):

- Row 1: Factuurnummer (text, full width on mobile, ~1/3 on desktop) | Datum (date input) | Klant/Leverancier (text, flex-1)
- Row 2: Excl. BTW (Dutch comma input, ~1/4) | BTW-tarief (select: 0%, 9%, 21%) | BTW-bedrag (read-only, shows `formatCents(btwCents)`) | Totaal (read-only, shows `formatCents(exclCents + btwCents)`)
- Row 3: Koppel boeking (TransactionPicker, full width)
- Row 4: Error message (if any) | Cancel button | Save button (label "Opslaan", disabled while saving)

Make the BTW-bedrag and Totaal fields visually distinct (e.g., `bg-gray-100 text-gray-700`) to show they are read-only.

---

### Task 2: `src/components/facturen/FacturenPage.tsx`

Full page component with tabs, list, and form orchestration.

**State:**
```typescript
const { activeFiscalYear } = useFiscalYear();
const [tab, setTab]           = useState<InvoiceDirection>('SENT');
const [invoices, setInvoices] = useState<Invoice[]>([]);
const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
const [loading, setLoading]   = useState(false);
const [showForm, setShowForm] = useState(false);       // "+ Factuur toevoegen" is expanded
const [editingId, setEditingId] = useState<number | null>(null);  // which row is inline-edited
const [toast, setToast]       = useState<{ message: string; type: 'success' | 'error' } | null>(null);
```

**Reload function:**
```typescript
async function reload() {
  if (!activeFiscalYear) return;
  const dateRange = { from: activeFiscalYear.start_date, to: activeFiscalYear.end_date };
  const [invs, txs] = await Promise.all([
    getInvoices(tab, dateRange),
    getTransactions(activeFiscalYear.id),
  ]);
  setInvoices(invs);
  // Map TransactionWithSplits → TransactionSummary
  setTransactions(txs.map(t => ({ id: t.id, reference: t.reference, date: t.date, description: t.description })));
}
```

**useEffect hooks:**
```typescript
// Reload when FY or tab changes; reset form state
useEffect(() => {
  setShowForm(false);
  setEditingId(null);
  if (!activeFiscalYear) return;
  setLoading(true);
  reload()
    .catch(err => showToast(err instanceof Error ? err.message : 'Laden mislukt.', 'error'))
    .finally(() => setLoading(false));
}, [activeFiscalYear, tab]);
```

**Tab bar:**
```tsx
<div className="flex gap-1 border-b border-gray-200 mb-4">
  {(['SENT', 'RECEIVED'] as InvoiceDirection[]).map(t => {
    const labels: Record<InvoiceDirection, string> = { SENT: 'Verzonden', RECEIVED: 'Ontvangen' };
    return (
      <button
        key={t}
        onClick={() => setTab(t)}
        className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors
          ${tab === t
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-gray-500 hover:text-gray-700'}`}
      >
        {labels[t]}
      </button>
    );
  })}
</div>
```

**Invoice list table — columns:**
```
Factuurnummer | Datum | Klant/Leverancier | Excl. BTW | BTW | Totaal | Koppeling | Acties
```

- **Totaal**: `formatCents(inv.excl_amount_cents + inv.btw_amount_cents)`
- **Koppeling (D-12)**: `inv.transaction_id !== null ? '🔗' : '–'`; wrap 🔗 in a `<span title="Gekoppeld aan boeking">` for tooltip
- **Acties**: `Bewerken` button (sets `editingId = inv.id`, closes `showForm`) | `Verwijderen` button

**Inline edit pattern:**
```tsx
{invoices.map(inv => (
  editingId === inv.id
    ? (
      <tr key={inv.id}>
        <td colSpan={8} className="px-4 py-2">
          <InvoiceForm
            direction={tab}
            initial={inv}
            transactions={transactions}
            onSave={() => { setEditingId(null); showToast('Factuur bijgewerkt.', 'success'); reload(); }}
            onCancel={() => setEditingId(null)}
          />
        </td>
      </tr>
    )
    : (
      <tr key={inv.id} className="hover:bg-gray-50">
        {/* ... normal row cells ... */}
      </tr>
    )
))}
```

**Soft delete (D-09):**
```typescript
async function handleDelete(inv: Invoice) {
  if (!window.confirm(`Factuur ${inv.factuurnummer} verwijderen? De factuur blijft bewaard in het archief.`)) return;
  try {
    await softDeleteInvoice(inv.id);
    showToast('Factuur verwijderd.', 'success');
    await reload();
  } catch (e) {
    showToast(e instanceof Error ? e.message : 'Verwijderen mislukt.', 'error');
  }
}
```

**"+ Factuur toevoegen" button and inline form:**
```tsx
{/* Button — hides if form already open or a row is being edited */}
{!showForm && editingId === null && (
  <button
    onClick={() => setShowForm(true)}
    className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
  >
    + Factuur toevoegen
  </button>
)}

{/* Inline add-form above the list */}
{showForm && (
  <InvoiceForm
    direction={tab}
    initial={null}
    transactions={transactions}
    onSave={() => { setShowForm(false); showToast('Factuur opgeslagen.', 'success'); reload(); }}
    onCancel={() => setShowForm(false)}
  />
)}
```

**Empty state:**
```tsx
{invoices.length === 0 && !loading && (
  <tr>
    <td colSpan={8} className="px-4 py-8 text-center text-sm text-gray-400">
      Geen facturen gevonden.
    </td>
  </tr>
)}
```

**No-FY guard** (same pattern as JournalPage):
```tsx
if (!activeFiscalYear) {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
    </div>
  );
}
```

**Page header:**
```tsx
<div className="max-w-5xl mx-auto p-6">
  <h1 className="text-xl font-bold text-gray-900 mb-4">Facturen</h1>
  {/* tab bar */}
  {/* + Factuur toevoegen button */}
  {/* inline add-form */}
  {/* table */}
  {/* toast */}
</div>
```

Toast uses the same pattern as `JournalPage` and `AccountsPage` (fixed bottom-right, auto-dismiss after 3 s, green/red background).

---

### Task 3: Wire `src/App.tsx` — add `FacturenPage` import and `facturen` route

**After** Tasks 1 and 2 are complete (FacturenPage.tsx exists), add to `src/App.tsx`:

Add import alongside existing page imports:
```typescript
import { FacturenPage } from './components/facturen/FacturenPage';
```

Inside the `<Route path="/" element={<AppShell />}>` block, add after the `grootboek/:accountId` route (added by P2):
```tsx
<Route path="facturen" element={<FacturenPage />} />
```

The final route block after both P2 and P3 complete:
```tsx
<Route path="/" element={<AppShell />}>
  <Route index element={<Navigate to="/journal" replace />} />
  <Route path="journal"                element={<JournalPage />} />
  <Route path="accounts"               element={<AccountsPage />} />
  <Route path="grootboek/:accountId"   element={<GrootboekPage />} />
  <Route path="facturen"               element={<FacturenPage />} />
  <Route path="instellingen"           element={<SettingsPage />} />
</Route>
```

Run `npx tsc --noEmit` after this task — must exit 0.

---

## Verification

1. **TypeScript compiles without errors:**
   ```
   npx tsc --noEmit
   ```

2. **App.tsx wiring present:**
   ```
   grep "FacturenPage\|facturen" src/App.tsx
   ```
   Expected: two matches — the import line and the `<Route path="facturen">` element.

3. **Only expected files modified by P3:**
   ```
   git diff --name-only
   ```
   Expected: `src/components/facturen/InvoiceForm.tsx`, `src/components/facturen/FacturenPage.tsx`, and `src/App.tsx` (facturen route addition only).

3. **BTW auto-calc formula present and correct:**
   ```
   grep "ROUND_HALF_UP" src/components/facturen/InvoiceForm.tsx
   ```
   Expected: one match on the `toDecimalPlaces` line.

4. **Soft-delete confirmation uses Dutch text:**
   ```
   grep "verwijderd\|archief" src/components/facturen/FacturenPage.tsx
   ```
   Expected: ≥ 2 matches.

5. **Manual smoke test (run `npm run tauri dev`):**
   - Click "Facturen" in sidebar → FacturenPage renders, default tab = Verzonden
   - Click "+ Factuur toevoegen" → InvoiceForm expands above the list
   - Fill in factuurnummer, datum, klant, excl. BTW (e.g. `100,00`), select BTW 21% → BTW-bedrag auto-updates to `€ 21,00`, Totaal shows `€ 121,00`
   - Save → form collapses, invoice appears in list with correct values
   - 🔗 column shows `"–"` for unlinked invoice
   - Click Bewerken on a row → InvoiceForm pre-fills; change TransactionPicker to an entry → save → 🔗 appears
   - Click Verwijderen → Dutch confirm dialog; confirm → invoice disappears from list
   - Switch to Ontvangen tab → empty list, label changes to "Leverancier"
   - Switch FY in sidebar → list reloads for new FY, form closes

## Threat Model

| Risk | Description | Mitigation |
|------|-------------|------------|
| BTW calc float error | Using `Number * rate / 100` would produce float rounding errors on large amounts | `decimal.js` used for all BTW arithmetic (D-08); result converted to integer cents before storing |
| Duplicate factuurnummer | No DB UNIQUE constraint on `factuurnummer`; user could save same number twice | Out of scope for this phase (noted for future validation layer); display field label makes intent clear |
| Form state leak across tabs | Switching from Verzonden to Ontvangen while form is open could show a Verzonden form on Ontvangen tab | `useEffect` on `tab` change calls `setShowForm(false)` and `setEditingId(null)` before reload |
| Unlink race condition | User opens edit, clears TransactionPicker, saves — `updateInvoice` must write `transaction_id: null` | `transaction_id` key is always present in `UpdateInvoiceInput` object sent from `handleSubmit`; D-11 key-presence check in `updateInvoice` ensures null is persisted |
| XSS via invoice data | `factuurnummer`, `counterparty`, `description` rendered in JSX | React JSX escapes string interpolations; no `dangerouslySetInnerHTML` used |
