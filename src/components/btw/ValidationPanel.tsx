// src/components/btw/ValidationPanel.tsx
// Validation indicator panel (D-03, Phase 9).
// Pure render layer — imports computeValidationResult from btw.ts.
import { computeValidationResult } from '../../lib/btw'
import type { BtwRubrieken, BtwPeriodRow } from '../../lib/btw'

interface ValidationPanelProps {
  rubrieken: BtwRubrieken | null
  status: BtwPeriodRow['status']
}

const stateConfig = {
  pass: { icon: '✅', textClass: 'text-green-600' },
  warn: { icon: '⚠', textClass: 'text-amber-600' },
  info: { icon: 'ℹ', textClass: 'text-blue-600' },
} as const

export function ValidationPanel({ rubrieken, status }: ValidationPanelProps) {
  const checks = computeValidationResult(rubrieken, status)

  return (
    <div className="mt-4 border border-gray-200 rounded-lg p-4 space-y-2">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
        Validatie
      </p>
      {checks.map((check, i) => {
        const cfg = stateConfig[check.state]
        return (
          <div key={i} className="flex items-start gap-2">
            <span className={`text-sm mt-0.5 ${cfg.textClass}`}>{cfg.icon}</span>
            <div>
              <p className={`text-sm font-medium ${cfg.textClass}`}>{check.label}</p>
              {check.detail && (
                <p className="text-xs text-gray-500">{check.detail}</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
