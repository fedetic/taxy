// src/lib/btw.test.ts
// RED: These tests fail until P1 creates src/lib/btw.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
import { describe, it, expect } from 'vitest'
import {
  mapRowsToRubrieken,
  getQuarterDateRange,
  getBtwDeadline,
  getKorStatus,
  getCurrentQuarter,
  computeValidationResult,
} from './btw'

describe('mapRowsToRubrieken', () => {
  it('zet HOOG_VERK_21 INCOME om naar r1a_omzet (ABS van negatief creditbedrag)', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'INCOME', total_cents: -100000 },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r1a_omzet).toBe(100000)
    expect(r.r1a_btw).toBe(0)
  })

  it('zet HOOG_VERK_21 LIABILITY om naar r1a_btw (ABS van negatief creditbedrag)', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r1a_btw).toBe(21000)
    expect(r.r1a_omzet).toBe(0)
  })

  it('berekent r5a_subtotaal als som van r1a_btw + r1b_btw', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
      { btw_tag: 'LAAG_VERK_9',  account_type: 'LIABILITY', total_cents: -9000  },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r5a_subtotaal).toBe(30000)
  })

  it('berekent r5c_subtotaal als r5a - r5b (positief = te betalen)', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -21000 },
      { btw_tag: 'HOOG_INK_21',  account_type: 'ASSET',      total_cents:  5000  },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r5b_voorbelasting).toBe(5000)
    expect(r.r5c_subtotaal).toBe(16000) // 21000 - 5000
  })

  it('geeft r5c_subtotaal negatief wanneer voorbelasting groter is (terug te vragen)', () => {
    const rows = [
      { btw_tag: 'HOOG_VERK_21', account_type: 'LIABILITY', total_cents: -5000  },
      { btw_tag: 'HOOG_INK_21',  account_type: 'ASSET',      total_cents:  20000 },
    ]
    const r = mapRowsToRubrieken(rows)
    expect(r.r5c_subtotaal).toBe(-15000)
  })

  it('geeft alle nullen bij lege rows', () => {
    const r = mapRowsToRubrieken([])
    expect(r.r1a_omzet).toBe(0)
    expect(r.r1a_btw).toBe(0)
    expect(r.r5a_subtotaal).toBe(0)
    expect(r.r5c_subtotaal).toBe(0)
  })
})

describe('getQuarterDateRange', () => {
  it('Q1 2025 → 2025-01-01 tot 2025-03-31', () => {
    const { from, to } = getQuarterDateRange(2025, 1)
    expect(from).toBe('2025-01-01')
    expect(to).toBe('2025-03-31')
  })

  it('Q2 2025 → 2025-04-01 tot 2025-06-30', () => {
    const { from, to } = getQuarterDateRange(2025, 2)
    expect(from).toBe('2025-04-01')
    expect(to).toBe('2025-06-30')
  })

  it('Q4 2025 → 2025-10-01 tot 2025-12-31', () => {
    const { from, to } = getQuarterDateRange(2025, 4)
    expect(from).toBe('2025-10-01')
    expect(to).toBe('2025-12-31')
  })
})

describe('getBtwDeadline', () => {
  it('Q1 deadline = 30 april', () => {
    const d = getBtwDeadline(2025, 1)
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(3) // 0-gebaseerd: april = 3
    expect(d.getDate()).toBe(30)
  })

  it('Q4 deadline = 31 januari volgend jaar (weekdag blijft ongewijzigd)', () => {
    const d = getBtwDeadline(2024, 4) // Jan 31, 2025 = Friday → no shift
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(0) // januari = 0
    expect(d.getDate()).toBe(31)
  })

  // Weekend shift tests (D-01 Phase 9)
  it('Q4 2025: jan 31 2026 = zaterdag → verschuift naar maandag 2 feb 2026', () => {
    const d = getBtwDeadline(2025, 4)
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(1)   // februari
    expect(d.getDate()).toBe(2)
  })

  it('Q1 2023: apr 30 2023 = zondag → verschuift naar maandag 1 mei 2023', () => {
    const d = getBtwDeadline(2023, 1)
    expect(d.getFullYear()).toBe(2023)
    expect(d.getMonth()).toBe(4)   // mei
    expect(d.getDate()).toBe(1)
  })

  it('Q2 2022: jul 31 2022 = zondag → verschuift naar maandag 1 aug 2022', () => {
    const d = getBtwDeadline(2022, 2)
    expect(d.getFullYear()).toBe(2022)
    expect(d.getMonth()).toBe(7)   // augustus
    expect(d.getDate()).toBe(1)
  })

  it('Q3 2021: okt 31 2021 = zondag → verschuift naar maandag 1 nov 2021', () => {
    const d = getBtwDeadline(2021, 3)
    expect(d.getFullYear()).toBe(2021)
    expect(d.getMonth()).toBe(10)  // november
    expect(d.getDate()).toBe(1)
  })

  it('weekdag deadline: geen verschuiving (Q2 2025 = jul 31 = donderdag)', () => {
    const d = getBtwDeadline(2025, 2)
    expect(d.getFullYear()).toBe(2025)
    expect(d.getMonth()).toBe(6)   // juli
    expect(d.getDate()).toBe(31)
  })
})

describe('getKorStatus', () => {
  it('geeft null bij omzet <= 1_800_000 eurocenten (€18.000)', () => {
    expect(getKorStatus(1_800_000)).toBeNull()
    expect(getKorStatus(0)).toBeNull()
  })

  it('geeft "warning" bij omzet tussen 1_800_001 en 2_000_000 eurocenten', () => {
    expect(getKorStatus(1_800_001)).toBe('warning')
    expect(getKorStatus(1_900_000)).toBe('warning')
    expect(getKorStatus(2_000_000)).toBe('warning')
  })

  it('geeft "exceeded" bij omzet > 2_000_000 eurocenten (>€20.000)', () => {
    expect(getKorStatus(2_000_001)).toBe('exceeded')
    expect(getKorStatus(5_000_000)).toBe('exceeded')
  })
})

describe('getCurrentQuarter', () => {
  it('geeft een object met year (getal) en quarter (1-4)', () => {
    const { year, quarter } = getCurrentQuarter()
    expect(typeof year).toBe('number')
    expect([1, 2, 3, 4]).toContain(quarter)
    expect(year).toBeGreaterThan(2020)
  })
})

describe('computeValidationResult', () => {
  const baseRubrieken = {
    r1a_omzet: 100000,
    r1a_btw: 21000,
    r1b_omzet: 0,
    r1b_btw: 0,
    r1e_omzet: 0,
    r5a_subtotaal: 21000,
    r5b_voorbelasting: 5000,
    r5c_subtotaal: 16000, // 21000 - 5000 = 16000 ✓
  }

  it('status=submitted → INFO "Al ingediend"', () => {
    const checks = computeValidationResult(baseRubrieken, 'submitted')
    expect(checks).toHaveLength(1)
    expect(checks[0].state).toBe('info')
    expect(checks[0].label).toBe('Al ingediend')
  })

  it('rubrieken=null → WARN "Geen gegevens beschikbaar"', () => {
    const checks = computeValidationResult(null, 'draft')
    expect(checks).toHaveLength(1)
    expect(checks[0].state).toBe('warn')
    expect(checks[0].label).toBe('Geen gegevens beschikbaar')
  })

  it('non-zero rubrieken + consistent totals → 2x PASS', () => {
    const checks = computeValidationResult(baseRubrieken, 'draft')
    expect(checks).toHaveLength(2)
    expect(checks[0]).toMatchObject({ state: 'pass', label: 'Aangifte compleet' })
    expect(checks[1]).toMatchObject({ state: 'pass', label: 'Totalen kloppen' })
  })

  it('all-zero rubrieken → WARN "Geen boekingen gevonden" + PASS totals', () => {
    const zeroRubrieken = {
      r1a_omzet: 0, r1a_btw: 0, r1b_omzet: 0, r1b_btw: 0, r1e_omzet: 0,
      r5a_subtotaal: 0, r5b_voorbelasting: 0, r5c_subtotaal: 0,
    }
    const checks = computeValidationResult(zeroRubrieken, 'final')
    expect(checks).toHaveLength(2)
    expect(checks[0]).toMatchObject({ state: 'warn', label: 'Geen boekingen gevonden' })
    expect(checks[1]).toMatchObject({ state: 'pass', label: 'Totalen kloppen' })
  })

  it('totals mismatch > 1 cent → WARN "Totalen kloppen niet"', () => {
    const mismatch = { ...baseRubrieken, r5c_subtotaal: 10000 } // should be 16000
    const checks = computeValidationResult(mismatch, 'draft')
    expect(checks).toHaveLength(2)
    expect(checks[1]).toMatchObject({ state: 'warn', label: 'Totalen kloppen niet' })
  })

  it('totals mismatch ≤1 cent → PASS (rounding tolerance)', () => {
    const almostMatch = { ...baseRubrieken, r5c_subtotaal: 15999 } // off by 1 cent
    const checks = computeValidationResult(almostMatch, 'draft')
    expect(checks).toHaveLength(2)
    expect(checks[1]).toMatchObject({ state: 'pass', label: 'Totalen kloppen' })
  })
})
