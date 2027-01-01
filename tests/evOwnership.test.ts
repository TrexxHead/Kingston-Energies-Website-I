import { describe, it, expect } from 'vitest'
import { evCostComparison } from '@/lib/energy/engine/ev'
import { ownershipComparison } from '@/lib/energy/engine/ownership'

const base = { kmPerYear: 15_000, petrolLPer100km: 8, petrolPricePerL: 200, evKwhPer100km: 15, homeShare: 1, homePricePerKwh: 60, onDate: '2026-12-18' }

describe('EV comparison extras', () => {
  it('adds a hybrid at the same pump price', () => {
    const r = evCostComparison({ ...base, hybridLPer100km: 4.5 })
    expect(r.ok && r.value.hybridPerYear).toBe(150 * 4.5 * 200)
    expect(r.ok && r.value.petrolPerYear).toBe(150 * 8 * 200)
  })
  it('solar surplus replaces part of home charging at its own value', () => {
    const grid = evCostComparison(base)
    const sun = evCostComparison({ ...base, solarShare: 0.5, solarValuePerKwh: 0 })
    if (!grid.ok || !sun.ok) throw new Error()
    expect(sun.value.homeCostPerYear).toBeCloseTo(grid.value.homeCostPerYear / 2, 6)
    expect(sun.value.homeCostWithoutSolar).toBeCloseTo(grid.value.homeCostPerYear, 6)
    expect(sun.assumptions.some((a) => a.id === 'ev.solar_surplus')).toBe(true)
    const valued = evCostComparison({ ...base, solarShare: 0.5, solarValuePerKwh: 20 })
    if (!valued.ok) throw new Error()
    expect(valued.value.homeCostPerYear).toBeCloseTo(grid.value.homeCostPerYear / 2 + grid.value.homeKwhPerYear * 0.5 * 20, 6)
  })
  it('distance scales energy cost linearly', () => {
    const a = evCostComparison(base)
    const b = evCostComparison({ ...base, kmPerYear: 30_000 })
    if (!a.ok || !b.ok) throw new Error()
    expect(b.value.savingPerYear).toBeCloseTo(a.value.savingPerYear * 2, 6)
  })
})

describe('ownership', () => {
  it('keeps energy and ownership savings apart and lists blanks', () => {
    const r = ownershipComparison(5, [
      { id: 'petrol', label: 'Petrol', energyPerYear: 240_000, purchase: 4_000_000, servicingPerYear: 60_000, resale: 2_000_000 },
      { id: 'ev', label: 'EV', energyPerYear: 90_000, purchase: 5_500_000, servicingPerYear: 25_000, resale: 2_500_000 },
    ])
    if (!r.ok) throw new Error()
    const ev = r.value.vsPetrol[0]
    expect(ev.energySaving).toBe(750_000)
    // petrol total 1.2M + 0.3M + 2.0M = 3.5M; ev 0.45M + 0.125M + 3.0M = 3.575M
    expect(ev.ownershipSaving).toBe(-75_000)
    expect(r.warnings.join(' ')).toMatch(/insurance, tyres/)
  })
  it('counts an item only when both cars have it', () => {
    const r = ownershipComparison(5, [
      { id: 'petrol', label: 'Petrol', energyPerYear: 240_000, purchase: 4_000_000 },
      { id: 'hybrid', label: 'Hybrid', energyPerYear: 140_000 },
    ])
    if (!r.ok) throw new Error()
    expect(r.value.vsPetrol[0]).toEqual({ id: 'hybrid', energySaving: 500_000, ownershipSaving: 500_000, counted: [] })
  })
  it('refuses odd horizons', () => {
    expect(ownershipComparison(0, [{ id: 'petrol', label: 'P', energyPerYear: 1 }]).ok).toBe(false)
  })
})
