// src/components/journal/JournalEntryForm.tsx
// Mutaties booking form — 4 booking types matching e-boekhouden style.
//
// New booking: choose one of 4 types, pick bankrekening (1010/1000), fill details.
// Edit booking: always shows simple Rekening + Tegenrekening form (type already committed).
//
// Type logic:
//   geld_ontvangen        → Bank DR ↔ Tegenrekening CR  (user picks tegenrekening)
//   geld_uitgegeven       → Tegenrekening DR ↔ Bank CR  (user picks tegenrekening)
//   factuurbetaling_ontvangen → Bank DR ↔ 1100 Debiteuren CR  (auto, from SENT open invoice)
//   factuurbetaling_verstuurd  → 3000 Crediteuren DR ↔ Bank CR (auto, from RECEIVED open invoice)

import { useState, useEffect, useMemo } from 'react';
import type { Account, AccountType } from '@/lib/accounts';
import type { TransactionWithSplits, SplitInput } from '@/lib/transactions';
import { createJournalEntry, updateJournalEntry } from '@/lib/transactions';
import { getOpenInvoices, updateInvoice, type Invoice } from '@/lib/invoices';
import { parseDutchAmountToCents } from '@/lib/format';
import { AccountPicker } from '@/components/accounts/AccountPicker';
import type { FiscalYear } from '@/lib/fiscalYears';

// ─── Types ────────────────────────────────────────────────────────────────────

type BookingType =
  | 'geld_ontvangen'
  | 'geld_uitgegeven'
  | 'factuurbetaling_ontvangen'
  | 'factuurbetaling_verstuurd';

const BOOKING_TYPE_LABELS: Record<BookingType, string> = {
  geld_ontvangen:              'Geld ontvangen',
  geld_uitgegeven:             'Geld uitgegeven',
  factuurbetaling_ontvangen:   'Factuurbetaling ontvangen',
  factuurbetaling_verstuurd:   'Factuurbetaling verstuurd',
};

// For edit mode: simple 2-field form (no type choice)
interface SimpleEditState {
  rekeningId: number | null;
  tegenrekeningId: number | null;
  amountInput: string;
  richting: '+' | '-';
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

function formatAmountFromCents(cents: number): string {
  return (Math.abs(cents) / 100).toFixed(2).replace('.', ',');
}

function formatInvoiceLabel(inv: Invoice): string {
  const total = ((inv.excl_amount_cents + inv.btw_amount_cents) / 100).toFixed(2).replace('.', ',');
  return `${inv.factuurnummer} — ${inv.counterparty} — €${total} (${inv.date})`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function JournalEntryForm({
  accounts,
  fiscalYear,
  initialData,
  onSave,
  onCancel,
}: JournalEntryFormProps) {
  // ── Shared fields ──────────────────────────────────────────────────────────
  const [date, setDate]               = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving]           = useState(false);
  const [errors, setErrors]           = useState<string[]>([]);

  // ── NEW booking: 4-type form ──────────────────────────────────────────────
  const [bookingType, setBookingType]     = useState<BookingType>('geld_ontvangen');
  const [bankrekeningId, setBankrekeningId] = useState<number | null>(null);
  const [tegenrekeningId, setTegenrekeningId] = useState<number | null>(null);
  const [amountInput, setAmountInput]     = useState('');
  const [btwRatePct, setBtwRatePct]       = useState<null | 9 | 21>(null);

  // Factuurbetalingen
  const [openInvoices, setOpenInvoices]   = useState<Invoice[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);

  // ── EDIT booking: simple rekening/tegenrekening form ─────────────────────
  const [editState, setEditState] = useState<SimpleEditState>({
    rekeningId: null, tegenrekeningId: null,
    amountInput: '', richting: '+', btwRatePct: null,
  });

  const isEdit = !!initialData;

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
      if (splits.length >= 2) {
        const s0 = splits[0];
        const s1 = splits[1];
        const rek  = accounts.find(a => a.id === s0.account_id);
        const naturalAmt = s0.amount_cents * normalSideMultiplier(rek?.type);
        const btwSplit   = [s0, s1].find(s => s.btw_code);
        setEditState({
          rekeningId: s0.account_id,
          tegenrekeningId: s1.account_id,
          richting: naturalAmt >= 0 ? '+' : '-',
          amountInput: formatAmountFromCents(s0.amount_cents),
          btwRatePct: extractBtwRate(btwSplit?.btw_code),
        });
      }
    } else {
      setDate(clampedDate);
      setDescription('');
      setAmountInput('');
      setBtwRatePct(null);
      setTegenrekeningId(null);
      setSelectedInvoiceId(null);
      // Default bankrekening = 1010 Bank
      const bank = accounts.find(a => a.code === '1010') ?? accounts.find(a => a.type === 'ASSET');
      setBankrekeningId(bank?.id ?? null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, fiscalYear]);

  // Load open invoices when factuur type is selected
  useEffect(() => {
    if (isEdit) return;
    const direction =
      bookingType === 'factuurbetaling_ontvangen' ? 'SENT' :
      bookingType === 'factuurbetaling_verstuurd'  ? 'RECEIVED' : null;
    if (!direction) { setOpenInvoices([]); return; }
    getOpenInvoices(direction).then(setOpenInvoices).catch(() => setOpenInvoices([]));
  }, [bookingType, isEdit]);

  // Pre-fill amount + BTW when invoice is selected
  const selectedInvoice = useMemo(() =>
    openInvoices.find(i => i.id === selectedInvoiceId) ?? null,
    [openInvoices, selectedInvoiceId]
  );
  useEffect(() => {
    if (!selectedInvoice) return;
    const total = selectedInvoice.excl_amount_cents + selectedInvoice.btw_amount_cents;
    setAmountInput(formatAmountFromCents(total));
    setBtwRatePct(selectedInvoice.btw_rate_pct === 0 ? null : selectedInvoice.btw_rate_pct as 9 | 21);
    // Auto-fill description if empty
    setDescription(prev => prev.trim()
      ? prev
      : `Betaling ${selectedInvoice.factuurnummer} ${selectedInvoice.counterparty}`);
  }, [selectedInvoice]);

  // ── Derived: bank accounts list ────────────────────────────────────────────
  const bankAccounts = useMemo(() =>
    accounts.filter(a => a.type === 'ASSET' && a.is_active === 1 &&
      (a.code.startsWith('10') || a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('kas'))
    ), [accounts]);

  // Tegenrekening for factuurbetalingen: fixed system accounts
  const debiteurenAccount  = accounts.find(a => a.code === '1100');
  const crediteurenAccount = accounts.find(a => a.code === '3000');

  // For geld types: which account type makes sense for tegenrekening?
  const tegenrekeningFilter = bookingType === 'geld_ontvangen'
    ? (a: Account) => a.type === 'INCOME' || a.type === 'EQUITY' || a.type === 'LIABILITY'
    : (a: Account) => a.type === 'EXPENSE' || a.type === 'ASSET';

  // For BTW: shown when tegenrekening is INCOME or EXPENSE
  const tegenAccount    = accounts.find(a => a.id === tegenrekeningId);
  const showBtw         = tegenAccount?.type === 'INCOME' || tegenAccount?.type === 'EXPENSE';
  const isFactuurType   = bookingType === 'factuurbetaling_ontvangen' || bookingType === 'factuurbetaling_verstuurd';

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): string[] {
    const errs: string[] = [];
    if (!date) errs.push('Datum is verplicht.');
    if (date && (date < fiscalYear.start_date || date > fiscalYear.end_date))
      errs.push(`Datum moet binnen boekjaar ${fiscalYear.year} vallen.`);
    if (!description.trim()) errs.push('Omschrijving is verplicht.');

    if (isEdit) {
      if (!editState.rekeningId)      errs.push('Selecteer een rekening.');
      if (!editState.tegenrekeningId) errs.push('Selecteer een tegenrekening.');
      if (!editState.amountInput.trim()) errs.push('Voer een bedrag in.');
      else { try { parseDutchAmountToCents(editState.amountInput); } catch { errs.push('Ongeldig bedrag.'); } }
    } else {
      if (!bankrekeningId) errs.push('Selecteer een bankrekening.');
      if (isFactuurType) {
        if (!selectedInvoiceId) errs.push('Selecteer een openstaande factuur.');
        if (bookingType === 'factuurbetaling_ontvangen' && !debiteurenAccount)
          errs.push('Rekening 1100 Debiteuren niet gevonden in rekeningschema.');
        if (bookingType === 'factuurbetaling_verstuurd' && !crediteurenAccount)
          errs.push('Rekening 3000 Crediteuren niet gevonden in rekeningschema.');
      } else {
        if (!tegenrekeningId) errs.push('Selecteer een tegenrekening.');
      }
      if (!amountInput.trim()) errs.push('Voer een bedrag in.');
      else { try { parseDutchAmountToCents(amountInput); } catch { errs.push('Ongeldig bedrag.'); } }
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
    let invoiceIdToLink: number | null = null;

    if (isEdit) {
      // Edit: simple rekening/tegenrekening
      const rek  = accounts.find(a => a.id === editState.rekeningId);
      const tegen = accounts.find(a => a.id === editState.tegenrekeningId);
      const absCents   = parseDutchAmountToCents(editState.amountInput);
      const signFactor = editState.richting === '+' ? 1 : -1;
      const rCents     = absCents * signFactor * normalSideMultiplier(rek?.type);
      const btwAccount = (rek?.type === 'INCOME' || rek?.type === 'EXPENSE') ? rek
                       : (tegen?.type === 'INCOME' || tegen?.type === 'EXPENSE') ? tegen : null;
      const btwCode    = btwAccount ? resolveBtwCode(editState.btwRatePct, btwAccount.type) : null;
      splits = [
        { account_id: editState.rekeningId!, amount_cents: rCents,
          btw_code: (rek === btwAccount ? btwCode : null) ?? rek?.btw_code ?? null },
        { account_id: editState.tegenrekeningId!, amount_cents: -rCents,
          btw_code: (tegen === btwAccount ? btwCode : null) ?? tegen?.btw_code ?? null },
      ];
    } else {
      const absCents = parseDutchAmountToCents(amountInput);

      if (bookingType === 'geld_ontvangen') {
        // Bank DR (positive) / Tegenrekening CR (negative)
        const btwCode = showBtw ? resolveBtwCode(btwRatePct, tegenAccount?.type) : null;
        splits = [
          { account_id: bankrekeningId!, amount_cents: absCents },
          { account_id: tegenrekeningId!, amount_cents: -absCents, btw_code: btwCode },
        ];
      } else if (bookingType === 'geld_uitgegeven') {
        // Tegenrekening DR (positive) / Bank CR (negative)
        const btwCode = showBtw ? resolveBtwCode(btwRatePct, tegenAccount?.type) : null;
        splits = [
          { account_id: tegenrekeningId!, amount_cents: absCents, btw_code: btwCode },
          { account_id: bankrekeningId!, amount_cents: -absCents },
        ];
      } else if (bookingType === 'factuurbetaling_ontvangen') {
        // Bank DR / Debiteuren CR
        splits = [
          { account_id: bankrekeningId!, amount_cents: absCents },
          { account_id: debiteurenAccount!.id, amount_cents: -absCents },
        ];
        invoiceIdToLink = selectedInvoiceId;
      } else {
        // factuurbetaling_verstuurd: Crediteuren DR / Bank CR
        splits = [
          { account_id: crediteurenAccount!.id, amount_cents: absCents },
          { account_id: bankrekeningId!, amount_cents: -absCents },
        ];
        invoiceIdToLink = selectedInvoiceId;
      }
    }

    setSaving(true);
    try {
      if (initialData) {
        await updateJournalEntry(initialData.id, { date, description, splits });
      } else {
        const newTxId = await createJournalEntry({ date, description, fiscal_year_id: fiscalYear.id, splits });
        if (invoiceIdToLink) {
          await updateInvoice(invoiceIdToLink, { transaction_id: newTxId });
        }
      }
      await onSave();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Opslaan mislukt.']);
    } finally {
      setSaving(false);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">

      {/* ── Booking type selector (new bookings only) ── */}
      {!isEdit && (
        <div className="flex flex-wrap gap-2">
          {(Object.entries(BOOKING_TYPE_LABELS) as [BookingType, string][]).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => { setBookingType(type); setSelectedInvoiceId(null); setTegenrekeningId(null); setBtwRatePct(null); setAmountInput(''); }}
              className={`px-3 py-1.5 text-sm rounded-full border font-medium transition-colors
                ${bookingType === type
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'border-gray-300 text-gray-600 hover:border-blue-400 hover:text-blue-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {isEdit && (
        <div className="text-xs text-gray-400 font-medium uppercase tracking-wide">Boeking bewerken</div>
      )}

      {/* ── Date + Description ── */}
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
          <label className="block text-xs font-medium text-gray-600 mb-1">Omschrijving *</label>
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

      {/* ── EDIT mode: simple rekening + tegenrekening ── */}
      {isEdit && (
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Rekening</label>
            <AccountPicker accounts={accounts} value={editState.rekeningId}
              onChange={id => setEditState(s => ({ ...s, rekeningId: id }))} placeholder="Kies rekening…" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Richting</label>
            <button type="button"
              onClick={() => setEditState(s => ({ ...s, richting: s.richting === '+' ? '-' : '+' }))}
              className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors
                ${editState.richting === '+'
                  ? 'bg-green-50 border-green-300 text-green-700' : 'bg-red-50 border-red-300 text-red-600'}`}
            >
              {editState.richting === '+' ? 'Toename' : 'Afname'}
            </button>
          </div>
          <div className="w-36">
            <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag</label>
            <input type="text" inputMode="decimal" value={editState.amountInput}
              onChange={e => setEditState(s => ({ ...s, amountInput: e.target.value }))}
              placeholder="0,00"
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          {(() => {
            const rek   = accounts.find(a => a.id === editState.rekeningId);
            const tegen = accounts.find(a => a.id === editState.tegenrekeningId);
            const showB = rek?.type === 'INCOME' || rek?.type === 'EXPENSE' ||
                          tegen?.type === 'INCOME' || tegen?.type === 'EXPENSE';
            return showB ? (
              <div className="w-28">
                <label className="block text-xs font-medium text-gray-600 mb-1">BTW</label>
                <select value={editState.btwRatePct ?? ''}
                  onChange={e => { const v = e.target.value; setEditState(s => ({ ...s, btwRatePct: v === '' ? null : Number(v) as 9 | 21 })); }}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">Geen (0%)</option>
                  <option value="9">9%</option>
                  <option value="21">21%</option>
                </select>
              </div>
            ) : null;
          })()}
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Tegenrekening</label>
            <AccountPicker accounts={accounts} value={editState.tegenrekeningId}
              onChange={id => setEditState(s => ({ ...s, tegenrekeningId: id }))} placeholder="Kies tegenrekening…" />
          </div>
        </div>
      )}

      {/* ── NEW booking: bankrekening + type-specific fields ── */}
      {!isEdit && (
        <div className="space-y-3">
          {/* Bankrekening selector */}
          <div className="flex flex-wrap gap-3 items-end">
            <div className="w-64">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bankrekening</label>
              <select
                value={bankrekeningId ?? ''}
                onChange={e => setBankrekeningId(Number(e.target.value))}
                className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="" disabled>Kies bankrekening…</option>
                {bankAccounts.map(a => (
                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Factuurbetaling: open posts picker */}
          {isFactuurType && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {bookingType === 'factuurbetaling_ontvangen'
                  ? 'Open post (verstuurde facturen)'
                  : 'Open post (ontvangen facturen)'}
              </label>
              {openInvoices.length === 0 ? (
                <p className="text-sm text-gray-400 italic">
                  Geen openstaande facturen gevonden.
                </p>
              ) : (
                <select
                  value={selectedInvoiceId ?? ''}
                  onChange={e => setSelectedInvoiceId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Kies een factuur…</option>
                  {openInvoices.map(inv => (
                    <option key={inv.id} value={inv.id}>{formatInvoiceLabel(inv)}</option>
                  ))}
                </select>
              )}
              {selectedInvoice && (
                <div className="mt-2 text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded px-3 py-2 flex flex-wrap gap-4">
                  <span>
                    <span className="font-medium">Tegenrekening:</span>{' '}
                    {bookingType === 'factuurbetaling_ontvangen'
                      ? `${debiteurenAccount?.code ?? '?'} — ${debiteurenAccount?.name ?? 'Debiteuren'}`
                      : `${crediteurenAccount?.code ?? '?'} — ${crediteurenAccount?.name ?? 'Crediteuren'}`}
                  </span>
                  <span>
                    <span className="font-medium">BTW:</span>{' '}
                    {selectedInvoice.btw_rate_pct === 0 ? 'Geen' : `${selectedInvoice.btw_rate_pct}%`}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Geld ontvangen / uitgegeven: tegenrekening picker */}
          {!isFactuurType && (
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-600 mb-1">Tegenrekening</label>
              <AccountPicker
                accounts={accounts.filter(tegenrekeningFilter)}
                value={tegenrekeningId}
                onChange={id => { setTegenrekeningId(id); setBtwRatePct(null); }}
                placeholder="Kies tegenrekening…"
              />
            </div>
          )}

          {/* Bedrag + BTW row */}
          <div className="flex flex-wrap gap-3 items-end">
            <div className="w-40">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag (incl. BTW)</label>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                readOnly={isFactuurType && !!selectedInvoice}
                placeholder="0,00"
                className={`w-full border border-gray-300 rounded px-3 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500
                  ${isFactuurType && selectedInvoice ? 'bg-gray-50 text-gray-600' : ''}`}
              />
            </div>
            {/* BTW: shown for geld types with INCOME/EXPENSE tegenrekening */}
            {!isFactuurType && showBtw && (
              <div className="w-28">
                <label className="block text-xs font-medium text-gray-600 mb-1">BTW</label>
                <select
                  value={btwRatePct ?? ''}
                  onChange={e => { const v = e.target.value; setBtwRatePct(v === '' ? null : Number(v) as 9 | 21); }}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Geen (0%)</option>
                  <option value="9">9%</option>
                  <option value="21">21%</option>
                </select>
              </div>
            )}
            {/* Summary label */}
            {amountInput.trim() && (
              <div className={`text-sm font-medium px-3 py-1.5 rounded ${
                bookingType === 'geld_ontvangen' || bookingType === 'factuurbetaling_ontvangen'
                  ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50'}`}>
                {bookingType === 'geld_ontvangen' || bookingType === 'factuurbetaling_ontvangen'
                  ? '↑ Bank stijgt' : '↓ Bank daalt'}
              </div>
            )}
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
        <button type="button" onClick={onCancel}
          className="border border-gray-300 text-gray-700 text-sm px-4 py-2 rounded hover:bg-gray-50">
          Annuleren
        </button>
        {initialData && (
          <span className="text-xs text-gray-400 ml-auto">Kenmerk: #{initialData.reference}</span>
        )}
      </div>
    </form>
  );
}
