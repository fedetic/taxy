// src/lib/import.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
// NOTE: src/lib/import.ts is created in Wave 1. These stubs are RED until then.
import { describe, it, expect } from 'vitest'

// @ts-expect-error — import.ts created in P1
import { parseDutchDate, mapBtwCode, isOpeningBalance } from './import'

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

// ─── mapBtwCode ───────────────────────────────────────────────────────────────
describe('mapBtwCode', () => {
  it('LAAG_VERK before 2019 → LAAG_VERK_9', () => {
    expect(mapBtwCode('LAAG_VERK', '2018-12-31')).toBe('LAAG_VERK_9')
  })
  it('LAAG_VERK_9 passes through', () => {
    expect(mapBtwCode('LAAG_VERK_9', '2020-01-01')).toBe('LAAG_VERK_9')
  })
  it('HOOG_VERK before 2012-10-01 → HOOG_VERK_21', () => {
    expect(mapBtwCode('HOOG_VERK', '2012-09-30')).toBe('HOOG_VERK_21')
  })
  it('HOOG_VERK_21 passes through', () => {
    expect(mapBtwCode('HOOG_VERK_21', '2023-01-01')).toBe('HOOG_VERK_21')
  })
  it('LAAG_INK before 2019 → LAAG_INK_9', () => {
    expect(mapBtwCode('LAAG_INK', '2018-01-01')).toBe('LAAG_INK_9')
  })
  it('HOOG_INK before 2012 → HOOG_INK_21', () => {
    expect(mapBtwCode('HOOG_INK', '2011-01-01')).toBe('HOOG_INK_21')
  })
  it('GEEN → GEEN', () => {
    expect(mapBtwCode('GEEN', '2023-01-01')).toBe('GEEN')
  })
  it('null → GEEN', () => {
    expect(mapBtwCode(null, '2023-01-01')).toBe('GEEN')
  })
  it('unknown code → GEEN', () => {
    expect(mapBtwCode('VERL_VERK', '2023-01-01')).toBe('GEEN')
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
