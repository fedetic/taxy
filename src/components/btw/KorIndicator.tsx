// src/components/btw/KorIndicator.tsx
// KOR-drempel indicator (D-05): toont oranje of rood banner; null bij lage omzet.
import { formatCents } from '../../lib/format'
import { getKorStatus } from '../../lib/btw'

interface KorIndicatorProps {
  annualOmzet: number  // eurocenten, absolute waarde
}

export function KorIndicator({ annualOmzet }: KorIndicatorProps) {
  const status = getKorStatus(annualOmzet)

  if (status === null) return null

  if (status === 'warning') {
    return (
      <div className="mb-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 flex items-start gap-3">
        <span className="text-orange-500 text-base mt-0.5">⚠</span>
        <div>
          <p className="text-sm font-medium text-orange-800">Bijna KOR-drempel bereikt</p>
          <p className="text-sm text-orange-700">
            Jaarlijkse omzet: {formatCents(annualOmzet)}. Bij overschrijding van €20.000 vervalt de KOR-vrijstelling.
          </p>
        </div>
      </div>
    )
  }

  // status === 'exceeded'
  return (
    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3">
      <span className="text-red-500 text-base mt-0.5">⚠</span>
      <div>
        <p className="text-sm font-medium text-red-800">KOR-drempel overschreden</p>
        <p className="text-sm text-red-700">
          Jaarlijkse omzet: {formatCents(annualOmzet)} — boven €20.000. Controleer of de KOR-vrijstelling nog van toepassing is.
        </p>
      </div>
    </div>
  )
}
