/**
 * Regression tests from the independent audit (17 Dec 2026, §25). Each test
 * is named after its audit ID so a failure points straight at the scenario.
 * These run in CI (`npm test`), which blocks the merge when any fails.
 */
import { describe, it, expect } from 'vitest'
import { loanCost } from '@/lib/energy/engine/finance'
import { summariseBill } from '@/lib/energy/engine/bills'
import { generatorFuel } from '@/lib/energy/engine/farm'
import { evCostComparison, drivingEnergy, homeChargingCost } from '@/lib/energy/engine/ev'
import { weeklyToYearly, DAYS_PER_YEAR } from '@/lib/energy/engine/units'
import { checkContinuousOutput, checkSurge, runtime } from '@/lib/energy/engine/battery'
import { CALC_ENGINE_VERSION } from '@/lib/energy/engine/version'
import { PARISHES, deliveryFee, deliveryCourier, isParish, freeDeliveryRemaining, estimatedArrival, FREE_DELIVERY_THRESHOLD } from '@/lib/delivery'
import { lineupFloors, productKind, categoryMismatch } from '@/lib/productKind'

const today = '2026-12-18'

describe('audit regression (§25)', () => {
  it('KE-001 J$120,000 loan at 0% over 60 months is J$2,000 a month', () => {
    const r = loanCost({ price: 120_000, deposit: 0, annualRatePct: 0, termMonths: 60 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.monthlyPayment).toBeCloseTo(2000, 6)
    expect(r.value.totalInterest).toBeCloseTo(0, 6)
    expect(r.value.totalRepaid).toBeCloseTo(120_000, 6)
  })

  it('KE-002 300 kWh over 30 days is 10 kWh a day', () => {
    const r = summariseBill({ periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, readingType: 'actual', currentCharges: 15_000 })
    expect(r.ok && r.value.days).toBe(30)
    expect(r.ok && r.value.kwhPerDay).toBeCloseTo(10, 9)
  })

  it('KE-003 J$15,000 for 300 kWh is J$50 a kWh on average', () => {
    const r = summariseBill({ periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, readingType: 'actual', currentCharges: 15_000 })
    expect(r.ok && r.value.averageVariablePrice).toBeCloseTo(50, 9)
    expect(r.ok && r.value.amountDue).toBe(15_000)
  })

  it('KE-004 6 kW generator at its half-load figure runs 10 h on 15 L', () => {
    const r = generatorFuel({ ratedKw: 6, points: [{ loadFraction: 0.5, litresPerHour: 1.5 }, { loadFraction: 1, litresPerHour: 3 }], averageLoadKw: 3, tankLitres: 15, fuelPricePerL: 200 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.litresPerHour).toBeCloseTo(1.5, 9)
    expect(r.value.hoursPerTank).toBeCloseTo(10, 9)
    expect(r.value.costPerHour).toBeCloseTo(300, 9)
    expect(r.value.costPerKwh).toBeCloseTo(100, 9)
  })

  it('KE-005 the same EV inputs give the same home-charging cost in both calculators', () => {
    // Audit inputs: 300 km a week, 16 kWh/100 km, J$50/kWh, 100% home charging.
    const kmPerYear = weeklyToYearly(300)
    const evCosts = evCostComparison({ kmPerYear, petrolLPer100km: 8, petrolPricePerL: 200, evKwhPer100km: 16, homeShare: 1, homePricePerKwh: 50, onDate: today })
    // /home-charging: drivingEnergy → homeChargingCost, shown per month and per year.
    const e = drivingEnergy({ kmPerYear, evKwhPer100km: 16, homeShare: 1 })
    expect(evCosts.ok && e.ok).toBe(true)
    if (!evCosts.ok || !e.ok) return
    const home = homeChargingCost({ homeKwhPerYear: e.value.homeWall.perYear, homePricePerKwh: 50, onDate: today })
    expect(home.ok).toBe(true)
    if (!home.ok) return
    expect(home.value.perYear).toBeCloseTo(evCosts.value.evPerYear, 6)
    expect(home.value.perMonth * 12).toBeCloseTo(evCosts.value.evPerYear, 6)
    // Both on a 365.25-day year with 10% home-charging losses.
    expect(evCosts.value.evPerYear).toBeCloseTo((((300 * DAYS_PER_YEAR) / 7 / 100) * 16 / 0.9) * 50, 6)
    // The car's own use is shown apart from what the meter draws.
    expect(evCosts.value.batteryKwhPerYear).toBeCloseTo(e.value.battery.perYear, 9)
    expect(evCosts.value.homeKwhPerYear).toBeGreaterThan(evCosts.value.batteryKwhPerYear)
  })

  it('KE-012 a battery whose output is too low gets an unsupported-load warning', () => {
    const c = checkContinuousOutput({ continuousWatts: { value: 300, basis: 'manufacturer' } }, 450)
    expect(c.status).toBe('fail')
    expect(c.detail).toMatch(/exceeds/)
  })

  it('KE-013 a battery with too little surge gets a motor-start warning', () => {
    const c = checkSurge({ surgeWatts: { value: 600, basis: 'manufacturer' } }, 1200)
    expect(c.status).toBe('fail')
    // An unknown surge rating is never a pass.
    expect(checkSurge({}, 1200).status).toBe('unknown')
  })

  it('KE-014 with no tariff, home charging is never priced from an invented official rate', () => {
    const r = homeChargingCost({ homeKwhPerYear: 2000, householdMonthlyKwh: 300, tariff: null, onDate: today })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toBe('missing_input')
  })

  it('KE-015 negative consumption is rejected with an explanation', () => {
    const r = summariseBill({ periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: -5, readingType: 'actual', currentCharges: 100 })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.message.length).toBeGreaterThan(10)
    const ev = drivingEnergy({ kmPerYear: 10_000, evKwhPer100km: -16 })
    expect(ev.ok).toBe(false)
  })

  it('KE-016 zero efficiency is rejected without a division by zero', () => {
    const r = drivingEnergy({ kmPerYear: 10_000, evKwhPer100km: 16, homeEfficiency: 0 })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toBe('invalid_input')
    const b = runtime({ source: { capacityWh: { value: 500, basis: 'manufacturer' }, capacityBasis: 'usable_dc', inverterEfficiency: { value: 0, basis: 'manufacturer' } }, outputPath: 'ac', averageLoadWatts: { low: 50, base: 50, high: 50 }, loadBasis: 'customer_entered' })
    if (b.ok) for (const h of Object.values(b.value.hours)) expect(Number.isFinite(h)).toBe(true)
  })

  it('KE-017 reversed billing dates give a clear error', () => {
    const r = summariseBill({ periodStart: '2026-12-01', periodEnd: '2026-11-01', kwh: 300, readingType: 'actual', currentCharges: 15_000 })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.message).toMatch(/end must be after its start/)
  })

  it('KE-024 an empty battery has zero runtime', () => {
    const r = runtime({ source: { capacityWh: { value: 500, basis: 'manufacturer' }, capacityBasis: 'usable_dc' }, outputPath: 'dc', averageLoadWatts: { low: 50, base: 50, high: 50 }, loadBasis: 'customer_entered', reserveFraction: 0 })
    expect(r.ok).toBe(true)
    const empty = runtime({ source: { capacityWh: { value: 0, basis: 'manufacturer' }, capacityBasis: 'usable_dc' }, outputPath: 'dc', averageLoadWatts: { low: 50, base: 50, high: 50 }, loadBasis: 'customer_entered' })
    if (empty.ok) expect(empty.value.hours.high).toBe(0)
    else expect(empty.reason).toBe('missing_input')
  })

  it('KE-006 delivery supports all 14 parishes with a fee, courier and arrival estimate', () => {
    expect(PARISHES).toHaveLength(14)
    expect(new Set(PARISHES).size).toBe(14)
    for (const p of PARISHES) {
      expect(isParish(p)).toBe(true)
      for (const m of ['standard', 'express'] as const) {
        expect(deliveryFee(m, p)).toBeGreaterThan(0)
        expect(estimatedArrival(m, p, new Date('2026-12-18T12:00:00'))).toBeTruthy()
      }
      expect(deliveryCourier('standard', p)).toMatch(/courier|Knutsford/)
    }
    expect(isParish('Atlantis')).toBe(false)
    // Free standard delivery at the advertised threshold, never for express.
    expect(deliveryFee('standard', 'Portland', FREE_DELIVERY_THRESHOLD)).toBe(0)
    expect(deliveryFee('express', 'Portland', FREE_DELIVERY_THRESHOLD)).toBeGreaterThan(0)
    expect(deliveryFee('standard', 'Portland', FREE_DELIVERY_THRESHOLD - 1)).toBeGreaterThan(0)
    expect(freeDeliveryRemaining(FREE_DELIVERY_THRESHOLD - 500)).toBe(500)
  })

  it('KE-010 homepage category prices come only from in-stock products of that kind', () => {
    // The preview catalogue as the audit saw it, mis-filed rows included.
    const products = [
      { name: 'Charmast 10,400', spec: '10,400MAH · DIGITAL DISPLAY', cat: 'powerbanks', price: 5500, inStock: true },
      { name: 'MIADY 10,000', spec: '10,000MAH · 22.5W PD', cat: 'powerbanks', price: 5000, inStock: true },
      { name: 'OtterBox 10,000 Leather', spec: '10,000MAH', cat: 'powerbanks', price: 4000, inStock: false },
      { name: 'USB-C to Lightning Cable', spec: '6FT · USB-C TO LIGHTNING', cat: 'powerbanks', price: 1500, inStock: true },
      { name: 'Braided USB-C Cable', spec: '6FT BRAIDED', cat: 'chargers', price: 2500, inStock: true },
      { name: 'USB-C Wall Adapter — Black', spec: '', cat: 'components', price: 1500, inStock: true },
      { name: 'Anker Power Station', spec: 'PORTABLE POWER STATION · AC + USB-C', cat: 'stations', price: 25000, inStock: true },
      { name: 'Litheli 100W Solar Panel', spec: '100W · FOLDABLE · IP54', cat: 'stations', price: 15000, inStock: true },
      { name: 'Nulaxy Phone Stand', spec: 'ALUMINIUM', cat: 'accessories', price: 1500, inStock: true },
    ]
    const floors = lineupFloors(products, { powerbanks: ['powerbanks'], chargers: ['chargers', 'components'], accessories: ['accessories'], stations: ['stations'] })
    expect(floors).toEqual({ powerbanks: 5000, chargers: 1500, accessories: 1500, stations: 25000 })
    expect(productKind({ name: 'Litheli 100W Solar Panel', spec: '100W · FOLDABLE' })).toBe('solar_panel')
    expect(categoryMismatch({ name: 'USB-C to Lightning Cable', cat: 'powerbanks' })).toMatch(/cable/)
    expect(categoryMismatch({ name: 'Charmast 10,400', spec: '10,400MAH', cat: 'powerbanks' })).toBeNull()
  })

  it('engine version records the calendar consolidation (1.10.0 or later)', () => {
    const [maj, min] = CALC_ENGINE_VERSION.split('.').map(Number)
    expect(maj > 1 || (maj === 1 && min >= 10)).toBe(true)
  })
})
