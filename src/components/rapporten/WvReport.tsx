// src/components/rapporten/WvReport.tsx
// Winst & Verlies report display component.
// Sign convention: INCOME accounts are credit-normal; raw SQL returns negative total_cents.
// Display: negate INCOME rows so the user sees positive revenue figures.

import { WvRow } from '../../lib/reports';
import { formatCents } from '../../lib/format';

interface WvReportProps {
  rows: WvRow[];
}

export function WvReport({ rows }: WvReportProps) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8 text-center">
        Geen gegevens gevonden voor de geselecteerde periode.
      </p>
    );
  }

  const omzetRows = rows.filter(r => r.type === 'INCOME');
  const kostenRows = rows.filter(r => r.type === 'EXPENSE');

  const totalOmzet = omzetRows.reduce((sum, r) => sum + (-r.total_cents), 0);
  const totalKosten = kostenRows.reduce((sum, r) => sum + r.total_cents, 0);
  const nettoResultaat = totalOmzet - totalKosten;

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-gray-100">

          {/* Omzet section header */}
          <tr>
            <td colSpan={2} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              Omzet
            </td>
          </tr>

          {/* Omzet rows */}
          {omzetRows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">{row.code} {row.name}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(-row.total_cents)}</td>
            </tr>
          ))}

          {/* Totaal Omzet subtotal */}
          <tr className="border-t border-gray-300">
            <td className="px-4 py-2 font-medium text-gray-900">Totaal Omzet</td>
            <td className="px-4 py-2 text-right font-medium font-mono text-gray-900">{formatCents(totalOmzet)}</td>
          </tr>

          {/* Kosten section header */}
          <tr>
            <td colSpan={2} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              Kosten
            </td>
          </tr>

          {/* Kosten rows */}
          {kostenRows.map(row => (
            <tr key={row.account_id} className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">{row.code} {row.name}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">{formatCents(row.total_cents)}</td>
            </tr>
          ))}

          {/* Totaal Kosten subtotal */}
          <tr className="border-t border-gray-300">
            <td className="px-4 py-2 font-medium text-gray-900">Totaal Kosten</td>
            <td className="px-4 py-2 text-right font-medium font-mono text-gray-900">{formatCents(totalKosten)}</td>
          </tr>

          {/* Netto Resultaat */}
          <tr className="border-t-2 border-gray-400">
            <td className="px-4 py-2 font-bold text-base text-gray-900">Netto Resultaat</td>
            <td className={`px-4 py-2 text-right font-bold font-mono text-base ${nettoResultaat >= 0 ? 'text-green-700' : 'text-red-600'}`}>
              {formatCents(nettoResultaat)}
            </td>
          </tr>

        </tbody>
      </table>
    </div>
  );
}
