# Phase 2 — Wave 3: Journal Entry Form

## Goal

Replace the `JournalPage` stub with a complete double-entry journal page: a transaction list with soft-delete, and a full inline journal entry form with a dynamic splits table, D/C toggle, Dutch amount input, live Σ=0 balance display, fiscal-year date validation, and auto-generated reference numbers.

## Dependencies

- **P1**: `src/lib/transactions.ts` (`TransactionWithSplits`, `Split`, `SplitInput`, `getTransactions`, `createJournalEntry`, `updateJournalEntry`, `softDeleteTransaction`), `src/lib/format.ts` (`parseDutchAmountToCents`, `formatCents`), `src/lib/accounts.ts` (`getActiveAccounts`, `Account`)
- **P2**: `src/components/accounts/AccountPicker.tsx` (used in the splits table)
- **P3**: `src/contexts/FiscalYearContext.tsx` (`useFiscalYear`, `FiscalYear`) — journal page reads `activeFiscalYear` to scope queries and validate dates

## Context

**Decisions in effect:**
- D-05: Single table of split rows, D/C toggle per row, min 2 rows, live Σ=0 display, submit disabled when Σ≠0
- D-06: Amount input uses Dutch comma decimal ("123,45"); converted to cents via `parseDutchAmountToCents` on submit
- D-07: Account picker per row — use `AccountPicker` from P2
- D-08: Inline edit — clicking "Bewerken" on a transaction row opens the form inline (same page, no modal)
- D-12: Journal date must fall within active fiscal year's `start_date`..`end_date` range; validate before submit
- D-13: Description: free text, max 255 chars, required
- D-14: Reference auto-generated in `createJournalEntry()` (sequential integer within fiscal year); shown read-only in the form after save; not editable
- D-15: Debit = positive cents, Credit = negative cents; Σ per transaction MUST = 0

**Critical constraints:**
- Use `useFiscalYear()` to get `activeFiscalYear`; if `null` (context loading), show "Selecteer een boekjaar" message and do not render the form
- Date input: HTML `<input type="date">` (ISO format `YYYY-MM-DD` natively); set `min` and `max` attributes to fiscal year `start_date` / `end_date`
- D/C toggle: each split row stores a `side: 'D' | 'C'`. The displayed amount field is always positive. On submit, `amount_cents` = `parseDutchAmountToCents(input)` for D side, `-parseDutchAmountToCents(input)` for C side.
- Σ is computed as `sum of signed amount_cents` (debit positive + credit negative). Display `formatCents(sum)`. Submit button disabled when `sum !== 0`.
- When an account with a `btw_code` is selected in a split row, auto-populate the split's `btw_code` with the account's `btw_code`. Show it as a read-only text badge next to the account picker.
- No shadcn/ui — plain HTML + Tailwind
- Soft delete on transactions: calls `softDeleteTransaction(id)` — sets `is_deleted=1`, re-fetches list

**Files to read before starting:**
- `src/lib/transactions.ts` — `TransactionWithSplits`, `Split`, `SplitInput`, `CreateJournalEntryInput`, `getTransactions`, `createJournalEntry`, `updateJournalEntry`, `softDeleteTransaction`
- `src/lib/format.ts` — `parseDutchAmountToCents`, `formatCents`
- `src/lib/accounts.ts` — `Account`, `getActiveAccounts`
- `src/components/accounts/AccountPicker.tsx` — props interface, import path
- `src/contexts/FiscalYearContext.tsx` — `useFiscalYear`, `FiscalYear` type
- `src/components/settings/SettingsPage.tsx` — toast pattern, button styles

---

## Tasks

### Task 1: `JournalPage` — transaction list with soft delete

Replace the stub at `src/components/journal/JournalPage.tsx` entirely.

The `JournalPage` component manages two top-level states:
- `transactions: TransactionWithSplits[]` — loaded from DB for the active fiscal year
- `showForm: boolean` — whether the "new entry" form is open
- `editingId: number | null` — which transaction is being edited inline (null = none)

**Data loading:**
```typescript
const { activeFiscalYear } = useFiscalYear();

useEffect(() => {
  if (!activeFiscalYear) return;
  setLoading(true);
  getTransactions(activeFiscalYear.id)
    .then(setTransactions)
    .catch(err => showToast(err.message, 'error'))
    .finally(() => setLoading(false));
}, [activeFiscalYear]);
```

When `activeFiscalYear` changes (user switches year in sidebar — D-11), the `useEffect` re-fires automatically and reloads the correct year's transactions.

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│  Dagboek                          [+ Nieuwe boeking]    │
├─────────────────────────────────────────────────────────┤
│  [JournalEntryForm — shown when showForm=true]          │
├──────┬───────────────────────┬────────┬────────────────┤
│ Ref  │ Omschrijving          │ Datum  │ Acties         │
├──────┼───────────────────────┼────────┼────────────────┤
│ 1    │ Verkoop dienst A      │ 2025-… │ [Bewerken][✕]  │
│      │  ↳ 1010 Bank +€100   │        │                │
│      │  ↳ 5000 Omzet  -€100 │        │                │
```

**Transaction list row (view mode):**
- Show `reference` | `description` (max 60 chars, ellipsis) | `date` | Acties
- Below the header row, render the splits indented: `"code naam (+/-)€ bedrag"` for each split
  - Positive `amount_cents` = Debit → show as `formatCents(amount_cents)` in green text
  - Negative `amount_cents` = Credit → show as `formatCents(Math.abs(amount_cents))` in red text with `(C)` label
- "Bewerken" button: sets `editingId = transaction.id`, closes `showForm` if open
- "✕" (delete) button: confirm with `window.confirm('Boeking verwijderen?')`, then `softDeleteTransaction(id)`, re-fetch

**Inline edit mode:** When `editingId === transaction.id`, render `<JournalEntryForm>` in place of the transaction row (see Task 2 for the form).

**Guard for null active fiscal year:**
```tsx
if (!activeFiscalYear) {
  return (
    <div className="max-w-5xl mx-auto p-6">
      <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
    </div>
  );
}
```

**Full component structure:**
```typescript
export function JournalPage() {
  const { activeFiscalYear } = useFiscalYear();
  const [transactions, setTransactions] = useState<TransactionWithSplits[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function reload() {
    if (!activeFiscalYear) return;
    const [txs, accs] = await Promise.all([
      getTransactions(activeFiscalYear.id),
      getActiveAccounts(),
    ]);
    setTransactions(txs);
    setAccounts(accs);
  }

  useEffect(() => {
    if (!activeFiscalYear) return;
    setLoading(true);
    reload().catch(err => showToast(err.message, 'error')).finally(() => setLoading(false));
    // Reset form state when year changes
    setShowForm(false);
    setEditingId(null);
  }, [activeFiscalYear]);

  if (!activeFiscalYear) {
    return <div className="max-w-5xl mx-auto p-6"><p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p></div>;
  }

  async function handleDelete(id: number) {
    if (!window.confirm('Boeking verwijderen? De boeking blijft bewaard in het archief.')) return;
    try {
      await softDeleteTransaction(id);
      showToast('Boeking verwijderd.', 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verwijderen mislukt.', 'error');
    }
  }

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Dagboek</h1>
          <p className="text-xs text-gray-400 mt-0.5">Boekjaar {activeFiscalYear.year}</p>
        </div>
        <button
          onClick={() => { setShowForm(v => !v); setEditingId(null); }}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-2 rounded font-medium"
        >
          {showForm ? 'Sluiten' : '+ Nieuwe boeking'}
        </button>
      </div>

      {/* New entry form */}
      {showForm && (
        <JournalEntryForm
          accounts={accounts}
          fiscalYear={activeFiscalYear}
          onSave={async () => { setShowForm(false); await reload(); showToast('Boeking opgeslagen.', 'success'); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Transaction list */}
      {loading ? (
        <p className="text-gray-400 text-sm">Laden…</p>
      ) : transactions.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-lg p-8 text-center">
          <p className="text-gray-400 text-sm">Geen boekingen in {activeFiscalYear.year}.</p>
        </div>
      ) : (
        <div className="border border-gray-200 rounded-lg overflow-hidden divide-y divide-gray-100">
          {transactions.map(tx => (
            editingId === tx.id ? (
              <div key={tx.id} className="p-4 bg-blue-50">
                <JournalEntryForm
                  accounts={accounts}
                  fiscalYear={activeFiscalYear}
                  initialData={tx}
                  onSave={async () => { setEditingId(null); await reload(); showToast('Boeking bijgewerkt.', 'success'); }}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            ) : (
              <div key={tx.id} className="p-4 hover:bg-gray-50">
                {/* Transaction row */}
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-3">
                      <span className="text-xs font-mono text-gray-400">#{tx.reference}</span>
                      <span className="text-sm font-medium text-gray-900 truncate">{tx.description}</span>
                      <span className="text-xs text-gray-400 flex-shrink-0">{tx.date}</span>
                    </div>
                    {/* Splits */}
                    <div className="mt-1 space-y-0.5">
                      {tx.splits.map(split => {
                        const acc = accounts.find(a => a.id === split.account_id);
                        const isDebit = split.amount_cents >= 0;
                        return (
                          <div key={split.id} className="flex items-center gap-2 text-xs text-gray-500 pl-4">
                            <span className="font-mono">{acc?.code ?? '?'}</span>
                            <span>{acc?.name ?? 'Onbekend'}</span>
                            <span className={`ml-auto font-mono ${isDebit ? 'text-green-700' : 'text-red-600'}`}>
                              {isDebit ? 'D ' : 'C '}{formatCents(Math.abs(split.amount_cents))}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex gap-2 ml-4 flex-shrink-0">
                    <button
                      onClick={() => { setEditingId(tx.id); setShowForm(false); }}
                      className="text-xs text-blue-600 hover:text-blue-800 px-2 py-1 border border-blue-200 rounded"
                    >Bewerken</button>
                    <button
                      onClick={() => handleDelete(tx.id)}
                      className="text-xs text-red-500 hover:text-red-700 px-2 py-1"
                    >✕</button>
                  </div>
                </div>
              </div>
            )
          ))}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50
          ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
```

---

### Task 2: `JournalEntryForm` — splits table with Σ=0 enforcement

Create `src/components/journal/JournalEntryForm.tsx`.

This component is rendered both for "new" (no `initialData`) and "edit" (with `initialData`) modes.

**Props interface:**
```typescript
interface JournalEntryFormProps {
  accounts: Account[];
  fiscalYear: FiscalYear;
  /** If provided, pre-fills form for editing an existing transaction (D-08). */
  initialData?: TransactionWithSplits;
  onSave: () => Promise<void>;
  onCancel: () => void;
}
```

**Local form state:**
```typescript
interface SplitRow {
  key: string;          // unique React key (use crypto.randomUUID() or Date.now()+index)
  account_id: number | null;
  side: 'D' | 'C';     // D = debit (positive cents), C = credit (negative cents)
  amountInput: string;  // Dutch comma format e.g. "1.234,56" — what the user types
  memo: string;
}

const [date, setDate] = useState<string>('');
const [description, setDescription] = useState<string>('');
const [rows, setRows] = useState<SplitRow[]>([]);
const [saving, setSaving] = useState(false);
const [errors, setErrors] = useState<string[]>([]);
```

**Initialization (on mount / when `initialData` changes):**
```typescript
useEffect(() => {
  if (initialData) {
    setDate(initialData.date);
    setDescription(initialData.description);
    setRows(initialData.splits.map((s, i) => ({
      key: String(i),
      account_id: s.account_id,
      side: s.amount_cents >= 0 ? 'D' : 'C',
      amountInput: formatAmountFromCents(Math.abs(s.amount_cents)),
      memo: s.memo ?? '',
    })));
  } else {
    // New entry defaults: today's date, 2 empty rows
    const today = new Date().toISOString().slice(0, 10);
    // Clamp to fiscal year bounds
    const clampedDate = today < fiscalYear.start_date
      ? fiscalYear.start_date
      : today > fiscalYear.end_date
      ? fiscalYear.end_date
      : today;
    setDate(clampedDate);
    setDescription('');
    setRows([
      { key: '0', account_id: null, side: 'D', amountInput: '', memo: '' },
      { key: '1', account_id: null, side: 'C', amountInput: '', memo: '' },
    ]);
  }
}, [initialData, fiscalYear]);
```

**Helper — format cents back to Dutch string for pre-fill:**
```typescript
// Local helper, not exported (different from formatCents which adds € symbol)
function formatAmountFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
```

**Live balance computation:**
```typescript
const balance = useMemo(() => {
  return rows.reduce((sum, row) => {
    if (!row.amountInput.trim()) return sum;
    try {
      const cents = parseDutchAmountToCents(row.amountInput);
      return sum + (row.side === 'D' ? cents : -cents);
    } catch {
      return sum; // ignore parse errors during typing
    }
  }, 0);
}, [rows]);

const isBalanced = balance === 0;

// For display: split balance into debit and credit totals
const debitTotal = useMemo(() => rows.reduce((sum, row) => {
  if (!row.amountInput.trim() || row.side !== 'D') return sum;
  try { return sum + parseDutchAmountToCents(row.amountInput); } catch { return sum; }
}, 0), [rows]);

const creditTotal = useMemo(() => rows.reduce((sum, row) => {
  if (!row.amountInput.trim() || row.side !== 'C') return sum;
  try { return sum + parseDutchAmountToCents(row.amountInput); } catch { return sum; }
}, 0), [rows]);
```

**Validation before submit:**
```typescript
function validate(): string[] {
  const errs: string[] = [];
  if (!date) errs.push('Datum is verplicht.');
  if (date < fiscalYear.start_date || date > fiscalYear.end_date) {
    errs.push(`Datum moet binnen boekjaar ${fiscalYear.year} vallen (${fiscalYear.start_date} t/m ${fiscalYear.end_date}).`);
  }
  if (!description.trim()) errs.push('Omschrijving is verplicht.');
  if (description.length > 255) errs.push('Omschrijving mag maximaal 255 tekens bevatten.');
  if (rows.length < 2) errs.push('Een boeking vereist minimaal 2 regels.');
  rows.forEach((row, i) => {
    if (!row.account_id) errs.push(`Rij ${i + 1}: selecteer een rekening.`);
    if (!row.amountInput.trim()) errs.push(`Rij ${i + 1}: voer een bedrag in.`);
    else {
      try { parseDutchAmountToCents(row.amountInput); }
      catch { errs.push(`Rij ${i + 1}: ongeldig bedrag "${row.amountInput}".`); }
    }
  });
  if (!isBalanced) errs.push(`Boeking niet in balans: saldo is ${formatCents(balance)}.`);
  return errs;
}
```

**Submit handler:**
```typescript
async function handleSubmit(e: React.FormEvent) {
  e.preventDefault();
  const errs = validate();
  setErrors(errs);
  if (errs.length > 0) return;

  const splits: SplitInput[] = rows.map(row => {
    const cents = parseDutchAmountToCents(row.amountInput);
    const account = accounts.find(a => a.id === row.account_id);
    return {
      account_id: row.account_id!,
      amount_cents: row.side === 'D' ? cents : -cents,
      memo: row.memo.trim() || undefined,
      btw_code: account?.btw_code ?? undefined,
    };
  });

  setSaving(true);
  try {
    if (initialData) {
      await updateJournalEntry(initialData.id, { date, description, splits });
    } else {
      await createJournalEntry({
        date,
        description,
        fiscal_year_id: fiscalYear.id,
        splits,
      });
    }
    await onSave();
  } catch (err) {
    setErrors([err instanceof Error ? err.message : 'Opslaan mislukt.']);
  } finally {
    setSaving(false);
  }
}
```

**Row mutation helpers:**
```typescript
function updateRow(key: string, patch: Partial<SplitRow>) {
  setRows(prev => prev.map(r => r.key === key ? { ...r, ...patch } : r));
}

function addRow() {
  setRows(prev => [
    ...prev,
    { key: String(Date.now()), account_id: null, side: 'C', amountInput: '', memo: '' },
  ]);
}

function removeRow(key: string) {
  setRows(prev => {
    if (prev.length <= 2) return prev; // minimum 2 rows (D-05)
    return prev.filter(r => r.key !== key);
  });
}
```

**Full JSX layout:**
```tsx
return (
  <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">
    {/* Header fields */}
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Datum *</label>
        <input
          type="date"
          value={date}
          min={fiscalYear.start_date}
          max={fiscalYear.end_date}
          onChange={e => setDate(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Omschrijving * <span className="text-gray-400 font-normal">(max 255)</span>
        </label>
        <input
          type="text"
          value={description}
          maxLength={255}
          onChange={e => setDescription(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Bijv. Verkoop diensten januari"
          required
        />
      </div>
    </div>

    {/* Splits table */}
    <div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 pr-2 text-xs font-medium text-gray-500 w-2/5">Rekening</th>
            <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-16">D/C</th>
            <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-36">Bedrag</th>
            <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">Memo</th>
            <th className="w-8"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(row => {
            const selectedAccount = accounts.find(a => a.id === row.account_id);
            return (
              <tr key={row.key}>
                {/* Account picker */}
                <td className="py-1.5 pr-2">
                  <AccountPicker
                    accounts={accounts}
                    value={row.account_id}
                    onChange={id => updateRow(row.key, { account_id: id })}
                    placeholder="Kies rekening…"
                  />
                  {/* BTW badge — auto from account.btw_code (D-02) */}
                  {selectedAccount?.btw_code && (
                    <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                      {selectedAccount.btw_code}
                    </span>
                  )}
                </td>
                {/* D/C toggle */}
                <td className="py-1.5 px-2">
                  <button
                    type="button"
                    onClick={() => updateRow(row.key, { side: row.side === 'D' ? 'C' : 'D' })}
                    className={`w-10 text-xs font-bold py-1 rounded border transition-colors
                      ${row.side === 'D'
                        ? 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100'
                        : 'bg-red-50 border-red-300 text-red-600 hover:bg-red-100'}`}
                  >
                    {row.side}
                  </button>
                </td>
                {/* Amount input — Dutch comma format (D-06) */}
                <td className="py-1.5 px-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={row.amountInput}
                    onChange={e => updateRow(row.key, { amountInput: e.target.value })}
                    placeholder="0,00"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </td>
                {/* Memo */}
                <td className="py-1.5 px-2">
                  <input
                    type="text"
                    value={row.memo}
                    onChange={e => updateRow(row.key, { memo: e.target.value })}
                    placeholder="Optioneel"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </td>
                {/* Remove row button (disabled when ≤ 2 rows) */}
                <td className="py-1.5 pl-1 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length <= 2}
                    className="text-gray-300 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30 text-lg leading-none"
                    title="Rij verwijderen"
                  >×</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Add row + balance display */}
      <div className="flex items-center justify-between mt-2">
        <button
          type="button"
          onClick={addRow}
          className="text-sm text-blue-600 hover:text-blue-800"
        >
          + Rij toevoegen
        </button>
        <div className={`text-sm font-mono font-semibold px-3 py-1 rounded
          ${isBalanced ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
          Debet: {formatCents(debitTotal)} | Credit: {formatCents(creditTotal)} | Verschil: {formatCents(balance)}{isBalanced ? ' ✓' : ''}
        </div>
      </div>
    </div>

    {/* Validation errors */}
    {errors.length > 0 && (
      <ul className="bg-red-50 border border-red-200 rounded px-3 py-2 space-y-1">
        {errors.map((e, i) => (
          <li key={i} className="text-xs text-red-700">{e}</li>
        ))}
      </ul>
    )}

    {/* Action buttons */}
    <div className="flex items-center gap-3 pt-1">
      <button
        type="submit"
        disabled={!isBalanced || saving}
        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm px-5 py-2 rounded font-medium"
      >
        {saving ? 'Opslaan…' : (initialData ? 'Bijwerken' : 'Boeking opslaan')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="border border-gray-300 text-gray-700 text-sm px-4 py-2 rounded hover:bg-gray-50"
      >
        Annuleren
      </button>
      {initialData && (
        <span className="text-xs text-gray-400 ml-auto">
          Kenmerk: #{initialData.reference}
        </span>
      )}
    </div>
  </form>
);
```

**Imports for `JournalEntryForm.tsx`** (include all of these):
```typescript
import { useState, useEffect, useMemo } from 'react';
import type { Account } from '@/lib/accounts';
import type { TransactionWithSplits, SplitInput } from '@/lib/transactions';
import { createJournalEntry, updateJournalEntry } from '@/lib/transactions';
import { parseDutchAmountToCents, formatCents } from '@/lib/format';
import { AccountPicker } from '@/components/accounts/AccountPicker';
import type { FiscalYear } from '@/lib/fiscalYears';
```

**Full imports for `JournalPage.tsx`:**
```typescript
import { useState, useEffect } from 'react';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { getTransactions, softDeleteTransaction, type TransactionWithSplits } from '@/lib/transactions';
import { getActiveAccounts, type Account } from '@/lib/accounts';
import { formatCents } from '@/lib/format';
import { JournalEntryForm } from './JournalEntryForm';
```

---

## Verification

1. **TypeScript compiles:**
   ```bash
   npx tsc --noEmit
   ```
   Must exit 0. No missing import errors on `JournalPage`, `JournalEntryForm`, `AccountPicker`, context hooks.

2. **Files exist:**
   ```bash
   ls src/components/journal/
   # JournalPage.tsx  JournalEntryForm.tsx
   ```

3. **No `any` types in journal components:**
   ```bash
   grep -v '^[[:space:]]*//' src/components/journal/JournalPage.tsx | grep -c ': any'
   grep -v '^[[:space:]]*//' src/components/journal/JournalEntryForm.tsx | grep -c ': any'
   # Both must be 0
   ```

4. **`parseDutchAmountToCents` used (not raw parseFloat):**
   ```bash
   grep -c "parseFloat\|parseFloat" src/components/journal/JournalEntryForm.tsx
   # Must be 0
   grep -c "parseDutchAmountToCents" src/components/journal/JournalEntryForm.tsx
   # Must be ≥ 2 (in balance compute + in submit)
   ```

5. **Submit button disabled guard:**
   ```bash
   grep "isBalanced" src/components/journal/JournalEntryForm.tsx
   # Must appear on the submit button's disabled attribute
   ```

6. **Manual functional checks** (run `npm run tauri dev`):

   a. **Create valid entry:**
      - Navigate to `#/journal`, active fiscal year = current year.
      - Click "+ Nieuwe boeking".
      - Fill date (today), description "Test boeking".
      - Row 1: pick "1010 — Bank betaalrekening", toggle D, type "100,00".
      - Row 2: pick "5000 — Omzet dienstverlening 21%", toggle C, type "100,00".
      - Saldo display shows "€ 0,00 ✓" in green.
      - Click "Boeking opslaan" → form closes, transaction appears in list with reference "#1", two splits shown.

   b. **Reject unbalanced entry:**
      - Open new entry form, fill row 1 D=€100, row 2 C=€50.
      - Submit button is disabled (greyed out).
      - Saldo shows "€ 50,00" in red.

   c. **Reject date outside fiscal year:**
      - Set date to previous year (type manually or use browser devtools to remove min/max).
      - Click submit → error list shows "Datum moet binnen boekjaar … vallen".

   d. **Edit entry:**
      - Click "Bewerken" on an existing transaction.
      - Form pre-fills with existing date, description, and splits.
      - Change description → click "Bijwerken" → list updates, reference unchanged.

   e. **Soft delete:**
      - Click "✕" on a transaction → confirm → transaction disappears from list.
      - (Verify via SQLite that `is_deleted=1` — use any SQLite browser tool.)

   f. **Year switch (D-11):**
      - Switch fiscal year in sidebar selector.
      - Journal list reloads without page reload; shows entries for the new year only.

---

## Threat Model

| Risk | Mitigation |
|------|------------|
| Float arithmetic in balance computation | `parseDutchAmountToCents` uses `decimal.js` → integer cents → `balance` is always integer. No float addition. |
| Unbalanced split written to DB despite UI guard | `createJournalEntry` / `updateJournalEntry` in `transactions.ts` independently validates `Σ = 0` and throws before `BEGIN` — defence in depth. |
| Date outside fiscal year accepted by server | Client validates date range before submit. DB has no constraint, so client validation is the sole guard — this is acceptable because the desktop app has no untrusted network clients. |
| Reference number collision under concurrent saves | SQLite is single-writer; reference generation and INSERT are inside `BEGIN…COMMIT`. No concurrent access possible in this single-user desktop app. |
| Description with embedded SQL chars | All values are positional parameters (`$1`, `$2`) — never string interpolation. SQLite driver handles escaping. |
| XSS via description or memo in rendered JSX | React escapes all string values in JSX. No `dangerouslySetInnerHTML`. |
| Editing a deleted transaction via URL manipulation | `updateJournalEntry` runs `WHERE id = $3 AND is_deleted = 0` — soft-deleted records cannot be edited. |
| `parseDutchAmountToCents` throws on empty input during live balance | Try/catch in `useMemo` balance computation returns `0` for unparseable rows — only submit path throws. |
