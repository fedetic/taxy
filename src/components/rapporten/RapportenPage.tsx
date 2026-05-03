// src/components/rapporten/RapportenPage.tsx
// Phase 04-P3: Main reports page with three tabs (W&V, Balans, Proefbalans),
// date filter controls, and print support.

import { useState, useEffect } from 'react';
import { useFiscalYear } from '../../contexts/FiscalYearContext';
import { getWvEntries, getBalansEntries, getProefbalansEntries } from '../../lib/reports';
import type { WvRow, BalansRow, ProefbalansRow } from '../../lib/reports';
import { getPresetRange } from '../../lib/datePresets';
import { WvReport } from './WvReport';
import { BalansReport } from './BalansReport';
import { ProefbalansReport } from './ProefbalansReport';

type ReportTab = 'wv' | 'balans' | 'proefbalans';
type DatePreset = 'year' | 'quarter' | 'month' | 'custom';

export function RapportenPage() {
  const { activeFiscalYear } = useFiscalYear();

  // Tab
  const [tab, setTab] = useState<ReportTab>('wv');

  // Shared period filter (W&V + Proefbalans)
  const [preset, setPreset] = useState<DatePreset>('year');
  const [from, setFrom] = useState('');
  const [to, setTo]   = useState('');

  // Balans as-of date
  const [asOf, setAsOf] = useState('');

  // Report data
  const [wvRows, setWvRows]             = useState<WvRow[]>([]);
  const [balansRows, setBalansRows]     = useState<BalansRow[]>([]);
  const [proefRows, setProefRows]       = useState<ProefbalansRow[]>([]);

  // Loading states
  const [wvLoading, setWvLoading]         = useState(false);
  const [balansLoading, setBalansLoading] = useState(false);
  const [proefLoading, setProefLoading]   = useState(false);

  // Error
  const [error, setError] = useState<string | null>(null);

  // Initialisation effect — fires when activeFiscalYear changes
  useEffect(() => {
    if (!activeFiscalYear) return;
    const range = getPresetRange('year', activeFiscalYear);
    setPreset('year');
    setFrom(range.from);
    setTo(range.to);
    setAsOf(activeFiscalYear.end_date);
  }, [activeFiscalYear]);

  // W&V effect
  useEffect(() => {
    if (!from || !to) return;
    setWvLoading(true);
    setError(null);
    getWvEntries(from, to)
      .then(setWvRows)
      .catch(err => setError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setWvLoading(false));
  }, [from, to]);

  // Balans effect
  useEffect(() => {
    if (!asOf) return;
    setBalansLoading(true);
    setError(null);
    getBalansEntries(asOf)
      .then(setBalansRows)
      .catch(err => setError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setBalansLoading(false));
  }, [asOf]);

  // Proefbalans effect
  useEffect(() => {
    if (!from || !to) return;
    setProefLoading(true);
    setError(null);
    getProefbalansEntries(from, to)
      .then(setProefRows)
      .catch(err => setError(err instanceof Error ? err.message : 'Fout bij laden.'))
      .finally(() => setProefLoading(false));
  }, [from, to]);

  function applyPreset(p: 'year' | 'quarter' | 'month') {
    if (!activeFiscalYear) return;
    const range = getPresetRange(p, activeFiscalYear);
    setPreset(p);
    setFrom(range.from);
    setTo(range.to);
  }

  // No fiscal year guard
  if (!activeFiscalYear) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-gray-500 text-sm">Selecteer een boekjaar in de zijbalk.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      {/* Print-only header — hidden on screen, visible when printing */}
      <div className="hidden print:block mb-4">
        <h2 className="text-lg font-bold">
          {tab === 'wv' ? 'Winst- en Verliesrekening' : tab === 'balans' ? 'Balans' : 'Proefbalans'}
        </h2>
        <p className="text-sm text-gray-600">
          {tab === 'balans' ? `Peildatum: ${asOf}` : `${from} t/m ${to}`}
        </p>
      </div>

      {/* Page header — hidden when printing */}
      <div className="print:hidden flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Rapporten</h1>
        <button
          onClick={() => window.print()}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          Afdrukken
        </button>
      </div>

      {/* Tab bar — hidden when printing */}
      <div className="print:hidden flex gap-1 border-b border-gray-200 mb-4">
        {(['wv', 'balans', 'proefbalans'] as ReportTab[]).map(t => {
          const labels: Record<ReportTab, string> = {
            wv: 'W & V',
            balans: 'Balans',
            proefbalans: 'Proefbalans',
          };
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors
                ${tab === t
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
              {labels[t]}
            </button>
          );
        })}
      </div>

      {/* Date filter area — hidden when printing */}
      <div className="print:hidden mb-4">
        {tab !== 'balans' ? (
          /* Preset + custom for W&V and Proefbalans */
          <div className="flex flex-wrap gap-2 items-center">
            {(['year', 'quarter', 'month'] as const).map(p => {
              const presetLabels = { year: 'Dit boekjaar', quarter: 'Dit kwartaal', month: 'Deze maand' };
              return (
                <button
                  key={p}
                  onClick={() => applyPreset(p)}
                  className={`px-3 py-1.5 text-sm rounded border transition-colors
                    ${preset === p
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                >
                  {presetLabels[p]}
                </button>
              );
            })}
            <input
              type="date"
              value={from}
              onChange={e => { setFrom(e.target.value); setPreset('custom'); }}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            />
            <span className="text-gray-500 text-sm">t/m</span>
            <input
              type="date"
              value={to}
              onChange={e => { setTo(e.target.value); setPreset('custom'); }}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            />
          </div>
        ) : (
          /* Single as-of date for Balans */
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700 font-medium">Peildatum</label>
            <input
              type="date"
              value={asOf}
              onChange={e => setAsOf(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            />
          </div>
        )}
      </div>

      {/* Error */}
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {/* Report content */}
      {tab === 'wv' && (
        wvLoading ? <p className="text-sm text-gray-500">Laden...</p> : <WvReport rows={wvRows} />
      )}
      {tab === 'balans' && (
        balansLoading ? <p className="text-sm text-gray-500">Laden...</p> : <BalansReport rows={balansRows} />
      )}
      {tab === 'proefbalans' && (
        proefLoading ? <p className="text-sm text-gray-500">Laden...</p> : <ProefbalansReport rows={proefRows} />
      )}
    </div>
  );
}
