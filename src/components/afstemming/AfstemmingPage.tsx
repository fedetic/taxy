// src/components/afstemming/AfstemmingPage.tsx
// Bank balance reconciliation view (Phase 8 — RECON-01, RECON-02).
// User sees cumulative book balance for account 1010 (Betaalrekening),
// enters actual bank statement balance, and sees the difference instantly.
// Input is ephemeral (D-03) — not persisted to DB or localStorage.

import { useState, useEffect } from 'react'
import { getAccount1010Balance } from '../../lib/grootboek'
import { formatCents, parseDutchAmountToCents } from '../../lib/format'

export function AfstemmingPage() {
  const [bookBalance, setBookBalance] = useState<number | null>(null)
  const [loading, setLoading]         = useState<boolean>(true)
  const [error, setError]             = useState<string | null>(null)
  const [bankInput, setBankInput]     = useState<string>('')
  const [bankCents, setBankCents]     = useState<number | null>(null)
  const [parseError, setParseError]   = useState<boolean>(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const balance = await getAccount1010Balance()
        if (!cancelled) setBookBalance(balance)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Saldo ophalen mislukt. Probeer het opnieuw.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  function handleBankInput(value: string) {
    setBankInput(value)
    // Empty input guard: must check BEFORE calling parseDutchAmountToCents
    // (the function throws on empty string)
    if (value.trim() === '') {
      setBankCents(null)
      setParseError(false)
      return
    }
    try {
      setBankCents(parseDutchAmountToCents(value))
      setParseError(false)
    } catch {
      setBankCents(null)
      setParseError(true)
    }
  }

  // Difference computation: book − bank (eurocents integer)
  // Only computed when both values are available
  const difference = bookBalance !== null && bankCents !== null
    ? bookBalance - bankCents
    : null

  // D-04: NEVER pass a negative number to formatCents for the label.
  // Use '−' (U+2212) + formatCents(Math.abs(difference)) for negatives.
  const differenceLabel = difference === null ? null
    : difference === 0 ? formatCents(0)
    : difference > 0   ? '+' + formatCents(difference)
    : '−' + formatCents(Math.abs(difference))

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-xl font-semibold text-gray-900 mb-6">Afstemming</h1>

      {loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
      {error   && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {!loading && !error && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">

          {/* Account label */}
          <p className="text-sm font-semibold text-gray-700">1010 · Betaalrekening</p>

          {/* Empty state: account 1010 has no transactions yet */}
          {bookBalance === null ? (
            <p className="text-sm text-gray-500">Geen boekingen gevonden voor rekening 1010.</p>
          ) : (
            <>
              {/* Book balance row */}
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Boeksaldo</span>
                <span className={`text-sm font-semibold ${bookBalance >= 0 ? 'text-gray-900' : 'text-red-600'}`}>
                  {formatCents(bookBalance)}
                </span>
              </div>

              <hr className="border-gray-100" />

              {/* Bank balance input row */}
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="banksaldo" className="text-sm text-gray-600 shrink-0">
                  Banksaldo
                </label>
                <input
                  id="banksaldo"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={bankInput}
                  onChange={e => handleBankInput(e.target.value)}
                  className="w-40 border border-gray-300 rounded px-3 py-2 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Inline parse error — only if input is non-empty and unparseable */}
              {parseError && (
                <p className="text-xs text-red-600 text-right">Ongeldig bedrag</p>
              )}

              {/* Difference row — only mounted when bankCents is a valid parsed value */}
              {bankCents !== null && difference !== null && (
                <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                  <span className="text-sm font-semibold text-gray-700">Verschil</span>
                  <span className={`text-sm font-semibold ${difference === 0 ? 'text-green-600' : 'text-amber-600'}`}>
                    {differenceLabel}
                  </span>
                </div>
              )}
            </>
          )}

        </div>
      )}
    </div>
  )
}
