import { describe, it, expect } from 'vitest'
import { computeValidationResult } from '../../lib/btw'
import type { BtwRubrieken } from '../../lib/btw'

const baseRubrieken: BtwRubrieken = {
  r1a_omzet: 100000,
  r1a_btw: 21000,
  r1b_omzet: 0,
  r1b_btw: 0,
  r1e_omzet: 0,
  r5a_subtotaal: 21000,
  r5b_voorbelasting: 5000,
  r5c_subtotaal: 16000,
}

const zeroRubrieken: BtwRubrieken = {
  r1a_omzet: 0, r1a_btw: 0, r1b_omzet: 0, r1b_btw: 0, r1e_omzet: 0,
  r5a_subtotaal: 0, r5b_voorbelasting: 0, r5c_subtotaal: 0,
}

describe('computeValidationResult', () => {
  it('returns PASS for draft with bookings', () => {
    const checks = computeValidationResult(baseRubrieken, 'draft')
    const states = checks.map(c => c.state)
    expect(states).not.toContain('warn')
    expect(states).toContain('pass')
  })

  it('returns INFO for submitted period', () => {
    const checks = computeValidationResult(baseRubrieken, 'submitted')
    expect(checks.some(c => c.state === 'info')).toBe(true)
  })

  it('returns WARN for zero rubrieken (no bookings)', () => {
    const checks = computeValidationResult(zeroRubrieken, 'draft')
    expect(checks.some(c => c.state === 'warn')).toBe(true)
  })

  it('returns WARN for null rubrieken', () => {
    const checks = computeValidationResult(null, 'draft')
    expect(checks.some(c => c.state === 'warn')).toBe(true)
  })

  it('returns WARN for totals mismatch (r5a - r5b ≠ r5c by >1)', () => {
    const mismatch = { ...baseRubrieken, r5c_subtotaal: 99999 }
    const checks = computeValidationResult(mismatch, 'draft')
    expect(checks.some(c => c.state === 'warn')).toBe(true)
  })

  it('returns PASS for totals within ±1 cent tolerance', () => {
    const tolerance = { ...baseRubrieken, r5c_subtotaal: 16001 }
    const checks = computeValidationResult(tolerance, 'draft')
    const states = checks.map(c => c.state)
    expect(states).not.toContain('warn')
  })
})
