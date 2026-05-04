// src/lib/import.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
// NOTE: src/lib/import.ts is created in Wave 1. These stubs are RED until then.
import { describe, it, expect } from 'vitest'

import { parseDutchDate, isOpeningBalance } from './import'

// ─── parseDutchDate ───────────────────────────────────────────────────────────
describe('parseDutchDate', () => {
  it('"31-12-2023" → "2023-12-31"', () => {
    expect(parseDutchDate('31-12-2023')).toBe('2023-12-31')
  })
  it('"01-01-2019" → "2019-01-01"', () => {
    expect(parseDutchDate('01-01-2019')).toBe('2019-01-01')
  })
  it('throws on invalid format', () => {
    expect(() => parseDutchDate('not-a-date')).toThrow()
  })
})

// ─── isOpeningBalance ─────────────────────────────────────────────────────────
// CONFIRMED column names from Wave 0 CSV validation:
// - Soort column (abbreviated Dutch, e.g. 'Memoriaal')
// - No Omschrijving column — check Boekstuk and Factuur fields instead
describe('isOpeningBalance', () => {
  it('detects Memoriaal row with "beginsaldo" in Boekstuk', () => {
    expect(isOpeningBalance({ Soort: 'Memoriaal', Boekstuk: 'Beginsaldo 2020', Factuur: '' } as any)).toBe(true)
  })
  it('detects case-insensitive "openingsbalans" in Factuur', () => {
    expect(isOpeningBalance({ Soort: 'Memoriaal', Boekstuk: '', Factuur: 'openingsbalans' } as any)).toBe(true)
  })
  it('Fact verst → false', () => {
    expect(isOpeningBalance({ Soort: 'Fact verst', Boekstuk: '', Factuur: 'INV-001' } as any)).toBe(false)
  })
  it('Memoriaal without beginsaldo keyword → false', () => {
    expect(isOpeningBalance({ Soort: 'Memoriaal', Boekstuk: 'Correctie', Factuur: '' } as any)).toBe(false)
  })
})
