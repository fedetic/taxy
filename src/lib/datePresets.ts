// src/lib/datePresets.ts
// Date-range helpers for the Grootboek filter bar (D-02).
import type { FiscalYear } from './fiscalYears';

export type DatePreset = 'year' | 'quarter' | 'month';

export function getPresetRange(
  preset: DatePreset,
  fy: FiscalYear,
): { from: string; to: string } {
  const today = new Date();
  if (preset === 'year') return { from: fy.start_date, to: fy.end_date };
  if (preset === 'quarter') {
    const q = Math.floor(today.getMonth() / 3);
    const from = new Date(today.getFullYear(), q * 3, 1);
    const to   = new Date(today.getFullYear(), q * 3 + 3, 0);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }
  // month
  const from = new Date(today.getFullYear(), today.getMonth(), 1);
  const to   = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
