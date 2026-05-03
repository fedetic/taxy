// src/components/journal/JournalPage.tsx
// Full double-entry journal page — Phase 2 P4.
// D-05: Min 2 splits per entry. D-08: Inline edit. D-12: Soft delete.
// D-11: FY switch auto-reloads list via useFiscalYear().

import { useState, useEffect } from 'react';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { getTransactions, softDeleteTransaction, type TransactionWithSplits } from '@/lib/transactions';
import { getActiveAccounts, type Account } from '@/lib/accounts';
import { formatCents } from '@/lib/format';
import { JournalEntryForm } from './JournalEntryForm';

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
    // Reset form state when year changes
    setShowForm(false);
    setEditingId(null);
    reload().catch(err => showToast(err instanceof Error ? err.message : 'Laden mislukt.', 'error')).finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFiscalYear]);

  if (!activeFiscalYear) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
      </div>
    );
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
          <h1 className="text-xl font-semibold text-gray-900">Mutaties</h1>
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
