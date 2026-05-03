// src/components/rapporten/BalansReport.tsx
// Balans (balance sheet) display component.
// Sign convention: LIABILITY and EQUITY accounts are credit-normal; raw SQL returns
// negative cumulative_cents. Display: negate these rows so the user sees positive figures.

import { BalansRow } from '../../lib/reports';
import { formatCents } from '../../lib/format';

interface BalansReportProps {
  rows: BalansRow[];
}

export function BalansReport({ rows }: BalansReportProps) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8 text-center">
        Geen gegevens gevonden voor de geselecteerde periode.
      </p>
    );
  }

  const activaRows = rows.filter(r => r.type === 'ASSET');
  const passivaRows = rows.filter(r => r.type === 'LIABILITY' || r.type === 'EQUITY');

  const totalActiva = activaRows.reduce((sum, r) => sum + r.cumulative_cents, 0);
  const totalPassivaEV = passivaRows.reduce((sum, r) => sum + (-r.cumulative_cents), 0);
  const balanced = totalActiva === totalPassivaEV;

  return (
    <div className="space-y-4">
      {!balanced && (
        <p className="text-orange-600 text-sm">
          Let op: activa en passiva zijn niet in balans.
        </p>
      )}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-gray-100">

            {/* Activa section header */}
            <tr>
              <td colSpan={2} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Activa
              </td>
            </tr>

            {/* Activa rows */}
            {activaRows.map(row => (
              <tr key={row.account_id} className="hover:bg-gray-50">
                <td className="px-4 py-2 text-gray-700">{row.code} {row.name}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(row.cumulative_cents)}</td>
              </tr>
            ))}

            {/* Totaal Activa subtotal */}
            <tr className="border-t border-gray-300">
              <td className="px-4 py-2 font-medium text-gray-900">Totaal Activa</td>
              <td className="px-4 py-2 text-right font-medium font-mono text-gray-900">{formatCents(totalActiva)}</td>
            </tr>

            {/* Passiva & EV section header */}
            <tr>
              <td colSpan={2} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Passiva &amp; Eigen Vermogen
              </td>
            </tr>

            {/* Passiva rows */}
            {passivaRows.map(row => (
              <tr key={row.account_id} className="hover:bg-gray-50">
                <td className="px-4 py-2 text-gray-700">{row.code} {row.name}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(-row.cumulative_cents)}</td>
              </tr>
            ))}

            {/* Totaal Passiva & EV subtotal */}
            <tr className="border-t border-gray-300">
              <td className="px-4 py-2 font-medium text-gray-900">Totaal Passiva &amp; EV</td>
              <td className="px-4 py-2 text-right font-medium font-mono text-gray-900">{formatCents(totalPassivaEV)}</td>
            </tr>

          </tbody>
        </table>
      </div>
    </div>
  );
}
