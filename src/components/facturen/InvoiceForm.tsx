// src/components/facturen/InvoiceForm.tsx
// Inline form for creating and editing invoices.
// - "Koppel boeking" removed: linkage is handled via Mutaties → Factuurbetaling
// - Counterparty autocomplete via contacts datalist (klant + leverancier share one table)
// - PDF/bijlage: file picker via Tauri dialog, path stored in DB, opened via opener plugin

import { useState, useEffect } from 'react';
import Decimal from 'decimal.js';
import { open as openFilePicker } from '@tauri-apps/plugin-dialog';
import { openPath } from '@tauri-apps/plugin-opener';
import { Invoice, InvoiceDirection, createInvoice, updateInvoice } from '../../lib/invoices';
import { parseDutchAmountToCents, formatCents } from '../../lib/format';
import { upsertContact } from '../../lib/contacts';
import { type Account } from '../../lib/accounts';
import { createJournalEntry, type SplitInput } from '../../lib/transactions';
import { AccountPicker } from '../accounts/AccountPicker';
import { getBtwPeriod } from '../../lib/btw';

interface InvoiceFormProps {
  direction: InvoiceDirection;
  initial?: Invoice | null;
  contacts: string[];
  accounts: Account[];
  fiscalYearId: number;
  onSave: () => void;
  onCancel: () => void;
}

function errString(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return JSON.stringify(e);
}

export function InvoiceForm({ direction, initial, contacts, accounts, fiscalYearId, onSave, onCancel }: InvoiceFormProps) {
  const [factuurnummer, setFactuurnummer] = useState(initial?.factuurnummer ?? '');
  const [date, setDate]                   = useState(initial?.date ?? new Date().toISOString().slice(0, 10));
  const [counterparty, setCounterparty]   = useState(initial?.counterparty ?? '');
  const [exclInput, setExclInput]         = useState(
    initial ? (initial.excl_amount_cents / 100).toFixed(2).replace('.', ',') : ''
  );
  const [btwRatePct, setBtwRatePct]       = useState<0 | 9 | 21>(initial?.btw_rate_pct ?? 21);
  const [btwCents, setBtwCents]           = useState<number>(initial?.btw_amount_cents ?? 0);
  const [attachmentPath, setAttachmentPath] = useState<string | null>(initial?.attachment_path ?? null);
  const [grootboekId, setGrootboekId]     = useState<number | null>(null);
  const [saving, setSaving]               = useState(false);
  const [error, setError]                 = useState<string | null>(null);

  // Auto-fill grootboekrekening for new invoices based on direction + BTW rate
  useEffect(() => {
    if (initial) return; // don't override on edit
    const code = direction === 'SENT'
      ? (btwRatePct === 21 ? '5000' : btwRatePct === 9 ? '5010' : '5020')
      : null; // RECEIVED: user must choose expense account
    setGrootboekId(code ? (accounts.find(a => a.code === code)?.id ?? null) : null);
  }, [direction, btwRatePct, accounts, initial]);

  // BTW auto-calc
  useEffect(() => {
    try {
      const cents = parseDutchAmountToCents(exclInput);
      const btw   = new Decimal(cents)
        .mul(btwRatePct).div(100)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
        .toNumber();
      setBtwCents(btw);
    } catch {
      setBtwCents(0);
    }
  }, [exclInput, btwRatePct]);

  async function pickAttachment() {
    try {
      const selected = await openFilePicker({
        multiple: false,
        filters: [{ name: 'Documenten', extensions: ['pdf', 'png', 'jpg', 'jpeg'] }],
      });
      if (selected) setAttachmentPath(selected as string);
    } catch (e) {
      setError('Bestandskiezer mislukt: ' + errString(e));
    }
  }

  async function openAttachment() {
    if (!attachmentPath) return;
    try {
      await openPath(attachmentPath);
    } catch (e) {
      setError('Kon bijlage niet openen: ' + errString(e));
    }
  }

  async function handleSubmit() {
    if (!factuurnummer.trim()) { setError('Factuurnummer is verplicht.'); return; }
    if (!date)                 { setError('Datum is verplicht.'); return; }
    if (!counterparty.trim())  {
      setError(direction === 'SENT' ? 'Klant is verplicht.' : 'Leverancier is verplicht.');
      return;
    }
    if (!initial && !grootboekId) {
      setError(direction === 'SENT'
        ? 'Selecteer een omzetrekening voor de BTW-aangifte.'
        : 'Selecteer een kostenrekening voor de BTW-aangifte.');
      return;
    }

    // Block booking in closed BTW periods (only for new invoices)
    if (!initial) {
      const invoiceYear    = parseInt(date.substring(0, 4), 10);
      const invoiceMonth   = parseInt(date.substring(5, 7), 10);
      const invoiceQuarter = invoiceMonth <= 3 ? 1
                           : invoiceMonth <= 6 ? 2
                           : invoiceMonth <= 9 ? 3
                           : 4 as 1 | 2 | 3 | 4;
      const btwPeriod = await getBtwPeriod(invoiceYear, invoiceQuarter as 1 | 2 | 3 | 4);
      if (btwPeriod && (btwPeriod.status === 'final' || btwPeriod.status === 'submitted')) {
        setError(
          `Deze factuur valt in BTW-kwartaal Q${invoiceQuarter} ${invoiceYear}, ` +
          `dat al is ${btwPeriod.status === 'submitted' ? 'ingediend' : 'afgesloten'}. ` +
          `Aanpassen is niet meer mogelijk.`
        );
        return;
      }
    }

    let exclCents: number;
    try {
      exclCents = parseDutchAmountToCents(exclInput);
    } catch (e) {
      setError(errString(e));
      return;
    }
    // Recompute BTW inline — never rely on btwCents state (async, may lag)
    const btwCentsCalc = btwRatePct > 0
      ? Math.round(exclCents * btwRatePct / 100)
      : 0;

    setSaving(true);
    setError(null);
    try {
      if (initial?.id) {
        await updateInvoice(initial.id, {
          factuurnummer, date, counterparty,
          excl_amount_cents: exclCents,
          btw_amount_cents: btwCentsCalc,
          btw_rate_pct: btwRatePct,
          attachment_path: attachmentPath,
          // Note: transaction_id intentionally NOT included here — preserve existing link
        });
      } else {
        await createInvoice({
          direction, factuurnummer, date, counterparty,
          excl_amount_cents: exclCents,
          btw_amount_cents: btwCentsCalc,
          btw_rate_pct: btwRatePct,
          attachment_path: attachmentPath,
          grootboekrekening_id: grootboekId,
        });

        // Auto-create accounting journal entry to capture revenue/expense + BTW
        if (grootboekId) {
          const btwCode = direction === 'SENT'
            ? (btwRatePct === 21 ? 'HOOG_VERK_21' : btwRatePct === 9 ? 'LAAG_VERK_9' : null)
            : (btwRatePct === 21 ? 'HOOG_INK_21'  : btwRatePct === 9 ? 'LAAG_INK_9'  : null);
          const btwCounterCode = direction === 'SENT'
            ? (btwRatePct === 21 ? '1520' : '1525')
            : (btwRatePct === 21 ? '1510' : '1515');
          const debtorCode = direction === 'SENT' ? '1100' : '3000';

          const debtorAcct = accounts.find(a => a.code === debtorCode);
          if (!debtorAcct) throw new Error(`Grootboekrekening ${debtorCode} niet gevonden. Herstart de app en probeer opnieuw.`);

          const btwAcct = btwCentsCalc > 0 ? accounts.find(a => a.code === btwCounterCode) : null;
          if (btwCentsCalc > 0 && !btwAcct) throw new Error(`BTW-rekening ${btwCounterCode} niet gevonden. Herstart de app en probeer opnieuw.`);

          const totalCents = exclCents + btwCentsCalc;
          const splits: SplitInput[] = direction === 'SENT'
            ? [
                { account_id: debtorAcct.id,  amount_cents: totalCents },                                          // 1100 Debiteuren DR
                { account_id: grootboekId,     amount_cents: -exclCents },                                          // Revenue CR
                ...(btwAcct ? [{ account_id: btwAcct.id, amount_cents: -btwCentsCalc, btw_code: btwCode }] : []),  // 1520 BTW schuld CR
              ]
            : [
                { account_id: grootboekId,    amount_cents: exclCents,      btw_code: btwCode },                    // Expense DR
                ...(btwAcct ? [{ account_id: btwAcct.id, amount_cents: btwCentsCalc, btw_code: btwCode }] : []),   // 1510 BTW vordering DR
                { account_id: debtorAcct.id,  amount_cents: -totalCents },                                          // 3000 Crediteuren CR
              ];

          const txId = await createJournalEntry({
            date,
            description: `Factuur ${factuurnummer} — ${counterparty}`,
            fiscal_year_id: fiscalYearId,
            splits,
          });
          // Do NOT link txId to transaction_id — that field is reserved for the
          // payment transaction (booked via Mutaties → Factuurbetaling).
          // The journal entry above captures revenue/expense + BTW for the aangifte.
          void txId;
        }
      }
      // Non-fatal: contacts table might not exist yet on first run
      try { await upsertContact(counterparty); } catch { /* ignore */ }
      onSave();
    } catch (e) {
      setError(errString(e));
    } finally {
      setSaving(false);
    }
  }

  let exclCentsDisplay = 0;
  try { exclCentsDisplay = parseDutchAmountToCents(exclInput); } catch { /* ignore */ }

  const attachmentFilename = attachmentPath
    ? attachmentPath.split('/').pop() ?? attachmentPath
    : null;

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 mb-4 space-y-3">
      {/* Row 1: Factuurnummer | Datum | Klant/Leverancier */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-none w-full sm:w-44">
          <label className="block text-xs font-medium text-gray-600 mb-1">Factuurnummer</label>
          <input type="text" value={factuurnummer} onChange={e => setFactuurnummer(e.target.value)}
            placeholder="2024-001"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">Datum</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div className="flex-1 min-w-[160px]">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            {direction === 'SENT' ? 'Klant' : 'Leverancier'}
          </label>
          <input type="text" list="contacts-datalist"
            value={counterparty} onChange={e => setCounterparty(e.target.value)}
            placeholder={direction === 'SENT' ? 'Klantnaam' : 'Leveranciersnaam'}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <datalist id="contacts-datalist">
            {contacts.map(name => <option key={name} value={name} />)}
          </datalist>
        </div>
      </div>

      {/* Row 2: Excl. BTW | BTW-tarief | BTW-bedrag (readonly) | Totaal (readonly) */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">Excl. BTW</label>
          <input type="text" value={exclInput} onChange={e => setExclInput(e.target.value)}
            placeholder="0,00"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div className="flex-none w-full sm:w-32">
          <label className="block text-xs font-medium text-gray-600 mb-1">BTW-tarief</label>
          <select value={btwRatePct} onChange={e => setBtwRatePct(Number(e.target.value) as 0 | 9 | 21)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value={0}>0%</option>
            <option value={9}>9%</option>
            <option value={21}>21%</option>
          </select>
        </div>
        <div className="flex-none w-full sm:w-32">
          <label className="block text-xs font-medium text-gray-600 mb-1">BTW-bedrag</label>
          <div className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm bg-gray-100 text-gray-700">
            {formatCents(btwCents)}
          </div>
        </div>
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">Totaal</label>
          <div className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm bg-gray-100 font-medium text-gray-900">
            {formatCents(exclCentsDisplay + btwCents)}
          </div>
        </div>
      </div>

      {/* Row 2b: Grootboekrekening (new invoices only — drives auto-journal entry) */}
      {!initial ? (
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            {direction === 'SENT' ? 'Omzetrekening' : 'Kostenrekening'}{' '}
            <span className="text-red-500">*</span>{' '}
            <span className="text-gray-400 font-normal">(voor BTW-aangifte)</span>
          </label>
          <AccountPicker
            accounts={accounts.filter(a => a.is_active === 1 && (
              direction === 'SENT'
                ? a.type === 'INCOME'
                : a.type === 'EXPENSE'
            ))}
            value={grootboekId}
            onChange={setGrootboekId}
            placeholder={direction === 'SENT' ? 'Kies omzetrekening…' : 'Kies kostenrekening…'}
          />
        </div>
      ) : initial.grootboekrekening_id != null ? (
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            {direction === 'SENT' ? 'Omzetrekening' : 'Kostenrekening'}{' '}
            <span className="text-gray-400 font-normal">(voor BTW-aangifte — vastgelegd)</span>
          </label>
          <div className="px-3 py-1.5 text-sm border border-gray-200 rounded bg-gray-100 text-gray-400 cursor-not-allowed">
            {(() => {
              const acct = accounts.find(a => a.id === initial.grootboekrekening_id);
              return acct ? `${acct.code} — ${acct.name}` : `Rekening #${initial.grootboekrekening_id}`;
            })()}
          </div>
        </div>
      ) : null}

      {/* Row 3: Bijlage */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Bijlage (PDF)</label>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={pickAttachment}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded text-gray-700 hover:bg-gray-100">
            📎 {attachmentFilename ? 'Wijzigen' : 'Bestand kiezen'}
          </button>
          {attachmentFilename && (
            <>
              <button type="button" onClick={openAttachment}
                className="text-sm text-blue-600 hover:text-blue-800 underline truncate max-w-xs">
                {attachmentFilename}
              </button>
              <button type="button" onClick={() => setAttachmentPath(null)}
                className="text-xs text-red-400 hover:text-red-600">✕</button>
            </>
          )}
        </div>
      </div>

      {/* Error + buttons */}
      <div className="flex items-center gap-3 flex-wrap">
        {error && <span className="text-sm text-red-600 flex-1">{error}</span>}
        <div className="flex gap-2 ml-auto">
          <button type="button" onClick={onCancel} disabled={saving}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded text-gray-700 hover:bg-gray-100 disabled:opacity-50">
            Annuleren
          </button>
          <button type="button" onClick={handleSubmit} disabled={saving}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Opslaan…' : 'Opslaan'}
          </button>
        </div>
      </div>
    </div>
  );
}
