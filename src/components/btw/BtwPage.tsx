// src/components/btw/BtwPage.tsx
// Orkestrator voor de BTW Aangifte pagina (Phase 5, P3).
// D-01: draft → calcRubriekenLive(); final/submitted → bevroren waarden uit btw_periods.
// D-04: ensureBtwPeriod() bij elke paginalading.
// D-10: window.confirm() vóór lock- en submit-acties.
// Geen useFiscalYear — BTW gebruikt kalenderjaar, niet boekjaar.

import { useState, useEffect, useCallback } from 'react'
import {
  getCurrentQuarter,
  getDaysUntilDeadline,
  ensureBtwPeriod,
  getBtwPeriod,
  calcRubriekenLive,
  getKorOmzetAnnual,
  lockBtwPeriod,
  unlockBtwPeriod,
  submitBtwPeriod,
  statusLabel,
  statusBadgeClass,
  type BtwPeriodRow,
  type BtwRubrieken,
} from '../../lib/btw'
import { PeriodSelector } from './PeriodSelector'
import { KorIndicator } from './KorIndicator'
import { AangifteForm } from './AangifteForm'
import { ValidationPanel } from './ValidationPanel'

export function BtwPage() {
  const { year: initYear, quarter: initQuarter } = getCurrentQuarter()

  const [year, setYear] = useState<number>(initYear)
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(initQuarter)
  const [period, setPeriod] = useState<BtwPeriodRow | null>(null)
  const [rubrieken, setRubrieken] = useState<BtwRubrieken | null>(null)
  const [korOmzet, setKorOmzet] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

  const loadData = useCallback(async (y: number, q: 1 | 2 | 3 | 4) => {
    setLoading(true)
    setError(null)
    try {
      // D-04: INSERT OR IGNORE on every page load
      await ensureBtwPeriod(y, q)
      const p = await getBtwPeriod(y, q)
      setPeriod(p)
      if (p) {
        if (p.status === 'draft') {
          // D-01: draft → live berekening
          setRubrieken(await calcRubriekenLive(y, q as 1 | 2 | 3 | 4))
        } else {
          // D-01: final/submitted → bevroren waarden uit btw_periods kolommen
          setRubrieken({
            r1a_omzet: p.r1a_omzet ?? 0,
            r1a_btw: p.r1a_btw ?? 0,
            r1b_omzet: p.r1b_omzet ?? 0,
            r1b_btw: p.r1b_btw ?? 0,
            r1e_omzet: p.r1e_omzet ?? 0,
            r5b_voorbelasting: p.r5b_voorbelasting ?? 0,
            r5a_subtotaal: p.r5a_subtotaal ?? 0,
            r5c_subtotaal: p.r5c_subtotaal ?? 0,
          })
        }
      } else {
        setRubrieken(null)
      }
      setKorOmzet(await getKorOmzetAnnual(y))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onbekende fout bij laden BTW-gegevens.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData(year, quarter)
  }, [year, quarter, loadData])

  // D-10: window.confirm() vóór vergrendelen
  async function handleLock() {
    const confirmed = window.confirm(
      'Periode vergrendelen? De BTW-bedragen worden bevroren op basis van de huidige boekingen. Je kunt de periode daarna nog ontgrendelen zolang deze niet is ingediend.',
    )
    if (!confirmed) return
    try {
      await lockBtwPeriod(year, quarter)
      await loadData(year, quarter)
      showToast('Periode vergrendeld.', 'success')
    } catch {
      showToast('Vergrendelen mislukt. Probeer het opnieuw.', 'error')
    }
  }

  // Zet een vergrendelde periode terug naar concept (alleen voor 'final', niet 'submitted')
  async function handleUnlock() {
    const confirmed = window.confirm(
      'Periode ontgrendelen? De bevroren BTW-bedragen worden gewist en opnieuw live berekend. Gebruik dit alleen als je nog wijzigingen wilt boeken vóór indiening.',
    )
    if (!confirmed) return
    try {
      await unlockBtwPeriod(year, quarter)
      await loadData(year, quarter)
      showToast('Periode ontgrendeld — concept hersteld.', 'success')
    } catch {
      showToast('Ontgrendelen mislukt. Probeer het opnieuw.', 'error')
    }
  }

  // D-10: window.confirm() vóór indienen
  async function handleSubmit() {
    const confirmed = window.confirm('Periode markeren als ingediend bij de Belastingdienst?')
    if (!confirmed) return
    try {
      await submitBtwPeriod(year, quarter)
      await loadData(year, quarter)
      showToast('Periode gemarkeerd als ingediend.', 'success')
    } catch {
      showToast('Markeren als ingediend mislukt.', 'error')
    }
  }

  // Deadline inline display
  const daysUntil = getDaysUntilDeadline(year, quarter)

  return (
    <div className="max-w-5xl mx-auto p-6">
      {/* 1. Header: h1 + status badge */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">BTW Aangifte</h1>
        {period && (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass[period.status]}`}
          >
            {statusLabel[period.status]}
          </span>
        )}
      </div>

      {/* 2. Controls row: PeriodSelector + deadline */}
      <div className="flex items-center justify-between mb-4">
        <PeriodSelector
          year={year}
          quarter={quarter}
          onChange={(y, q) => {
            setYear(y)
            setQuarter(q)
          }}
        />
        <div>
          {daysUntil > 7 && (
            <span className="text-sm text-gray-600">{daysUntil} dagen tot aangifte deadline</span>
          )}
          {daysUntil >= 1 && daysUntil <= 7 && (
            <span className="text-sm text-red-600 font-medium">
              Nog {daysUntil} dag{daysUntil === 1 ? '' : 'en'} tot aangifte deadline!
            </span>
          )}
          {daysUntil === 0 && (
            <span className="text-sm text-red-600 font-medium">
              Aangifte deadline is vandaag!
            </span>
          )}
          {daysUntil < 0 && (
            <span className="text-sm text-red-600">Aangifte deadline verstreken</span>
          )}
        </div>
      </div>

      {/* 3. KorIndicator (conditional — renders null when below threshold) */}
      <KorIndicator annualOmzet={korOmzet} />

      {/* 4. Loading / error guards */}
      {loading && <p className="text-gray-400 text-sm mb-4">Berekenen…</p>}
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {/* 5. AangifteForm + ValidationPanel */}
      {rubrieken && period && !loading && (
        <>
          <AangifteForm
            rubrieken={rubrieken}
            status={period.status}
            onLock={handleLock}
            onUnlock={handleUnlock}
            onSubmit={handleSubmit}
          />
          <ValidationPanel rubrieken={rubrieken} status={period.status} />
        </>
      )}

      {/* 6. Toast */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-white text-sm z-50 ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  )
}
