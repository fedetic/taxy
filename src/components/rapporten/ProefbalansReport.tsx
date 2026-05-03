// src/components/rapporten/ProefbalansReport.tsx
// Proefbalans (trial balance) display component.
// No sign negation needed: debet_cents and credit_cents are already absolute values
// from the SQL CASE WHEN. saldo_cents is the net signed sum (positive = debit balance).

import { ProefbalansRow } from '../../lib/reports';
import { formatCents } from '../../lib/format';

interface ProefbalansReportProps {
  rows: ProefbalansRow[];
}

export function ProefbalansReport({ rows }: ProefbalansReportProps) {
  const totalDebet = rows.reduce((sum, r) => sum + r.debet_cents, 0);
  const totalCredit = rows.reduce((sum, r) => sum + r.credit_cents, 0);
  const totalSaldo = rows.reduce((sum, r) => sum + r.saldo_cents, 0);

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
            <th className="px-4 py-2">Code</th>
            <th className="px-4 py-2">Naam</th>
            <th className="px-4 py-2 text-right">Debet</th>
            <th className="px-4 py-2 text-right">Credit</th>
            <th className="px-4 py-2 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
                Geen gegevens gevonden voor de geselecteerde periode.
              </td>
            </tr>
          )}
          {rows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700 font-mono">{row.code}</td>
              <td className="px-4 py-2 text-gray-900">{row.name}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {row.debet_cents > 0 ? formatCents(row.debet_cents) : ''}
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {row.credit_cents > 0 ? formatCents(row.credit_cents) : ''}
              </td>
              <td className={`px-4 py-2 text-right font-mono ${row.saldo_cents >= 0 ? 'text-gray-900' : 'text-red-600'}`}>
                {formatCents(row.saldo_cents)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-gray-300 font-semibold bg-gray-50">
            <td className="px-4 py-2" colSpan={2}>Totaal</td>
            <td className="px-4 py-2 text-right font-mono">{formatCents(totalDebet)}</td>
            <td className="px-4 py-2 text-right font-mono">{formatCents(totalCredit)}</td>
            <td className="px-4 py-2 text-right font-mono">{formatCents(totalSaldo)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
