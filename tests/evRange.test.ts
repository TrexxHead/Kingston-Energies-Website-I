import { describe, it, expect } from 'vitest'
import { usableRange } from '@/lib/energy/engine/evRange'

describe('usableRange (audit §16.3)', () => {
  it('uses usable capacity, health and reserve', () => {
    const r = usableRange({ usableKwh: 40, nominalKwh: 42, healthPct: 90, reservePct: 10, kwhPer100km: 16 })
    if (!r.ok) throw new Error()
    expect(r.value.energyKwh).toBeCloseTo(40 * 0.9 * 0.9, 6)
    expect(r.value.km).toBeCloseTo((32.4 / 16) * 100, 6)
    expect(r.value.capacityBasis).toBe('usable')
    expect(r.warnings).toHaveLength(0)
  })
  it('falls back to nominal size and says so', () => {
    const r = usableRange({ nominalKwh: 40, kwhPer100km: 16 })
    if (!r.ok) throw new Error()
    expect(r.value.km).toBe(250)
    expect(r.value.capacityBasis).toBe('nominal')
    expect(r.warnings.join(' ')).toMatch(/nominal/)
    expect(r.warnings.join(' ')).toMatch(/health not entered/)
  })
  it('refuses without a battery size or energy use', () => {
    expect(usableRange({ kwhPer100km: 16 }).ok).toBe(false)
    expect(usableRange({ usableKwh: 40, kwhPer100km: 0 }).ok).toBe(false)
  })
})
