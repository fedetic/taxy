// src/components/facturen/FacturenPage.tsx
// Facturen page with Verzonden/Ontvangen tabs.
// - "Koppel boeking" removed: linkage via Mutaties → Factuurbetaling flow
// - Status column: "Open" / "Betaald" based on transaction_id
// - Bijlage column: 📎 icon if attachment_path is set

import { useState, useEffect, useCallback } from 'react';
import { useFiscalYear } from '../../contexts/FiscalYearContext';
import { Invoice, InvoiceDirection, getInvoices, softDeleteInvoice } from '../../lib/invoices';
import { openPath } from '@tauri-apps/plugin-opener';
import { formatCents } from '../../lib/format';
import { InvoiceForm } from './InvoiceForm';
import { getContacts } from '../../lib/contacts';
import { getActiveAccounts, type Account } from '../../lib/accounts';

export function FacturenPage() {
  const { activeFiscalYear } = useFiscalYear();
  const [tab, setTab]           = useState<InvoiceDirection>('SENT');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [contacts, setContacts] = useState<string[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading]   = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toast, setToast]       = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  const reload = useCallback(async () => {
    if (!activeFiscalYear) return;
    const dateRange = { from: activeFiscalYear.start_date, to: activeFiscalYear.end_date };
    const [invs, ctcts, accs] = await Promise.all([
      getInvoices(tab, dateRange),
      getContacts().catch(() => [] as string[]),
      getActiveAccounts().catch(() => [] as Account[]),
    ]);
    setInvoices(invs);
    setContacts(ctcts);
    setAccounts(accs);
  }, [activeFiscalYear, tab]);

  useEffect(() => {
    setShowForm(false);
    setEditingId(null);
    if (!activeFiscalYear) return;
    setLoading(true);
    reload()
      .catch(err => showToast(err instanceof Error ? err.message : String(err), 'error'))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFiscalYear, tab]);

  async function handleDelete(inv: Invoice) {
    if (!window.confirm(`Factuur ${inv.factuurnummer} verwijderen?`)) return;
    try {
      await softDeleteInvoice(inv.id);
      showToast('Factuur verwijderd.', 'success');
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  if (!activeFiscalYear) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-xl font-bold text-gray-900 mb-4">Facturen</h1>

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-gray-200 mb-4">
        {(['SENT', 'RECEIVED'] as InvoiceDirection[]).map(t => {
          const labels: Record<InvoiceDirection, string> = { SENT: 'Verzonden', RECEIVED: 'Ontvangen' };
          return (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors
                ${tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {labels[t]}
            </button>
          );
        })}
      </div>

      {loading && <p className="text-gray-400 text-sm mb-4">Laden…</p>}

      {!showForm && editingId === null && (
        <button onClick={() => setShowForm(true)}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 mb-4">
          + Factuur toevoegen
        </button>
      )}

      {showForm && (
        <InvoiceForm
          direction={tab}
          initial={null}
          contacts={contacts}
          accounts={accounts}
          fiscalYearId={activeFiscalYear.id}
          onSave={() => { setShowForm(false); showToast('Factuur opgeslagen.', 'success'); reload(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Invoice table */}
      <div className="overflow-x-auto border border-gray-200 rounded-lg">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Factuurnummer</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Datum</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                {tab === 'SENT' ? 'Klant' : 'Leverancier'}
              </th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">Excl. BTW</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">BTW</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">Totaal</th>
              <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
              <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Bijlage</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide sticky right-0 bg-gray-50">Acties</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {invoices.length === 0 && !loading && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-gray-400">
                  Geen facturen gevonden.
                </td>
              </tr>
            )}
            {invoices.map(inv =>
              editingId === inv.id ? (
                <tr key={inv.id}>
                  <td colSpan={9} className="px-4 py-2">
                    <InvoiceForm
                      direction={tab}
                      initial={inv}
                      contacts={contacts}
                      accounts={accounts}
                      fiscalYearId={activeFiscalYear.id}
                      onSave={() => { setEditingId(null); showToast('Factuur bijgewerkt.', 'success'); reload(); }}
                      onCancel={() => setEditingId(null)}
                    />
                  </td>
                </tr>
              ) : (
                <tr key={inv.id} className="hover:bg-gray-50 group">
                  <td className="px-4 py-2 font-mono text-xs text-gray-800">{inv.factuurnummer}</td>
                  <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{inv.date}</td>
                  <td className="px-4 py-2 text-gray-700">{inv.counterparty}</td>
                  <td className="px-4 py-2 text-right text-gray-700 whitespace-nowrap">{formatCents(inv.excl_amount_cents)}</td>
                  <td className="px-4 py-2 text-right text-gray-700 whitespace-nowrap">{formatCents(inv.btw_amount_cents)}</td>
                  <td className="px-4 py-2 text-right font-medium text-gray-900 whitespace-nowrap">{formatCents(inv.excl_amount_cents + inv.btw_amount_cents)}</td>
                  <td className="px-4 py-2 text-center">
                    {inv.transaction_id !== null
                      ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Betaald</span>
                      : <span className="text-xs bg-yellow-50 text-yellow-700 px-2 py-0.5 rounded-full font-medium">Open</span>}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {inv.attachment_path ? (
                      <button
                        onClick={() => openPath(inv.attachment_path!).catch(() => {})}
                        title={inv.attachment_path}
                        className="text-blue-500 hover:text-blue-700 text-base">
                        📎
                      </button>
                    ) : '–'}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap sticky right-0 bg-white group-hover:bg-gray-50 border-l border-gray-100">
                    <button onClick={() => { setEditingId(inv.id); setShowForm(false); }}
                      className="text-blue-600 hover:text-blue-800 text-xs mr-3">Bewerken</button>
                    <button onClick={() => handleDelete(inv)}
                      className="text-red-500 hover:text-red-700 text-xs">Verwijderen</button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>

      {toast && (
        <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50
          ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
