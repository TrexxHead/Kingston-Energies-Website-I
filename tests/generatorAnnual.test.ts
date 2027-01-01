import { describe, it, expect } from 'vitest'
import { generatorFuel, solarPumpSize } from '@/lib/energy/engine/farm'
import { generatorAnnual } from '@/lib/energy/engine/generatorAnnual'
import { BATTERY_ROUND_TRIP } from '@/lib/energy/engine/solar'

const manual = [{ loadFraction: 0.5, litresPerHour: 1.5 }, { loadFraction: 1, litresPerHour: 3 }]

describe('generator — audit §19.1 scenario', () => {
  it('6 kW, 3 kW load, 15 L tank, J$200/L → 1.5 L/h, 10 h, J$300/h, J$100/kWh, read straight off the manual', () => {
    const r = generatorFuel({ ratedKw: 6, points: manual, averageLoadKw: 3, tankLitres: 15, fuelPricePerL: 200 })
    if (!r.ok) throw new Error()
    expect(r.value.litresPerHour).toBe(1.5)
    expect(r.value.hoursPerTank).toBe(10)
    expect(r.value.costPerHour).toBe(300)
    expect(r.value.costPerKwh).toBe(100)
    expect(r.value.method).toBe('at_figure')
  })
  it('says how fuel use was read: interpolated, below lowest, above highest', () => {
    const m = (kw: number, pts = manual) => {
      const r = generatorFuel({ ratedKw: 6, points: pts, averageLoadKw: kw })
      if (!r.ok) throw new Error(r.message)
      return r.value
    }
    expect(m(4.5).method).toBe('interpolated')
    expect(m(4.5).between).toEqual([0.5, 1])
    expect(m(1.5).method).toBe('below_lowest')
    expect(m(5.4, [{ loadFraction: 0.25, litresPerHour: 1 }, { loadFraction: 0.75, litresPerHour: 2.2 }]).method).toBe('above_highest')
  })
})

describe('generatorAnnual', () => {
  const base = { ratedKw: 6, points: manual, steps: [{ kw: 3, hours: 8 }], runsPerYear: 4 * 12, fuelPricePerL: 200 }
  it('counts only the costs entered and lists the rest', () => {
    const r = generatorAnnual(base)
    if (!r.ok) throw new Error()
    expect(r.value.runHoursPerYear).toBe(384)
    expect(r.value.litresPerYear).toBe(576)
    expect(r.value.generator.fuel).toBe(115_200)
    expect(r.value.generator.known).toBe(115_200)
    expect(r.value.generator.missing).toEqual(['oil and servicing', 'other maintenance', 'wear (purchase price over its life)'])
  })
  it('adds servicing, maintenance and wear by running hours', () => {
    const r = generatorAnnual({ ...base, serviceIntervalHours: 100, costPerService: 8000, otherMaintenancePerYear: 10_000, purchasePrice: 300_000, lifeHours: 3000 })
    if (!r.ok) throw new Error()
    expect(r.value.generator.servicing).toBeCloseTo(384 * 80, 6)
    expect(r.value.generator.wear).toBeCloseTo(384 * 100, 6)
    expect(r.value.generator.known).toBeCloseTo(115_200 + 30_720 + 10_000 + 38_400, 6)
    expect(r.value.generator.missing).toEqual([])
  })
  it('handles a load that varies through the run', () => {
    const r = generatorAnnual({ ...base, steps: [{ kw: 3, hours: 4 }, { kw: 6, hours: 2 }] })
    if (!r.ok) throw new Error()
    expect(r.value.kwhPerRun).toBe(24)
    expect(r.value.peakKw).toBe(6)
    expect(r.value.litresPerYear).toBeCloseTo((4 * 1.5 + 2 * 3) * 48, 6)
  })
  it('compares battery (grid recharge) and hybrid (generator at its best figure)', () => {
    const r = generatorAnnual({ ...base, gridPricePerKwh: 60, batteryPrice: 600_000, batteryLifeYears: 10 })
    if (!r.ok) throw new Error()
    const kwhYear = 24 * 48
    expect(r.value.battery.cost.grid).toBeCloseTo((kwhYear / BATTERY_ROUND_TRIP) * 60, 6)
    expect(r.value.battery.cost.battery).toBe(60_000)
    // both manual points give 2 kWh/L; the first (½ load) wins the tie
    expect(r.value.hybrid.litresPerYear).toBeCloseTo(kwhYear / BATTERY_ROUND_TRIP / 2, 6)
    expect(r.value.hybrid.cost.missing).toContain('oil and servicing')
  })
  it('refuses more than 24 hours in one run', () => {
    expect(generatorAnnual({ ...base, steps: [{ kw: 3, hours: 20 }, { kw: 2, hours: 6 }] }).ok).toBe(false)
  })
})

describe('solar pump — audit §19.2', () => {
  const monthly = [130, 125, 150, 150, 145, 135, 145, 145, 130, 125, 115, 115]
  const sd = [8, 8, 9, 9, 9, 8, 8, 8, 8, 9, 10, 9]
  it('with a datasheet efficiency and no SD, there is no fake range', () => {
    const r = solarPumpSize({ dailyWaterM3: 5, totalHeadM: 20, pumpEfficiency: 0.5, monthlyKwhPerKwp: monthly })
    if (!r.ok) throw new Error()
    expect(r.value.hasRange).toBe(false)
    expect(r.value.hydraulicKwhPerDay).toBeCloseTo(0.2725, 3)
  })
  it('PVGIS year-to-year spread gives a real range', () => {
    const r = solarPumpSize({ dailyWaterM3: 5, totalHeadM: 20, pumpEfficiency: 0.5, monthlyKwhPerKwp: monthly, monthlySd: sd })
    if (!r.ok) throw new Error()
    expect(r.value.hasRange).toBe(true)
    expect(r.value.pvKwp.high).toBeGreaterThan(r.value.pvKwp.base)
  })
  it('builds head from lift, friction and dry-season drop; flow, panels, storage', () => {
    const r = solarPumpSize({ dailyWaterM3: 6, staticLiftM: 15, frictionM: 3, seasonalDropM: 2, pumpingHours: 5, panelWatts: 400, storageDays: 2, monthlyKwhPerKwp: monthly })
    if (!r.ok) throw new Error()
    expect(r.value.head.total).toBe(20)
    expect(r.value.flowLpm).toBe(20)
    expect(r.value.storageLitres).toBe(12_000)
    expect(r.value.panels!.high).toBeGreaterThanOrEqual(r.value.panels!.low)
  })
  it('never claims all-year certainty; flags friction left out', () => {
    const r = solarPumpSize({ dailyWaterM3: 5, staticLiftM: 20, monthlyKwhPerKwp: monthly })
    if (!r.ok) throw new Error()
    expect(r.assumptions.map((a) => a.description).join(' ')).not.toMatch(/all year/)
    expect(r.warnings.join(' ')).toMatch(/friction isn’t included/)
  })
})
