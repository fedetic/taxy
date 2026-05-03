// src/components/import/ImportPreview.tsx
// Full-page import preview: summary bar, entries table, skipped rows details,
// inline AccountPicker for unresolved accounts, Importeer/Annuleren buttons.
//
// IMP-03: Preview before committing (cancellable).
// D-02: Inline AccountPicker for unresolved account codes.
// D-04: "Overgeslagen rijen" collapsible list.
// D-08: Summary bar — N rijen te importeren · M overgeslagen · K onbekende rekeningen.

import { useState } from 'react'
import type { ParseResult, ImportedEntry } from '../../lib/import'
import type { Account } from '../../lib/accounts'
import { formatCents } from '../../lib/format'
import { AccountPicker } from '../accounts/AccountPicker'

interface ImportPreviewProps {
  result: ParseResult
  accounts: Account[]
  onConfirm: (entries: ImportedEntry[]) => Promise<void>
  onCancel: () => void
}

export function ImportPreview({ result, accounts, onConfirm, onCancel }: ImportPreviewProps) {
  const [busy, setBusy] = useState(false)
  // remaps: rowNumber → accountId chosen by user
  const [remaps, setRemaps] = useState<Record<number, number>>({})

  const unknownCount = result.entries.filter(
    e => e.unresolvedAccountCode && !remaps[e.rowNumber]
  ).length

  async function handleConfirm() {
    if (busy) return
    if (unknownCount > 0) {
      const ok = window.confirm(
        `${unknownCount} rijen hebben nog een onbekende rekening en worden overgeslagen. Doorgaan?`
      )
      if (!ok) return
    }
    setBusy(true)
    try {
      // Apply user remaps: replace account_id = 0 placeholder in splits with chosen account
      const resolved: ImportedEntry[] = result.entries.map(e => {
        const remappedId = remaps[e.rowNumber]
        if (!remappedId || !e.unresolvedAccountCode) return e
        // Replace splits where account_id === 0 with the remapped account id
        return {
          ...e,
          unresolvedAccountCode: undefined,
          splits: e.splits.map(s => s.account_id === 0 ? { ...s, account_id: remappedId } : s),
        }
      })
      await onConfirm(resolved)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Summary bar — D-08 */}
      <div className="flex flex-wrap gap-6 text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded px-4 py-2">
        <span>{result.entries.length} rijen te importeren</span>
        <span>{result.skippedRows.length + result.duplicateCount} overgeslagen</span>
        {result.duplicateCount > 0 && (
          <span className="text-gray-500">{result.duplicateCount} duplicaten</span>
        )}
        {unknownCount > 0 && (
          <span className="text-amber-700 font-medium">{unknownCount} onbekende rekeningen</span>
        )}
      </div>

      {/* Preview table */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Datum
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Ref.
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Omschrijving
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Bedrag
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide min-w-48">
                  Rekening
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {result.entries.map(entry => {
                // Total positive (debit) side for display
                const totalCents = entry.splits
                  .filter(s => s.amount_cents > 0)
                  .reduce((sum, s) => sum + s.amount_cents, 0)
                const isUnresolved = !!entry.unresolvedAccountCode && !remaps[entry.rowNumber]

                // Find the account name for the primary (Rekening) split
                const primarySplit = entry.splits[0]
                const primaryAccount = primarySplit
                  ? accounts.find(a => a.id === primarySplit.account_id)
                  : null

                return (
                  <tr
                    key={entry.rowNumber}
                    className={`hover:bg-gray-50 ${isUnresolved ? 'bg-amber-50' : ''}`}
                  >
                    <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{entry.date}</td>
                    <td className="px-4 py-2 text-gray-500 text-xs">{entry.reference ?? '—'}</td>
                    <td
                      className="px-4 py-2 text-gray-700 max-w-xs truncate"
                      title={entry.description}
                    >
                      {entry.description}
                    </td>
                    <td className="px-4 py-2 text-right text-gray-700 whitespace-nowrap">
                      {formatCents(totalCents)}
                    </td>
                    <td className="px-4 py-2">
                      {entry.unresolvedAccountCode ? (
                        <AccountPicker
                          accounts={accounts}
                          value={remaps[entry.rowNumber] ?? null}
                          onChange={id =>
                            setRemaps(prev => ({ ...prev, [entry.rowNumber]: id }))
                          }
                          placeholder={`Onbekend: ${entry.unresolvedAccountCode}`}
                        />
                      ) : (
                        <span className="text-gray-700 text-xs">
                          {primaryAccount
                            ? `${primaryAccount.code} — ${primaryAccount.name}`
                            : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Skipped rows list — D-04 */}
      {result.skippedRows.length > 0 && (
        <details className="text-sm">
          <summary className="text-gray-500 cursor-pointer hover:text-gray-700">
            {result.skippedRows.length} overgeslagen rijen — klik om te bekijken
          </summary>
          <ul className="mt-2 space-y-1 pl-4">
            {result.skippedRows.map(row => (
              <li key={row.rowNumber} className="text-red-600">
                Rij {row.rowNumber}: {row.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Action buttons — mirrors AangifteForm button row exactly */}
      <div className="flex gap-3 justify-end mt-4">
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          Annuleren
        </button>
        <button
          onClick={handleConfirm}
          disabled={busy || result.entries.length === 0}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Bezig…' : `Importeer ${result.entries.length} boekingen`}
        </button>
      </div>
    </div>
  )
}
