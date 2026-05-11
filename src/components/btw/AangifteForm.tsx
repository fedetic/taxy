// src/components/btw/AangifteForm.tsx
// Read-only OB-aangifte formulier (D-03). Rubrieken 1a, 1b, 1e, 5a, 5b, 5c.
// Acties: Vergrendelen (draft only), Markeer als Ingediend (final only).
import { useState } from 'react'
import type { BtwRubrieken } from '../../lib/btw'
import { formatCents } from '../../lib/format'

interface AangifteFormProps {
  rubrieken: BtwRubrieken
  status: 'draft' | 'final' | 'submitted'
  onLock: () => Promise<void>
  onUnlock: () => Promise<void>
  onSubmit: () => Promise<void>
}

export function AangifteForm({ rubrieken, status, onLock, onUnlock, onSubmit }: AangifteFormProps) {
  const [busy, setBusy] = useState(false)

  async function handleLock() {
    if (busy) return
    setBusy(true)
    try { await onLock() } finally { setBusy(false) }
  }

  async function handleUnlock() {
    if (busy) return
    setBusy(true)
    try { await onUnlock() } finally { setBusy(false) }
  }

  async function handleSubmit() {
    if (busy) return
    setBusy(true)
    try { await onSubmit() } finally { setBusy(false) }
  }

  const r5cPositief = rubrieken.r5c_subtotaal >= 0

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">OB-aangifte — Omzetbelasting</p>

      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                Omschrijving
              </th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                Grondslag (excl. BTW)
              </th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                Omzetbelasting
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">

            {/* ── Rubriek 1 sectieheader ── */}
            <tr>
              <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Rubriek 1 — Binnenlandse prestaties
              </td>
            </tr>

            {/* 1a — 21% */}
            <tr className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">
                1a — Leveringen/diensten belast met 21%
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r1a_omzet)}
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r1a_btw)}
              </td>
            </tr>

            {/* 1b — 9% */}
            <tr className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">
                1b — Leveringen/diensten belast met 9%
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r1b_omzet)}
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r1b_btw)}
              </td>
            </tr>

            {/* 1e — 0% / vrijgesteld; BTW-kolom toont altijd "—" */}
            <tr className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">
                1e — Leveringen/diensten belast met 0% of vrijgesteld
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r1e_omzet)}
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-400">
                —
              </td>
            </tr>

            {/* ── Rubriek 5 sectieheader ── */}
            <tr>
              <td colSpan={3} className="bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                Rubriek 5 — Verschuldigde belasting / Voorbelasting
              </td>
            </tr>

            {/* 5a — subtotaal omzetbelasting; grondslag = "—" */}
            <tr className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">
                5a — Subtotaal omzetbelasting (rubriek 1)
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r5a_subtotaal)}
              </td>
            </tr>

            {/* 5b — voorbelasting; grondslag = "—" */}
            <tr className="hover:bg-gray-50">
              <td className="px-4 py-2 text-gray-700">
                5b — Voorbelasting
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">
                {formatCents(rubrieken.r5b_voorbelasting)}
              </td>
            </tr>

            {/* 5c — te betalen / terug te vragen; dikgedrukt, dynamisch label en kleur */}
            <tr className="border-t-2 border-gray-300 bg-gray-50">
              <td className="px-4 py-2 font-bold text-gray-900">
                {r5cPositief
                  ? '5c — Te betalen aan Belastingdienst'
                  : '5c — Terug te vragen van Belastingdienst'}
              </td>
              <td className="px-4 py-2 text-right font-mono text-gray-400">—</td>
              <td className={`px-4 py-2 text-right font-bold font-mono ${
                r5cPositief ? 'text-gray-900' : 'text-green-700'
              }`}>
                {formatCents(Math.abs(rubrieken.r5c_subtotaal))}
              </td>
            </tr>

          </tbody>
        </table>
      </div>

      {/* Actieknoppen onder de tabel */}
      <div className="flex gap-3 justify-end mt-4">
        {status === 'draft' && (
          <button
            onClick={handleLock}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            Vergrendelen
          </button>
        )}
        {status === 'final' && (
          <>
            <button
              onClick={handleUnlock}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
            >
              Ontgrendelen
            </button>
            <button
              onClick={handleSubmit}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              Markeer als Ingediend
            </button>
          </>
        )}
        {status === 'submitted' && (
          <span className="text-sm text-gray-500 italic">
            Ingediend — geen acties beschikbaar
          </span>
        )}
      </div>
    </div>
  )
}
