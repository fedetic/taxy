// src/components/btw/KorIndicator.test.tsx
// RED: These tests fail until P1 creates src/lib/btw.ts
// Tests verifiëren getKorStatus drempelwaarden (€18K / €20K, D-05).
// React component rendering wordt handmatig geverifieerd (zie VALIDATION.md).
import { describe, it, expect } from 'vitest'
import { getKorStatus } from '../../lib/btw'

describe('KorIndicator drempelwaarden (D-05)', () => {
  it('onder €18.000 (1_800_000 cent) → geen banner (null)', () => {
    expect(getKorStatus(1_799_999)).toBeNull()
  })

  it('tussen €18.001 en €20.000 → oranje waarschuwing (warning)', () => {
    expect(getKorStatus(1_900_000)).toBe('warning')
  })

  it('boven €20.000 (2_000_001 cent) → rood banner (exceeded)', () => {
    expect(getKorStatus(2_000_001)).toBe('exceeded')
  })
})
