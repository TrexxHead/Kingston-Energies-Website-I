import { describe, it, expect } from 'vitest'
import { designSystem, designScenarios, designTiers, coverDay } from '@/lib/energy/engine/systemDesign'

const input = { type: 'hybrid' as const, dailyWh: 10000, nightWh: 5000, storageWh: 5000, peakWatts: 3000 }
// Kingston-like PVGIS monthly kWh per kWp (illustrative fixture for the maths only).
const monthly = [130, 135, 160, 160, 155, 145, 150, 150, 135, 130, 120, 120]

describe('solar design scenarios (audit §10.1)', () => {
  const d = designSystem(input)
  if (!d.ok) throw new Error('fixture')
  it('day cover: daytime direct, night only through the battery', () => {
    expect(coverDay(10000, 10000, 0.5, 0).share).toBeCloseTo(0.5)
    expect(coverDay(10000, 10000, 0.5, 5000).share).toBeCloseTo(0.95)
  })
  it('months come from PVGIS data; overcast and high-use are labelled assumptions', () => {
    const s = designScenarios(d.value, { dailyWh: 10000, nightWh: 5000, storageWh: 5000, monthlyKwhPerKwp: monthly })
    const low = s.find((x) => x.id === 'lowest_month')!
    const best = s.find((x) => x.id === 'best_month')!
    expect(low.label).toMatch(/November|December/)
    expect(best.cover!.productionWh).toBeGreaterThan(low.cover!.productionWh)
    expect(s.find((x) => x.id === 'overcast')!.assumed).toBe(true)
    expect(s.find((x) => x.id === 'high_use')!.cover!.useWh).toBeCloseTo(13000)
    expect(s.find((x) => x.id === 'outage')!.note).toMatch(/refill/)
  })
  it('without a location the month rows need one', () => {
    const s = designScenarios(d.value, { dailyWh: 10000, nightWh: 5000, storageWh: 5000 })
    expect(s.find((x) => x.id === 'lowest_month')!.cover).toBeNull()
  })
})

describe('Essential / Balanced / Resilient (audit §10.3)', () => {
  it('grow in size and backup, and lower grid dependence', () => {
    const t = designTiers(input, 2000)
    expect(t.ok).toBe(true)
    if (!t.ok) return
    const [e, b, r] = t.value
    expect([e.id, b.id, r.id]).toEqual(['essential', 'balanced', 'resilient'])
    expect(e.design.array.kwp).toBeLessThan(b.design.array.kwp)
    expect(r.backupWh!).toBeGreaterThan(b.backupWh!)
    expect(e.gridDependence).toBeGreaterThan(b.gridDependence)
  })
})
