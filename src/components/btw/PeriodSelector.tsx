// src/components/btw/PeriodSelector.tsx
// Kwartaalnavigatie: ‹ Q1 2025 › met disabled-logica (D-09).
import { getCurrentQuarter } from '../../lib/btw'

interface PeriodSelectorProps {
  year: number
  quarter: 1 | 2 | 3 | 4
  onChange: (year: number, quarter: 1 | 2 | 3 | 4) => void
}

export function PeriodSelector({ year, quarter, onChange }: PeriodSelectorProps) {
  const cur = getCurrentQuarter()

  function handlePrev() {
    if (quarter === 1) {
      onChange(year - 1, 4)
    } else {
      onChange(year, (quarter - 1) as 1 | 2 | 3 | 4)
    }
  }

  function handleNext() {
    if (quarter === 4) {
      onChange(year + 1, 1)
    } else {
      onChange(year, (quarter + 1) as 1 | 2 | 3 | 4)
    }
  }

  const isAtCurrentOrFuture =
    year > cur.year || (year === cur.year && quarter >= cur.quarter)

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handlePrev}
        className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-40"
        aria-label="Vorig kwartaal"
      >
        ‹
      </button>
      <span className="text-sm font-medium text-gray-900 w-20 text-center">
        Q{quarter} {year}
      </span>
      <button
        onClick={handleNext}
        disabled={isAtCurrentOrFuture}
        className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-40"
        aria-label="Volgend kwartaal"
      >
        ›
      </button>
    </div>
  )
}
