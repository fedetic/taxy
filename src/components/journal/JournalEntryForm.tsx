// src/components/journal/JournalEntryForm.tsx
// Double-entry journal entry form — Phase 2 P4.
// D-05: Min 2 split rows; Σ=0 enforced.
// D-06: Dutch comma amount input ("123,45") → parseDutchAmountToCents.
// D-07: AccountPicker per row.
// D-08: Inline edit — initialData pre-fills form.
// D-12: Date validated against active fiscal year range.
// D-13: Description required, max 255 chars.
// D-14: Reference auto-generated server-side; shown read-only on edit.
// D-15: Debit = positive cents, Credit = negative cents.

import { useState, useEffect, useMemo } from 'react';
import type { Account } from '@/lib/accounts';
import type { TransactionWithSplits, SplitInput } from '@/lib/transactions';
import { createJournalEntry, updateJournalEntry } from '@/lib/transactions';
import { parseDutchAmountToCents, formatCents } from '@/lib/format';
import { AccountPicker } from '@/components/accounts/AccountPicker';
import type { FiscalYear } from '@/lib/fiscalYears';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SplitRow {
  key: string;          // unique React key
  account_id: number | null;
  side: 'D' | 'C';     // D = debit (positive cents), C = credit (negative cents)
  amountInput: string;  // Dutch comma format e.g. "1.234,56"
  memo: string;
}

interface JournalEntryFormProps {
  accounts: Account[];
  fiscalYear: FiscalYear;
  /** If provided, pre-fills form for editing an existing transaction (D-08). */
  initialData?: TransactionWithSplits;
  onSave: () => Promise<void>;
  onCancel: () => void;
}

// ─── Helper ───────────────────────────────────────────────────────────────────

/** Format integer cents back to Dutch decimal string for pre-fill (e.g. 10050 → "100,50"). */
function formatAmountFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

// ─── Component ────────────────────────────────────────────────────────────────

export function JournalEntryForm({
  accounts,
  fiscalYear,
  initialData,
  onSave,
  onCancel,
}: JournalEntryFormProps) {
  const [date, setDate] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [rows, setRows] = useState<SplitRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  // Initialization: pre-fill on edit, or set defaults for new entry
  useEffect(() => {
    if (initialData) {
      setDate(initialData.date);
      setDescription(initialData.description);
      setRows(
        initialData.splits.map((s, i) => ({
          key: String(i),
          account_id: s.account_id,
          side: s.amount_cents >= 0 ? 'D' : 'C',
          amountInput: formatAmountFromCents(Math.abs(s.amount_cents)),
          memo: s.memo ?? '',
        }))
      );
    } else {
      // New entry: clamp today's date to fiscal year bounds
      const today = new Date().toISOString().slice(0, 10);
      const clampedDate =
        today < fiscalYear.start_date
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
    setErrors([]);
  }, [initialData, fiscalYear]);

  // ─── Balance computation ───────────────────────────────────────────────────

  /** Net balance in cents: Σ(D rows) - Σ(C rows). Must = 0 to submit (D-15). */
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

  const debitTotal = useMemo(
    () =>
      rows.reduce((sum, row) => {
        if (!row.amountInput.trim() || row.side !== 'D') return sum;
        try {
          return sum + parseDutchAmountToCents(row.amountInput);
        } catch {
          return sum;
        }
      }, 0),
    [rows]
  );

  const creditTotal = useMemo(
    () =>
      rows.reduce((sum, row) => {
        if (!row.amountInput.trim() || row.side !== 'C') return sum;
        try {
          return sum + parseDutchAmountToCents(row.amountInput);
        } catch {
          return sum;
        }
      }, 0),
    [rows]
  );

  // ─── Validation ───────────────────────────────────────────────────────────

  function validate(): string[] {
    const errs: string[] = [];

    if (!date) errs.push('Datum is verplicht.');
    if (date && (date < fiscalYear.start_date || date > fiscalYear.end_date)) {
      errs.push(
        `Datum moet binnen boekjaar ${fiscalYear.year} vallen (${fiscalYear.start_date} t/m ${fiscalYear.end_date}).`
      );
    }
    if (!description.trim()) errs.push('Omschrijving is verplicht.');
    if (description.length > 255) errs.push('Omschrijving mag maximaal 255 tekens bevatten.');
    if (rows.length < 2) errs.push('Een boeking vereist minimaal 2 regels.');

    rows.forEach((row, i) => {
      if (!row.account_id) errs.push(`Rij ${i + 1}: selecteer een rekening.`);
      if (!row.amountInput.trim()) {
        errs.push(`Rij ${i + 1}: voer een bedrag in.`);
      } else {
        try {
          parseDutchAmountToCents(row.amountInput);
        } catch {
          errs.push(`Rij ${i + 1}: ongeldig bedrag "${row.amountInput}".`);
        }
      }
    });

    if (!isBalanced) {
      errs.push(`Boeking niet in balans: saldo is ${formatCents(balance)}.`);
    }

    return errs;
  }

  // ─── Submit ───────────────────────────────────────────────────────────────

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

  // ─── Row helpers ──────────────────────────────────────────────────────────

  function updateRow(key: string, patch: Partial<SplitRow>) {
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)));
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

  // ─── Render ───────────────────────────────────────────────────────────────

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
            Omschrijving *{' '}
            <span className="text-gray-400 font-normal">(max 255)</span>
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
                    {/* BTW badge — auto from account.btw_code */}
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
                    >
                      ×
                    </button>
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
          <div
            className={`text-sm font-mono font-semibold px-3 py-1 rounded
              ${isBalanced ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}
          >
            Debet: {formatCents(debitTotal)} | Credit: {formatCents(creditTotal)} | Verschil:{' '}
            {formatCents(balance)}
            {isBalanced ? ' ✓' : ''}
          </div>
        </div>
      </div>

      {/* Validation errors */}
      {errors.length > 0 && (
        <ul className="bg-red-50 border border-red-200 rounded px-3 py-2 space-y-1">
          {errors.map((e, i) => (
            <li key={i} className="text-xs text-red-700">
              {e}
            </li>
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
          {saving ? 'Opslaan…' : initialData ? 'Bijwerken' : 'Boeking opslaan'}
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
}
