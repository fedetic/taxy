// src/lib/format.test.ts
// Tests cover ONLY pure functions — DB functions require Tauri runtime (manual tests only).
import { describe, it, expect } from 'vitest'
import { parseDutchAmountToCents, formatCents } from './format'

describe('parseDutchAmountToCents', () => {
  it('"1234,56" → 123456', () => {
    expect(parseDutchAmountToCents('1234,56')).toBe(123456)
  })
  it('"1.234,56" → 123456 (thousands separator)', () => {
    expect(parseDutchAmountToCents('1.234,56')).toBe(123456)
  })
  it('"0,00" → 0', () => {
    expect(parseDutchAmountToCents('0,00')).toBe(0)
  })
  it('"4.500,00" → 450000', () => {
    expect(parseDutchAmountToCents('4.500,00')).toBe(450000)
  })
  it('throws on empty string', () => {
    expect(() => parseDutchAmountToCents('')).toThrow()
  })
  it('throws on negative amount', () => {
    expect(() => parseDutchAmountToCents('-10,00')).toThrow()
  })
  it('throws on non-numeric input', () => {
    expect(() => parseDutchAmountToCents('abc')).toThrow()
  })
})

describe('formatCents', () => {
  // Intl.NumberFormat('nl-NL', 'EUR') uses non-breaking space (U+00A0) between € and digits
  it('123456 → "€\u00A01.234,56"', () => {
    expect(formatCents(123456)).toBe('€\u00A01.234,56')
  })
  it('0 → "€\u00A00,00"', () => {
    expect(formatCents(0)).toBe('€\u00A00,00')
  })
  it('-50 → "€\u00A0-0,50"', () => {
    expect(formatCents(-50)).toBe('€\u00A0-0,50')
  })
})
