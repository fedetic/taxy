// src/components/grootboek/GrootboekPage.tsx
// Grootboek (ledger) view for a single account.
// D-01: Reached via clicking an account row → #/grootboek/:accountId
// D-02: Preset buttons (Dit boekjaar / Dit kwartaal / Deze maand) + custom from/to;
//       presets and custom are mutually exclusive; default = Dit boekjaar
// D-03: Columns: date | omschrijving | debet | credit | saldo
//       Positive amount_cents → Debet column; Negative → Credit column (absolute value)
//       running_balance >= 0 → text-gray-900; < 0 → text-red-600
// D-04: "← Rekeningen" breadcrumb/back link

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFiscalYear } from '@/contexts/FiscalYearContext';
import { getGrootboekEntries, type GrootboekEntry } from '@/lib/grootboek';
import { getPresetRange, type DatePreset } from '@/lib/datePresets';
import { getAccounts } from '@/lib/accounts';
import { formatCents } from '@/lib/format';

const PRESET_LABELS: Record<DatePreset, string> = {
  year: 'Dit boekjaar',
  quarter: 'Dit kwartaal',
  month: 'Deze maand',
};

export function GrootboekPage() {
  const { accountId: accountIdParam } = useParams<{ accountId: string }>();
  const navigate = useNavigate();
  const { activeFiscalYear } = useFiscalYear();

  // Validate accountId
  const accountId = parseInt(accountIdParam ?? '', 10);
  const isValidId = !isNaN(accountId);

  // Date filter state
  const [preset, setPreset] = useState<DatePreset | null>('year');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Data state
  const [entries, setEntries] = useState<GrootboekEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountName, setAccountName] = useState<string | null>(null);

  // Initialise date range when fiscal year becomes available
  useEffect(() => {
    if (!activeFiscalYear) return;
    const range = getPresetRange('year', activeFiscalYear);
    setPreset('year');
    setFrom(range.from);
    setTo(range.to);
  }, [activeFiscalYear]);

  // Load account name once
  useEffect(() => {
    if (!isValidId) return;
    getAccounts()
      .then(accounts => {
        const found = accounts.find(a => a.id === accountId);
        setAccountName(found?.name ?? `Rekening ${accountId}`);
      })
      .catch(() => {
        setAccountName(`Rekening ${accountId}`);
      });
  }, [accountId, isValidId]);

  // Load entries when accountId, from, or to change
  useEffect(() => {
    if (!isValidId || !from || !to) return;
    setLoading(true);
    setError(null);
    getGrootboekEntries(accountId, from, to)
      .then(data => {
        setEntries(data);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Fout bij laden van boekingen.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [accountId, from, to, isValidId]);

  // Handler: select a preset button
  function handlePreset(p: DatePreset) {
    if (!activeFiscalYear) return;
    const range = getPresetRange(p, activeFiscalYear);
    setPreset(p);
    setFrom(range.from);
    setTo(range.to);
  }

  // Handler: custom date input
  function handleCustomFrom(value: string) {
    setPreset(null);
    setFrom(value);
  }

  function handleCustomTo(value: string) {
    setPreset(null);
    setTo(value);
  }

  // Guard: invalid account ID in URL
  if (!isValidId) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-red-600 text-sm">Ongeldige rekening.</p>
      </div>
    );
  }

  // Guard: no active fiscal year yet
  if (!activeFiscalYear) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      {/* Breadcrumb / back link (D-04) */}
      <div className="mb-4">
        <button
          onClick={() => navigate('/accounts')}
          className="text-sm text-blue-600 hover:text-blue-800"
        >
          ← Rekeningen
        </button>
      </div>

      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900">
          {accountName ?? `Rekening ${accountId}`}
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">Grootboek</p>
      </div>

      {/* Date filter bar (D-02) */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* Preset buttons */}
        <div className="flex items-center gap-2">
          {(['year', 'quarter', 'month'] as DatePreset[]).map(p => (
            <button
              key={p}
              onClick={() => handlePreset(p)}
              className={`px-3 py-1.5 text-sm rounded border ${
                preset === p
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
              }`}
            >
              {PRESET_LABELS[p]}
            </button>
          ))}
        </div>

        {/* Custom date inputs */}
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">Van</label>
          <input
            type="date"
            value={from}
            onChange={e => handleCustomFrom(e.target.value)}
            className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
          <label className="text-sm text-gray-600">t/m</label>
          <input
            type="date"
            value={to}
            onChange={e => handleCustomTo(e.target.value)}
            className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
      </div>

      {/* Loading / error states */}
      {loading && (
        <p className="text-sm text-gray-500 mb-4">Laden…</p>
      )}
      {error && (
        <p className="text-sm text-red-600 mb-4">{error}</p>
      )}

      {/* Ledger table (D-03) */}
      {!loading && !error && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600 whitespace-nowrap">Datum</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Omschrijving</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Debet</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Credit</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600 whitespace-nowrap">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
                    Geen boekingen gevonden voor deze periode.
                  </td>
                </tr>
              ) : (
                entries.map(entry => {
                  const debet = entry.amount_cents > 0
                    ? formatCents(entry.amount_cents)
                    : '';
                  const credit = entry.amount_cents < 0
                    ? formatCents(Math.abs(entry.amount_cents))
                    : '';
                  const omschrijving = entry.reference
                    ? `#${entry.reference} ${entry.omschrijving}`
                    : entry.omschrijving;
                  const balanceClass = entry.running_balance >= 0
                    ? 'text-gray-900'
                    : 'text-red-600';

                  return (
                    <tr key={entry.split_id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-gray-700">
                        {entry.date}
                      </td>
                      <td className="px-4 py-2.5 text-gray-900">
                        {omschrijving}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-900 font-mono text-sm">
                        {debet}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-900 font-mono text-sm">
                        {credit}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono text-sm ${balanceClass}`}>
                        {formatCents(entry.running_balance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Entry count */}
      {!loading && !error && (
        <p className="mt-3 text-xs text-gray-400">
          {entries.length} boeking{entries.length !== 1 ? 'en' : ''}
        </p>
      )}
    </div>
  );
}
