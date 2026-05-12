// src/components/journal/JournalEntryForm.tsx
// Mutaties booking form — 4 booking types matching e-boekhouden style.
//
// Layout for new bookings:
//   [Datum] [Bankrekening]
//   [Booking type pills]
//   [Omschrijving]
//   geld:     [Tegenrekening flex] [Bedrag excl.] [BTW%] [=Totaal]
//   factuur:  [Open post picker]   [readonly bedrag] [info box]
//
// Edit: simple [Rekening] [±] [Bedrag] [BTW] [Tegenrekening]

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
  geld_ontvangen:            'Geld ontvangen',
  geld_uitgegeven:           'Geld uitgegeven',
  factuurbetaling_ontvangen: 'Factuurbetaling ontvangen',
  factuurbetaling_verstuurd: 'Factuurbetaling verstuurd',
};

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

function resolveBtwCode(rate: null | 0 | 9 | 21, accountType: AccountType | undefined): string | null {
  if (!rate || !accountType) return null;
  if (accountType === 'INCOME')  return rate === 21 ? 'HOOG_VERK_21' : 'LAAG_VERK_9';
  if (accountType === 'EXPENSE') return rate === 21 ? 'HOOG_INK_21'  : 'LAAG_INK_9';
  return null;
}

function formatCentsAsInput(cents: number): string {
  return (Math.abs(cents) / 100).toFixed(2).replace('.', ',');
}

function computeBtwCents(exclCents: number, pct: 0 | 9 | 21): number {
  return Math.round(exclCents * pct / 100);
}

function formatInvoiceLabel(inv: Invoice): string {
  const total = ((inv.excl_amount_cents + inv.btw_amount_cents) / 100).toFixed(2).replace('.', ',');
  return `${inv.factuurnummer} — ${inv.counterparty} — €${total} (${inv.date})`;
}

function errString(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return JSON.stringify(err);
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

  // ── New booking state ──────────────────────────────────────────────────────
  const [bookingType, setBookingType]       = useState<BookingType>('geld_ontvangen');
  const [bankrekeningId, setBankrekeningId] = useState<number | null>(null);
  const [tegenrekeningId, setTegenrekeningId] = useState<number | null>(null);
  // bedragInput = excl. BTW amount
  const [bedragInput, setBedragInput]       = useState('');
  const [btwPct, setBtwPct]                 = useState<0 | 9 | 21>(0);

  // Factuurbetaling
  const [openInvoices, setOpenInvoices]         = useState<Invoice[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);

  // ── Edit state ─────────────────────────────────────────────────────────────
  const [editRekeningId, setEditRekeningId]       = useState<number | null>(null);
  const [editTegenId, setEditTegenId]             = useState<number | null>(null);
  const [editBedragInput, setEditBedragInput]     = useState('');
  const [editRichting, setEditRichting]           = useState<'+' | '-'>('+');
  const [editBtwPct, setEditBtwPct]               = useState<0 | 9 | 21>(0);

  const isEdit        = !!initialData;
  const isFactuurType = bookingType === 'factuurbetaling_ontvangen' || bookingType === 'factuurbetaling_verstuurd';

  // ── Initialization ────────────────────────────────────────────────────────

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const clamped = today < fiscalYear.start_date ? fiscalYear.start_date
                  : today > fiscalYear.end_date   ? fiscalYear.end_date
                  : today;
    setErrors([]);

    if (initialData) {
      setDate(initialData.date);
      setDescription(initialData.description);
      const s = initialData.splits;
      if (s.length >= 2) {
        const rek  = accounts.find(a => a.id === s[0].account_id);
        const nat  = s[0].amount_cents * normalSideMultiplier(rek?.type);
        const btwSplit = s.find(x => x.btw_code);
        setEditRekeningId(s[0].account_id);
        setEditTegenId(s[1].account_id);
        setEditRichting(nat >= 0 ? '+' : '-');
        setEditBedragInput(formatCentsAsInput(s[0].amount_cents));
        setEditBtwPct(extractBtwRate(btwSplit?.btw_code) ?? 0);
      }
    } else {
      setDate(clamped);
      setDescription('');
      setBedragInput('');
      setBtwPct(0);
      setTegenrekeningId(null);
      setSelectedInvoiceId(null);
      // Default bankrekening = 1010 Bank betaalrekening
      const bank = accounts.find(a => a.code === '1010') ?? accounts.find(a => a.type === 'ASSET');
      setBankrekeningId(bank?.id ?? null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, fiscalYear]);

  // ── Load open invoices when factuur type selected ──────────────────────────
  useEffect(() => {
    if (isEdit) return;
    const dir = bookingType === 'factuurbetaling_ontvangen' ? 'SENT'
              : bookingType === 'factuurbetaling_verstuurd'  ? 'RECEIVED' : null;
    if (!dir) { setOpenInvoices([]); return; }
    getOpenInvoices(dir).then(setOpenInvoices).catch(() => setOpenInvoices([]));
  }, [bookingType, isEdit]);

  // ── Auto-fill from selected invoice ───────────────────────────────────────
  const selectedInvoice = useMemo(() =>
    openInvoices.find(i => i.id === selectedInvoiceId) ?? null,
    [openInvoices, selectedInvoiceId]
  );
  useEffect(() => {
    if (!selectedInvoice) return;
    setBedragInput(formatCentsAsInput(selectedInvoice.excl_amount_cents));
    setBtwPct(selectedInvoice.btw_rate_pct as 0 | 9 | 21);
    setDescription(prev =>
      prev.trim() ? prev : `Betaling ${selectedInvoice.factuurnummer} ${selectedInvoice.counterparty}`
    );
  }, [selectedInvoice]);

  // ── Derived values ────────────────────────────────────────────────────────

  const bankAccounts = useMemo(() =>
    accounts.filter(a => a.type === 'ASSET' && a.is_active === 1 &&
      (a.code.startsWith('10') || a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('kas'))
    ), [accounts]);

  const debiteurenAccount  = accounts.find(a => a.code === '1100');
  const crediteurenAccount = accounts.find(a => a.code === '3000');
  const tegenAccount       = accounts.find(a => a.id === tegenrekeningId);

  // Computed BTW & total for display
  const exclCents = useMemo(() => {
    try { return parseDutchAmountToCents(bedragInput); } catch { return null; }
  }, [bedragInput]);

  const btwCents   = exclCents !== null ? computeBtwCents(exclCents, btwPct) : null;
  const totalCents = exclCents !== null && btwCents !== null ? exclCents + btwCents : null;

  function fmtEuro(cents: number): string {
    return `€ ${(cents / 100).toFixed(2).replace('.', ',')}`;
  }

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): string[] {
    const errs: string[] = [];
    if (!date) errs.push('Datum is verplicht.');
    if (date && (date < fiscalYear.start_date || date > fiscalYear.end_date))
      errs.push(`Datum moet binnen boekjaar ${fiscalYear.year} vallen.`);
    if (!description.trim()) errs.push('Omschrijving is verplicht.');

    if (isEdit) {
      if (!editRekeningId) errs.push('Selecteer een rekening.');
      if (!editTegenId)    errs.push('Selecteer een tegenrekening.');
      if (!editBedragInput.trim()) errs.push('Voer een bedrag in.');
      else { try { parseDutchAmountToCents(editBedragInput); } catch (e) { errs.push(errString(e)); } }
    } else {
      if (!bankrekeningId) errs.push('Selecteer een bankrekening.');
      if (isFactuurType) {
        if (!selectedInvoiceId) errs.push('Selecteer een openstaande factuur.');
        if (bookingType === 'factuurbetaling_ontvangen' && !debiteurenAccount)
          errs.push('Rekening 1100 Debiteuren niet gevonden.');
        if (bookingType === 'factuurbetaling_verstuurd' && !crediteurenAccount)
          errs.push('Rekening 3000 Crediteuren niet gevonden.');
      } else {
        if (!tegenrekeningId) errs.push('Selecteer een tegenrekening.');
      }
      if (!bedragInput.trim()) errs.push('Voer een bedrag in.');
      else { try { parseDutchAmountToCents(bedragInput); } catch (e) { errs.push(errString(e)); } }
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
      const rek   = accounts.find(a => a.id === editRekeningId);
      const tegen = accounts.find(a => a.id === editTegenId);
      const absCents   = parseDutchAmountToCents(editBedragInput);
      const signFactor = editRichting === '+' ? 1 : -1;
      const rCents     = absCents * signFactor * normalSideMultiplier(rek?.type);
      const btwAcct    = (rek?.type === 'INCOME' || rek?.type === 'EXPENSE') ? rek
                       : (tegen?.type === 'INCOME' || tegen?.type === 'EXPENSE') ? tegen : null;
      const btwCode    = btwAcct ? resolveBtwCode(editBtwPct, btwAcct.type) : null;
      splits = [
        { account_id: editRekeningId!,  amount_cents: rCents,  btw_code: (rek === btwAcct ? btwCode : null) ?? rek?.btw_code ?? null },
        { account_id: editTegenId!, amount_cents: -rCents, btw_code: (tegen === btwAcct ? btwCode : null) ?? tegen?.btw_code ?? null },
      ];
    } else {
      const exclCentsVal  = parseDutchAmountToCents(bedragInput);
      const btwCentsVal   = computeBtwCents(exclCentsVal, btwPct);
      const totalCentsVal = exclCentsVal + btwCentsVal;
      const btwCode       = resolveBtwCode(btwPct, tegenAccount?.type);

      // BTW counter-accounts: 1520/1525 for revenue BTW schuld, 1510/1515 for purchase BTW vordering
      const btwSchuldAcct = btwCode === 'HOOG_VERK_21' ? accounts.find(a => a.code === '1520')
                          : btwCode === 'LAAG_VERK_9'  ? accounts.find(a => a.code === '1525')
                          : null;
      const btwVorderingAcct = btwCode === 'HOOG_INK_21' ? accounts.find(a => a.code === '1510')
                             : btwCode === 'LAAG_INK_9'  ? accounts.find(a => a.code === '1515')
                             : null;

      if (bookingType === 'geld_ontvangen') {
        if (btwCentsVal > 0 && btwSchuldAcct) {
          // Bank DR (total) / Revenue CR (excl, btw_code) / BTW schuld CR (btwCents, btw_code)
          splits = [
            { account_id: bankrekeningId!, amount_cents: totalCentsVal },
            { account_id: tegenrekeningId!, amount_cents: -exclCentsVal, btw_code: btwCode },
            { account_id: btwSchuldAcct.id, amount_cents: -btwCentsVal, btw_code: btwCode },
          ];
        } else {
          // No BTW: Bank DR / Tegenrekening CR
          splits = [
            { account_id: bankrekeningId!, amount_cents: totalCentsVal },
            { account_id: tegenrekeningId!, amount_cents: -totalCentsVal, btw_code: btwCode },
          ];
        }
      } else if (bookingType === 'geld_uitgegeven') {
        if (btwCentsVal > 0 && btwVorderingAcct) {
          // Cost DR (excl, btw_code) / BTW vordering DR (btwCents, btw_code) / Bank CR (total)
          splits = [
            { account_id: tegenrekeningId!, amount_cents: exclCentsVal, btw_code: btwCode },
            { account_id: btwVorderingAcct.id, amount_cents: btwCentsVal, btw_code: btwCode },
            { account_id: bankrekeningId!, amount_cents: -totalCentsVal },
          ];
        } else {
          // No BTW: Tegenrekening DR / Bank CR
          splits = [
            { account_id: tegenrekeningId!, amount_cents: totalCentsVal, btw_code: btwCode },
            { account_id: bankrekeningId!, amount_cents: -totalCentsVal },
          ];
        };
      } else if (bookingType === 'factuurbetaling_ontvangen') {
        // Bank DR / 1100 Debiteuren CR
        splits = [
          { account_id: bankrekeningId!, amount_cents: totalCentsVal },
          { account_id: debiteurenAccount!.id, amount_cents: -totalCentsVal },
        ];
        invoiceIdToLink = selectedInvoiceId;
      } else {
        // factuurbetaling_verstuurd: 3000 Crediteuren DR / Bank CR
        splits = [
          { account_id: crediteurenAccount!.id, amount_cents: totalCentsVal },
          { account_id: bankrekeningId!, amount_cents: -totalCentsVal },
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
      setErrors([errString(err)]);
    } finally {
      setSaving(false);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  // Edit mode: which account shows BTW selector?
  const editRek   = accounts.find(a => a.id === editRekeningId);
  const editTegen = accounts.find(a => a.id === editTegenId);
  const editShowBtw = editRek?.type === 'INCOME'  || editRek?.type === 'EXPENSE' ||
                      editTegen?.type === 'INCOME' || editTegen?.type === 'EXPENSE';

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">

      {/* ── Row 1: Datum + Bankrekening (new) | Rekening (edit) ── */}
      <div className="flex flex-wrap gap-3">
        {/* Datum */}
        <div className="w-40">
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

        {/* Bankrekening (new) or Rekening (edit) */}
        {!isEdit ? (
          <div className="w-56">
            <label className="block text-xs font-medium text-gray-600 mb-1">Bankrekening</label>
            <select
              value={bankrekeningId ?? ''}
              onChange={e => setBankrekeningId(Number(e.target.value))}
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="" disabled>Kies…</option>
              {bankAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-medium text-gray-600 mb-1">Rekening</label>
              <AccountPicker accounts={accounts} value={editRekeningId}
                onChange={setEditRekeningId} placeholder="Kies rekening…" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Richting</label>
              <button type="button"
                onClick={() => setEditRichting(r => r === '+' ? '-' : '+')}
                className={`px-3 py-1.5 text-xs font-semibold rounded border whitespace-nowrap
                  ${editRichting === '+' ? 'bg-green-50 border-green-300 text-green-700' : 'bg-red-50 border-red-300 text-red-600'}`}
              >
                {editRichting === '+' ? 'Toename' : 'Afname'}
              </button>
            </div>
            <div className="w-36">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag</label>
              <input type="text" inputMode="decimal" value={editBedragInput}
                onChange={e => setEditBedragInput(e.target.value)} placeholder="0,00"
                className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            {editShowBtw && (
              <div className="w-24">
                <label className="block text-xs font-medium text-gray-600 mb-1">BTW</label>
                <select value={editBtwPct}
                  onChange={e => setEditBtwPct(Number(e.target.value) as 0 | 9 | 21)}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value={0}>Geen</option>
                  <option value={9}>9%</option>
                  <option value={21}>21%</option>
                </select>
              </div>
            )}
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-medium text-gray-600 mb-1">Tegenrekening</label>
              <AccountPicker accounts={accounts} value={editTegenId}
                onChange={setEditTegenId} placeholder="Kies tegenrekening…" />
            </div>
          </>
        )}
      </div>

      {/* ── Booking type pills (new only) ── */}
      {!isEdit && (
        <div className="flex flex-wrap gap-2">
          {(Object.entries(BOOKING_TYPE_LABELS) as [BookingType, string][]).map(([type, label]) => (
            <button key={type} type="button"
              onClick={() => {
                setBookingType(type);
                setSelectedInvoiceId(null);
                setTegenrekeningId(null);
                setBtwPct(0);
                setBedragInput('');
              }}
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

      {/* ── Omschrijving (full width) ── */}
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

      {/* ── NEW booking: booking-specific fields ── */}
      {!isEdit && (
        <>
          {/* Factuurbetaling: open post picker */}
          {isFactuurType ? (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {bookingType === 'factuurbetaling_ontvangen'
                  ? 'Open post — verstuurde facturen'
                  : 'Open post — ontvangen facturen'}
              </label>
              {openInvoices.length === 0 ? (
                <p className="text-sm text-gray-400 italic">Geen openstaande facturen gevonden.</p>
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

              {/* Bedrag + BTW + totaal (readonly from invoice) */}
              {selectedInvoice && (
                <div className="mt-3 flex flex-wrap gap-3 items-end">
                  <div className="w-36">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag (excl. BTW)</label>
                    <input type="text" value={bedragInput} readOnly
                      className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm text-right font-mono bg-gray-50 text-gray-500" />
                  </div>
                  <div className="w-20">
                    <label className="block text-xs font-medium text-gray-600 mb-1">BTW %</label>
                    <input type="text" value={`${btwPct}%`} readOnly
                      className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm bg-gray-50 text-gray-500 text-center" />
                  </div>
                  {btwCents !== null && btwCents > 0 && (
                    <div className="text-xs text-gray-500 py-1.5">
                      BTW: {fmtEuro(btwCents)}
                    </div>
                  )}
                  <div className="text-sm font-semibold text-gray-800 py-1.5">
                    Totaal: {totalCents !== null ? fmtEuro(totalCents) : '—'}
                  </div>
                  <div className="text-xs text-gray-500 py-1.5">
                    Tegenrekening:{' '}
                    {bookingType === 'factuurbetaling_ontvangen'
                      ? `${debiteurenAccount?.code ?? '?'} — ${debiteurenAccount?.name ?? 'Debiteuren'}`
                      : `${crediteurenAccount?.code ?? '?'} — ${crediteurenAccount?.name ?? 'Crediteuren'}`}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Geld ontvangen / uitgegeven */
            <div className="flex flex-wrap gap-3 items-end">
              {/* Tegenrekening */}
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium text-gray-600 mb-1">Tegenrekening</label>
                <AccountPicker
                  accounts={accounts.filter(a => a.is_active === 1)}
                  value={tegenrekeningId}
                  onChange={id => { setTegenrekeningId(id); setBtwPct(0); }}
                  placeholder="Kies tegenrekening…"
                />
              </div>

              {/* Bedrag excl. BTW */}
              <div className="w-36">
                <label className="block text-xs font-medium text-gray-600 mb-1">Bedrag (excl. BTW)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={bedragInput}
                  onChange={e => setBedragInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* BTW % */}
              <div className="w-24">
                <label className="block text-xs font-medium text-gray-600 mb-1">BTW %</label>
                <select
                  value={btwPct}
                  onChange={e => setBtwPct(Number(e.target.value) as 0 | 9 | 21)}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={0}>Geen (0%)</option>
                  <option value={9}>9%</option>
                  <option value={21}>21%</option>
                </select>
              </div>

              {/* Computed totaal */}
              {totalCents !== null && (
                <div className="py-1.5 space-y-0.5 text-xs text-gray-500">
                  {btwCents! > 0 && <div>BTW: {fmtEuro(btwCents!)}</div>}
                  <div className={`font-semibold ${bookingType === 'geld_ontvangen' ? 'text-green-700' : 'text-red-700'}`}>
                    {bookingType === 'geld_ontvangen' ? '↑ Bank ontvangt' : '↓ Bank betaalt'}{' '}
                    {fmtEuro(totalCents)}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Errors */}
      {errors.length > 0 && (
        <ul className="bg-red-50 border border-red-200 rounded px-3 py-2 space-y-1">
          {errors.map((err, i) => <li key={i} className="text-xs text-red-700">{err}</li>)}
        </ul>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 flex-wrap pt-1">
        <button type="submit" disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm px-5 py-2 rounded font-medium">
          {saving ? 'Opslaan…' : isEdit ? 'Bijwerken' : 'Boeking opslaan'}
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
