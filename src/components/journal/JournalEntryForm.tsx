// src/components/journal/JournalEntryForm.tsx
// Simple booking form: Rekening + Tegenrekening + Bedrag (e-boekhouden style).
// No visible debet/credit. The +/− richting toggle controls whether the
// rekening increases (+) or decreases (−); the tegenrekening auto-balances.
//
// For 3+ split entries, "Meer regels" switches to the advanced table.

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
  sign: '+' | '-';
  amountInput: string;
  memo: string;
  btwRatePct: null | 9 | 21;
}

interface JournalEntryFormProps {
  accounts: Account[];
  fiscalYear: FiscalYear;
  initialData?: TransactionWithSplits;
  onSave: () => Promise<void>;
  onCancel: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatAmountFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

function normalSideMultiplier(type: AccountType | undefined): 1 | -1 {
  return (!type || type === 'ASSET' || type === 'EXPENSE') ? 1 : -1;
}

function extractBtwRate(btw_code: string | null | undefined): null | 9 | 21 {
  if (!btw_code) return null;
  if (btw_code.includes('21')) return 21;
  if (btw_code.includes('9'))  return 9;
  return null;
}

function resolveBtwCode(rate: null | 9 | 21, accountType: AccountType | undefined): string | null {
  if (!rate || !accountType) return null;
  if (accountType === 'INCOME')  return rate === 21 ? 'HOOG_VERK_21' : 'LAAG_VERK_9';
  if (accountType === 'EXPENSE') return rate === 21 ? 'HOOG_INK_21'  : 'LAAG_INK_9';
  return null;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function JournalEntryForm({
  accounts,
  fiscalYear,
  initialData,
  onSave,
  onCancel,
}: JournalEntryFormProps) {
  const [date, setDate]               = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving]           = useState(false);
  const [errors, setErrors]           = useState<string[]>([]);

  // ── Simple mode state ──────────────────────────────────────────────────────
  const [rekeningId, setRekeningId]         = useState<number | null>(null);
  const [tegenrekeningId, setTegenrekeningId] = useState<number | null>(null);
  const [amountInput, setAmountInput]       = useState('');
  /** + = rekening neemt toe in z'n natuurlijke richting; − = neemt af */
  const [richting, setRichting]             = useState<'+' | '-'>('+');
  const [btwRatePct, setBtwRatePct]         = useState<null | 9 | 21>(null);

  // ── Advanced mode state (3+ splits) ───────────────────────────────────────
  const [advancedMode, setAdvancedMode]     = useState(false);
  const [rows, setRows]                     = useState<SplitRow[]>([]);

  // ── Initialization ────────────────────────────────────────────────────────

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const clampedDate =
      today < fiscalYear.start_date ? fiscalYear.start_date :
      today > fiscalYear.end_date   ? fiscalYear.end_date   : today;
    setErrors([]);

    if (initialData) {
      setDate(initialData.date);
      setDescription(initialData.description);
      const splits = initialData.splits;

      if (splits.length === 2) {
        // Two splits → simple mode
        const s0 = splits[0];
        const s1 = splits[1];
        const rek = accounts.find(a => a.id === s0.account_id);
        const naturalAmount = s0.amount_cents * normalSideMultiplier(rek?.type);
        setRekeningId(s0.account_id);
        setTegenrekeningId(s1.account_id);
        setRichting(naturalAmount >= 0 ? '+' : '-');
        setAmountInput(formatAmountFromCents(Math.abs(naturalAmount)));
        const btwSplit = [s0, s1].find(s => s.btw_code);
        setBtwRatePct(extractBtwRate(btwSplit?.btw_code));
        setAdvancedMode(false);
      } else {
        // 3+ splits → advanced mode
        setAdvancedMode(true);
        setRows(splits.map((s, i) => {
          const acc = accounts.find(a => a.id === s.account_id);
          const nat = s.amount_cents * normalSideMultiplier(acc?.type);
          return {
            key: String(i),
            account_id: s.account_id,
            sign: nat >= 0 ? '+' : '-',
            amountInput: formatAmountFromCents(Math.abs(nat)),
            memo: s.memo ?? '',
            btwRatePct: extractBtwRate(s.btw_code),
          };
        }));
      }
    } else {
      setDate(clampedDate);
      setDescription('');
      setRekeningId(null);
      setTegenrekeningId(null);
      setAmountInput('');
      setRichting('+');
      setBtwRatePct(null);
      setAdvancedMode(false);
      setRows([
        { key: '0', account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null },
        { key: '1', account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null },
      ]);
    }
  }, [initialData, fiscalYear]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived ───────────────────────────────────────────────────────────────

  const rekening     = accounts.find(a => a.id === rekeningId);
  const tegenrekening = accounts.find(a => a.id === tegenrekeningId);

  // BTW applies to whichever account is INCOME or EXPENSE
  const btwAccount = (rekening?.type === 'INCOME' || rekening?.type === 'EXPENSE')
    ? rekening
    : (tegenrekening?.type === 'INCOME' || tegenrekening?.type === 'EXPENSE')
    ? tegenrekening
    : null;

  // Advanced mode balance
  const advancedBalance = useMemo(() => {
    if (!advancedMode) return 0;
    return rows.reduce((sum, row) => {
      if (!row.amountInput.trim()) return sum;
      try {
        const abs  = parseDutchAmountToCents(row.amountInput);
        const acc  = accounts.find(a => a.id === row.account_id);
        const mult = normalSideMultiplier(acc?.type);
        const sign = row.sign === '+' ? 1 : -1;
        return sum + abs * sign * mult;
      } catch { return sum; }
    }, 0);
  }, [rows, accounts, advancedMode]);

  const advancedIsBalanced = advancedBalance === 0;

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): string[] {
    const errs: string[] = [];
    if (!date) errs.push('Datum is verplicht.');
    if (date && (date < fiscalYear.start_date || date > fiscalYear.end_date))
      errs.push(`Datum moet binnen boekjaar ${fiscalYear.year} vallen.`);
    if (!description.trim()) errs.push('Omschrijving is verplicht.');

    if (!advancedMode) {
      if (!rekeningId)      errs.push('Selecteer een rekening.');
      if (!tegenrekeningId) errs.push('Selecteer een tegenrekening.');
      if (!amountInput.trim()) errs.push('Voer een bedrag in.');
      else { try { parseDutchAmountToCents(amountInput); } catch { errs.push('Ongeldig bedrag.'); } }
    } else {
      if (rows.length < 2) errs.push('Minimaal 2 regels vereist.');
      rows.forEach((row, i) => {
        if (!row.account_id)       errs.push(`Rij ${i + 1}: selecteer een rekening.`);
        if (!row.amountInput.trim()) errs.push(`Rij ${i + 1}: voer een bedrag in.`);
        else { try { parseDutchAmountToCents(row.amountInput); } catch { errs.push(`Rij ${i + 1}: ongeldig bedrag.`); } }
      });
      if (!advancedIsBalanced) errs.push(`Boeking niet in balans: verschil ${formatCents(advancedBalance)}.`);
    }
    return errs;
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (errs.length > 0) return;

    let splits: SplitInput[];

    if (!advancedMode) {
      const absCents   = parseDutchAmountToCents(amountInput);
      const signFactor = richting === '+' ? 1 : -1;
      const rMult      = normalSideMultiplier(rekening?.type);
      const rCents     = absCents * signFactor * rMult;
      const btwCode    = btwAccount ? resolveBtwCode(btwRatePct, btwAccount.type) : null;

      splits = [
        {
          account_id: rekeningId!,
          amount_cents: rCents,
          btw_code: (rekening === btwAccount ? btwCode : null) ?? rekening?.btw_code ?? null,
        },
        {
          account_id: tegenrekeningId!,
          amount_cents: -rCents,
          btw_code: (tegenrekening === btwAccount ? btwCode : null) ?? tegenrekening?.btw_code ?? null,
        },
      ];
    } else {
      splits = rows.map(row => {
        const acc  = accounts.find(a => a.id === row.account_id);
        const mult = normalSideMultiplier(acc?.type);
        const sign = row.sign === '+' ? 1 : -1;
        const btwCode = resolveBtwCode(row.btwRatePct, acc?.type) ?? acc?.btw_code ?? null;
        return {
          account_id: row.account_id!,
          amount_cents: parseDutchAmountToCents(row.amountInput) * sign * mult,
          memo: row.memo.trim() || undefined,
          btw_code: btwCode,
        };
      });
    }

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

  // ── Advanced mode row helpers ──────────────────────────────────────────────

  function updateRow(key: string, patch: Partial<SplitRow>) {
    setRows(prev => prev.map(r => r.key === key ? { ...r, ...patch } : r));
  }

  function addRow() {
    setRows(prev => [...prev, { key: String(Date.now()), account_id: null, sign: '+', amountInput: '', memo: '', btwRatePct: null }]);
  }

  function removeRow(key: string) {
    setRows(prev => prev.length <= 2 ? prev : prev.filter(r => r.key !== key));
  }

  function switchToAdvanced() {
    // Convert simple state to advanced rows
    if (!advancedMode) {
      const absCents   = amountInput.trim() ? parseDutchAmountToCents(amountInput) : 0;
      const signFactor = richting === '+' ? 1 : -1;
      const rMult      = normalSideMultiplier(rekening?.type);
      const rCents     = absCents * signFactor * rMult;
      const tCents     = -rCents;

      const rNat = rCents * normalSideMultiplier(rekening?.type);
      const tNat = tCents * normalSideMultiplier(tegenrekening?.type);

      setRows([
        { key: '0', account_id: rekeningId, sign: rNat >= 0 ? '+' : '-', amountInput: amountInput, memo: '', btwRatePct },
        { key: '1', account_id: tegenrekeningId, sign: tNat >= 0 ? '+' : '-', amountInput: amountInput, memo: '', btwRatePct: null },
      ]);
      setAdvancedMode(true);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const richtingLabel = richting === '+'
    ? (rekening?.type === 'ASSET' ? 'Ontvangen' : 'Toename')
    : (rekening?.type === 'ASSET' ? 'Betaald'   : 'Afname');

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">

      {/* Header: Date + Description */}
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
            placeholder="Bijv. Privé storting / Huurkosten januari"
            required
          />
        </div>
      </div>

      {/* ── Simple mode ── */}
      {!advancedMode && (
        <div className="flex flex-wrap gap-3 items-end">
          {/* Rekening */}
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Rekening</label>
            <AccountPicker
              accounts={accounts}
              value={rekeningId}
              onChange={setRekeningId}
              placeholder="Kies rekening…"
            />
          </div>

          {/* Richting toggle */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Richting</label>
            <button
              type="button"
              onClick={() => setRichting(r => r === '+' ? '-' : '+')}
              className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap
                ${richting === '+'
                  ? 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100'
                  : 'bg-red-50 border-red-300 text-red-600 hover:bg-red-100'}`}
            >
              {richtingLabel}
            </button>
          </div>

          {/* Bedrag */}
          <div className="w-36">
            <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag</label>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={e => setAmountInput(e.target.value)}
              placeholder="0,00"
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* BTW — only when an INCOME/EXPENSE account is involved */}
          {btwAccount && (
            <div className="w-28">
              <label className="block text-xs font-medium text-gray-600 mb-1">BTW</label>
              <select
                value={btwRatePct ?? ''}
                onChange={e => {
                  const v = e.target.value;
                  setBtwRatePct(v === '' ? null : Number(v) as 9 | 21);
                }}
                className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Geen (0%)</option>
                <option value="9">9%</option>
                <option value="21">21%</option>
              </select>
            </div>
          )}

          {/* Tegenrekening */}
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Tegenrekening</label>
            <AccountPicker
              accounts={accounts}
              value={tegenrekeningId}
              onChange={setTegenrekeningId}
              placeholder="Kies tegenrekening…"
            />
          </div>
        </div>
      )}

      {/* ── Advanced mode: multi-line table ── */}
      {advancedMode && (
        <div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 pr-2 text-xs font-medium text-gray-500 w-2/5">Rekening</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-14">+/−</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-32">Bedrag</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500 w-24">BTW</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">Memo</th>
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map(row => {
                const acc = accounts.find(a => a.id === row.account_id);
                return (
                  <tr key={row.key}>
                    <td className="py-1.5 pr-2">
                      <AccountPicker accounts={accounts} value={row.account_id} onChange={id => updateRow(row.key, { account_id: id })} placeholder="Kies rekening…" />
                    </td>
                    <td className="py-1.5 px-2">
                      <button
                        type="button"
                        onClick={() => updateRow(row.key, { sign: row.sign === '+' ? '-' : '+' })}
                        className={`w-10 text-sm font-bold py-1 rounded border
                          ${row.sign === '+' ? 'bg-green-50 border-green-300 text-green-700' : 'bg-red-50 border-red-300 text-red-600'}`}
                      >
                        {row.sign}
                      </button>
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text" inputMode="decimal"
                        value={row.amountInput}
                        onChange={e => updateRow(row.key, { amountInput: e.target.value })}
                        placeholder="0,00"
                        className="w-full border border-gray-300 rounded px-2 py-1 text-sm text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      {(acc?.type === 'INCOME' || acc?.type === 'EXPENSE') ? (
                        <select
                          value={row.btwRatePct ?? ''}
                          onChange={e => { const v = e.target.value; updateRow(row.key, { btwRatePct: v === '' ? null : Number(v) as 9 | 21 }); }}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none"
                        >
                          <option value="">Geen</option>
                          <option value="9">9%</option>
                          <option value="21">21%</option>
                        </select>
                      ) : <span className="text-xs text-gray-400 px-2">—</span>}
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text" value={row.memo}
                        onChange={e => updateRow(row.key, { memo: e.target.value })}
                        placeholder="Optioneel"
                        className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 pl-1 text-center">
                      <button type="button" onClick={() => removeRow(row.key)} disabled={rows.length <= 2}
                        className="text-gray-300 hover:text-red-400 disabled:opacity-30 text-lg leading-none">×</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between mt-2">
            <button type="button" onClick={addRow} className="text-sm text-blue-600 hover:text-blue-800">+ Rij toevoegen</button>
            <div className={`text-sm font-mono font-semibold px-3 py-1 rounded ${advancedIsBalanced ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
              {advancedIsBalanced ? 'In balans ✓' : `Verschil: ${formatCents(advancedBalance)}`}
            </div>
          </div>
        </div>
      )}

      {/* Validation errors */}
      {errors.length > 0 && (
        <ul className="bg-red-50 border border-red-200 rounded px-3 py-2 space-y-1">
          {errors.map((e, i) => <li key={i} className="text-xs text-red-700">{e}</li>)}
        </ul>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-3 flex-wrap pt-1">
        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm px-5 py-2 rounded font-medium"
        >
          {saving ? 'Opslaan…' : initialData ? 'Bijwerken' : 'Boeking opslaan'}
        </button>
        <button type="button" onClick={onCancel} className="border border-gray-300 text-gray-700 text-sm px-4 py-2 rounded hover:bg-gray-50">
          Annuleren
        </button>
        {!advancedMode && (
          <button type="button" onClick={switchToAdvanced} className="text-xs text-gray-400 hover:text-gray-600 ml-auto">
            Meer regels toevoegen →
          </button>
        )}
        {initialData && (
          <span className="text-xs text-gray-400 ml-auto">Kenmerk: #{initialData.reference}</span>
        )}
      </div>
    </form>
  );
}
