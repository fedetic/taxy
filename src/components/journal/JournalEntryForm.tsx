// src/components/journal/JournalEntryForm.tsx
// Double-entry journal entry form — Phase 2 P4, updated in UAT.
// D-05: Min 2 split rows; Σ=0 enforced.
// D-06: Dutch comma amount input ("123,45") → parseDutchAmountToCents.
// D-07: AccountPicker per row.
// D-08: Inline edit — initialData pre-fills form.
// D-12: Date validated against active fiscal year range.
// D-13: Description required, max 255 chars.
// D-14: Reference auto-generated server-side; shown read-only on edit.
// D-15: Debit = positive cents, Credit = negative cents.
//
// UX: No explicit debet/credit selection. Instead each split shows a +/−
// toggle meaning "account increases" / "account decreases". The system maps
// this to DR/CR using the account's normal balance side:
//   ASSET + EXPENSE  → normal side Debit  (+ = DR, − = CR)
//   INCOME + LIABILITY + EQUITY → normal side Credit (+ = CR, − = DR)
// Most transactions balance naturally when all rows are set to + (toename).

import { useState, useEffect, useMemo } from 'react';
import type { Account, AccountType } from '@/lib/accounts';
import type { TransactionWithSplits, SplitInput } from '@/lib/transactions';
import { createJournalEntry, updateJournalEntry } from '@/lib/transactions';
import { parseDutchAmountToCents, formatCents } from '@/lib/format';
import { AccountPicker } from '@/components/accounts/AccountPicker';
import type { FiscalYear } from '@/lib/fiscalYears';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SplitRow {
  key: string;
  account_id: number | null;
  /** + = account increases (natural direction); − = account decreases */
  sign: '+' | '-';
  amountInput: string;  // Dutch comma format, always positive e.g. "1.234,56"
  memo: string;
  /** null = geen BTW; 9 = laag tarief; 21 = hoog tarief */
  btwRatePct: null | 9 | 21;
}

interface JournalEntryFormProps {
  accounts: Account[];
  fiscalYear: FiscalYear;
  /** If provided, pre-fills form for editing an existing transaction (D-08). */
  initialData?: TransactionWithSplits;
  onSave: () => Promise<void>;
  onCancel: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format integer cents back to Dutch decimal string for pre-fill (e.g. 10050 → "100,50"). */
function formatAmountFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

/**
 * Returns +1 for debit-normal accounts (ASSET, EXPENSE) and -1 for
 * credit-normal accounts (INCOME, LIABILITY, EQUITY).
 * This multiplier converts a "natural" user amount (+/−) to amount_cents.
 *
 * Examples:
 *   ASSET +100  → amount_cents = +100 (DR) — asset grew
 *   INCOME +100 → amount_cents = -100 (CR) — income grew
 *   ASSET -100  → amount_cents = -100 (CR) — asset shrank (e.g. bank paid out)
 */
function normalSideMultiplier(type: AccountType | undefined): 1 | -1 {
  if (!type) return 1; // fallback: treat unknown as debit-normal
  return type === 'ASSET' || type === 'EXPENSE' ? 1 : -1;
}

/** Small badge label for account type — helps user understand the + direction. */
const TYPE_HINT: Record<AccountType, string> = {
  ASSET:     '+ = meer activa',
  EXPENSE:   '+ = meer kosten',
  INCOME:    '+ = meer omzet',
  LIABILITY: '+ = meer schulden',
  EQUITY:    '+ = meer eigen verm.',
};

const TYPE_COLOR: Record<AccountType, string> = {
  ASSET:     'text-blue-600 bg-blue-50',
  EXPENSE:   'text-orange-600 bg-orange-50',
  INCOME:    'text-green-700 bg-green-50',
  LIABILITY: 'text-red-600 bg-red-50',
  EQUITY:    'text-purple-600 bg-purple-50',
};

/** Extract BTW rate from a btw_code string (for pre-filling edit mode). */
function extractBtwRate(btw_code: string | null | undefined): null | 9 | 21 {
  if (!btw_code) return null;
  if (btw_code.includes('21')) return 21;
  if (btw_code.includes('9'))  return 9;
  return null;
}

/**
 * Convert a user-chosen BTW rate + account type to the correct btw_code string.
 * INCOME accounts use VERK (verkoop), EXPENSE accounts use INK (inkoop).
 */
function resolveBtwCode(rate: null | 9 | 21, accountType: AccountType | undefined): string | null {
  if (!rate || !accountType) return null;
  if (accountType === 'INCOME') return rate === 21 ? 'HOOG_VERK_21' : 'LAAG_VERK_9';
  if (accountType === 'EXPENSE') return rate === 21 ? 'HOOG_INK_21'  : 'LAAG_INK_9';
  return null; // ASSET/LIABILITY/EQUITY: geen BTW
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
        initialData.splits.map((s, i) => {
          const account = accounts.find(a => a.id === s.account_id);
          const mult = normalSideMultiplier(account?.type);
          // naturalAmount: positive = account was "increased", negative = "decreased"
          const naturalAmount = s.amount_cents * mult;
          return {
            key: String(i),
            account_id: s.account_id,
            sign: naturalAmount >= 0 ? '+' : '-',
            amountInput: formatAmountFromCents(Math.abs(naturalAmount)),
            memo: s.memo ?? '',
            btwRatePct: extractBtwRate(s.btw_code),
          };
        })
      );
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const clampedDate =
        today < fiscalYear.start_date ? fiscalYear.start_date :
        today > fiscalYear.end_date   ? fiscalYear.end_date   : today;
      setDate(clampedDate);
      setDescription('');
      setRows([
        { key: '0', account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null },
        { key: '1', account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null },
      ]);
    }
    setErrors([]);
  }, [initialData, fiscalYear]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Balance computation ───────────────────────────────────────────────────

  /** Net balance in amount_cents across all rows. Must = 0 to submit. */
  const balance = useMemo(() => {
    return rows.reduce((sum, row) => {
      if (!row.amountInput.trim()) return sum;
      try {
        const absCents = parseDutchAmountToCents(row.amountInput);
        const account = accounts.find(a => a.id === row.account_id);
        const mult = normalSideMultiplier(account?.type);
        const signFactor = row.sign === '+' ? 1 : -1;
        return sum + absCents * signFactor * mult;
      } catch {
        return sum;
      }
    }, 0);
  }, [rows, accounts]);

  const isBalanced = balance === 0;

  // ─── Validation ───────────────────────────────────────────────────────────

  function validate(): string[] {
    const errs: string[] = [];
    if (!date) errs.push('Datum is verplicht.');
    if (date && (date < fiscalYear.start_date || date > fiscalYear.end_date)) {
      errs.push(`Datum moet binnen boekjaar ${fiscalYear.year} vallen (${fiscalYear.start_date} t/m ${fiscalYear.end_date}).`);
    }
    if (!description.trim()) errs.push('Omschrijving is verplicht.');
    if (description.length > 255) errs.push('Omschrijving mag maximaal 255 tekens bevatten.');
    if (rows.length < 2) errs.push('Een boeking vereist minimaal 2 regels.');
    rows.forEach((row, i) => {
      if (!row.account_id) errs.push(`Rij ${i + 1}: selecteer een rekening.`);
      if (!row.amountInput.trim()) {
        errs.push(`Rij ${i + 1}: voer een bedrag in.`);
      } else {
        try { parseDutchAmountToCents(row.amountInput); }
        catch { errs.push(`Rij ${i + 1}: ongeldig bedrag "${row.amountInput}".`); }
      }
    });
    if (!isBalanced) errs.push(`Boeking niet in balans: saldo is ${formatCents(balance)}.`);
    return errs;
  }

  // ─── Submit ───────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (errs.length > 0) return;

    const splits: SplitInput[] = rows.map(row => {
      const absCents = parseDutchAmountToCents(row.amountInput);
      const account = accounts.find(a => a.id === row.account_id);
      const mult = normalSideMultiplier(account?.type);
      const signFactor = row.sign === '+' ? 1 : -1;
      return {
        account_id: row.account_id!,
        amount_cents: absCents * signFactor * mult,
        memo: row.memo.trim() || undefined,
        btw_code: resolveBtwCode(row.btwRatePct, account?.type) ?? account?.btw_code ?? undefined,
      };
    });

    setSaving(true);
    try {
      if (initialData) {
        await updateJournalEntry(initialData.id, { date, description, splits });
      } else {
        await createJournalEntry({ date, description, fiscal_year_id: fiscalYear.id, splits });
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
    setRows(prev => {
      const updated = prev.map(r => (r.key === key ? { ...r, ...patch } : r));
      // When exactly 2 rows: auto-mirror amount to the other row if it's still empty
      if ('amountInput' in patch && prev.length === 2) {
        const otherEmpty = updated.filter(r => r.key !== key && !r.amountInput.trim());
        if (otherEmpty.length === 1) {
          return updated.map(r => r.key === otherEmpty[0].key ? { ...r, amountInput: patch.amountInput! } : r);
        }
      }
      return updated;
    });
  }

  function addRow() {
    setRows(prev => [...prev, { key: String(Date.now()), account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null }]);
  }

  function removeRow(key: string) {
    setRows(prev => prev.length <= 2 ? prev : prev.filter(r => r.key !== key));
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
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-14">+/−</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-36">Bedrag</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-20">BTW</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">Memo</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map(row => {
              const selectedAccount = accounts.find(a => a.id === row.account_id);
              return (
                <tr key={row.key}>
                  {/* Account picker + type hint */}
                  <td className="py-1.5 pr-2">
                    <AccountPicker
                      accounts={accounts}
                      value={row.account_id}
                      onChange={id => updateRow(row.key, { account_id: id })}
                      placeholder="Kies rekening…"
                    />
                    {selectedAccount?.type && (
                      <span className={`text-xs px-1.5 py-0.5 rounded mt-0.5 inline-block ${TYPE_COLOR[selectedAccount.type]}`}>
                        {TYPE_HINT[selectedAccount.type]}
                      </span>
                    )}
                    {selectedAccount?.btw_code && (
                      <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded mt-0.5 inline-block ml-1">
                        {selectedAccount.btw_code}
                      </span>
                    )}
                  </td>
                  {/* +/− toggle */}
                  <td className="py-1.5 px-2">
                    <button
                      type="button"
                      onClick={() => updateRow(row.key, { sign: row.sign === '+' ? '-' : '+' })}
                      title={row.sign === '+' ? 'Toename — klik voor afname' : 'Afname — klik voor toename'}
                      className={`w-10 text-sm font-bold py-1 rounded border transition-colors
                        ${row.sign === '+'
                          ? 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100'
                          : 'bg-red-50 border-red-300 text-red-600 hover:bg-red-100'}`}
                    >
                      {row.sign}
                    </button>
                  </td>
                  {/* Amount input */}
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
                  {/* BTW rate — only for INCOME/EXPENSE accounts */}
                  <td className="py-1.5 px-2">
                    {(selectedAccount?.type === 'INCOME' || selectedAccount?.type === 'EXPENSE') ? (
                      <select
                        value={row.btwRatePct ?? ''}
                        onChange={e => {
                          const v = e.target.value;
                          updateRow(row.key, { btwRatePct: v === '' ? null : Number(v) as 9 | 21 });
                        }}
                        className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                      >
                        <option value="">Geen (0%)</option>
                        <option value="9">9%</option>
                        <option value="21">21%</option>
                      </select>
                    ) : (
                      <span className="text-xs text-gray-400 px-2">—</span>
                    )}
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
                  {/* Remove row */}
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
            {isBalanced ? 'In balans ✓' : `Verschil: ${formatCents(balance)}`}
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

