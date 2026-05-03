// src/components/facturen/InvoiceForm.tsx
// Inline form component for creating and editing invoices.
// Used in both create mode (initial=null) and edit mode (initial=Invoice).
// D-06: Dutch comma notation for amount input.
// BTW auto-calculated via decimal.js (D-05 equivalent for invoices).

import { useState, useEffect } from 'react';
import Decimal from 'decimal.js';
import {
  Invoice,
  InvoiceDirection,
  createInvoice,
  updateInvoice,
} from '../../lib/invoices';
import { parseDutchAmountToCents, formatCents } from '../../lib/format';
import { TransactionSummary, TransactionPicker } from './TransactionPicker';
import { upsertContact } from '../../lib/contacts';

interface InvoiceFormProps {
  direction: InvoiceDirection;
  initial?: Invoice | null;              // null/undefined = create mode; Invoice = edit mode
  transactions: TransactionSummary[];    // for TransactionPicker
  contacts: string[];                    // for counterparty autocomplete
  onSave: () => void;                    // called after successful save; caller reloads list
  onCancel: () => void;
}

export function InvoiceForm({ direction, initial, transactions, contacts, onSave, onCancel }: InvoiceFormProps) {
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

  // BTW auto-calc — runs when exclInput or btwRatePct changes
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

  async function handleSubmit() {
    // Validate
    if (!factuurnummer.trim()) { setError('Factuurnummer is verplicht.'); return; }
    if (!date)                 { setError('Datum is verplicht.'); return; }
    if (!counterparty.trim())  {
      setError(direction === 'SENT' ? 'Klant is verplicht.' : 'Leverancier is verplicht.');
      return;
    }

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
          transaction_id: transactionId,  // key always present → unlink works (D-11)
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
      await upsertContact(counterparty);
      onSave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Opslaan mislukt.');
    } finally {
      setSaving(false);
    }
  }

  // Compute excl cents for display in Totaal field
  let exclCentsDisplay = 0;
  try { exclCentsDisplay = parseDutchAmountToCents(exclInput); } catch { /* ignore */ }

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 mb-4 space-y-3">
      {/* Row 1: Factuurnummer | Datum | Klant/Leverancier */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-none w-full sm:w-48">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Factuurnummer
          </label>
          <input
            type="text"
            value={factuurnummer}
            onChange={e => setFactuurnummer(e.target.value)}
            placeholder="2024-001"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex-none w-full sm:w-40">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Datum
          </label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex-1 min-w-[160px]">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            {direction === 'SENT' ? 'Klant' : 'Leverancier'}
          </label>
          <input
            type="text"
            list="contacts-datalist"
            value={counterparty}
            onChange={e => setCounterparty(e.target.value)}
            placeholder={direction === 'SENT' ? 'Klantnaam' : 'Leveranciersnaam'}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <datalist id="contacts-datalist">
            {contacts.map(name => <option key={name} value={name} />)}
          </datalist>
        </div>
      </div>

      {/* Row 2: Excl. BTW | BTW-tarief | BTW-bedrag (readonly) | Totaal (readonly) */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Excl. BTW
          </label>
          <input
            type="text"
            value={exclInput}
            onChange={e => setExclInput(e.target.value)}
            placeholder="0,00"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex-none w-full sm:w-32">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            BTW-tarief
          </label>
          <select
            value={btwRatePct}
            onChange={e => setBtwRatePct(Number(e.target.value) as 0 | 9 | 21)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>0%</option>
            <option value={9}>9%</option>
            <option value={21}>21%</option>
          </select>
        </div>
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            BTW-bedrag
          </label>
          <div className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm bg-gray-100 text-gray-700">
            {formatCents(btwCents)}
          </div>
        </div>
        <div className="flex-none w-full sm:w-36">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Totaal
          </label>
          <div className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm bg-gray-100 text-gray-700">
            {formatCents(exclCentsDisplay + btwCents)}
          </div>
        </div>
      </div>

      {/* Row 3: Koppel boeking */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Koppel boeking
        </label>
        <TransactionPicker
          transactions={transactions}
          value={transactionId}
          onChange={setTransactionId}
        />
      </div>

      {/* Row 4: Error + buttons */}
      <div className="flex items-center gap-3 flex-wrap">
        {error && (
          <span className="text-sm text-red-600 flex-1">{error}</span>
        )}
        <div className="flex gap-2 ml-auto">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            Annuleren
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Opslaan…' : 'Opslaan'}
          </button>
        </div>
      </div>
    </div>
  );
}
