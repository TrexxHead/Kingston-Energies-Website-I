import { describe, it, expect } from 'vitest'
import { solarInvestment, irr, loanDetail } from '@/lib/energy/engine/finance'

describe('irr', () => {
  it('matches a known case', () => {
    // −1000 then 5 × 300 → about 15.24%
    expect(irr([-1000, 300, 300, 300, 300, 300])! * 100).toBeCloseTo(15.24, 1)
  })
  it('null without a sign change', () => {
    expect(irr([100, 100])).toBeNull()
  })
})

describe('solar investment', () => {
  it('cash: flat prices, no ageing → simple payback and net', () => {
    const r = solarInvestment({ price: 1_200_000, monthlySaving: 20_000, years: 10, degradationPctPerYear: 0 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.cash.totalSaving).toBe(2_400_000)
    expect(r.value.cash.net).toBe(1_200_000)
    expect(r.value.cash.paybackYear).toBe(5)
    expect(r.value.cash.npv).toBeNull()
    expect(r.value.cash.irrPct!).toBeGreaterThan(15)
  })
  it('discounting delays payback and gives an NPV', () => {
    const r = solarInvestment({ price: 1_200_000, monthlySaving: 20_000, years: 10, degradationPctPerYear: 0, discountRatePct: 8 })
    if (!r.ok) throw new Error()
    expect(r.value.cash.discountedPaybackYear).toBe(7)
    // 240k × annuity(8%, 10) = 240k × 6.7101 = 1,610,420 − 1.2M
    expect(r.value.cash.npv!).toBeCloseTo(410_420, -2)
  })
  it('price rises raise the saving; a battery replacement and maintenance are costs', () => {
    const base = solarInvestment({ price: 1e6, monthlySaving: 15_000, years: 20 })
    const up = solarInvestment({ price: 1e6, monthlySaving: 15_000, years: 20, priceChangePctPerYear: 3 })
    const bat = solarInvestment({ price: 1e6, monthlySaving: 15_000, years: 20, batteryReplacement: { year: 10, cost: 400_000 }, maintenancePerYear: 10_000 })
    if (!base.ok || !up.ok || !bat.ok) throw new Error()
    expect(up.value.cash.net).toBeGreaterThan(base.value.cash.net)
    expect(base.value.cash.net - bat.value.cash.net).toBeCloseTo(400_000 + 20 * 10_000, 6)
    expect(base.warnings.join(' ')).toMatch(/maintenance/)
  })
  it('finance: deposit up front, loan payments come out of the saving', () => {
    const loan = loanDetail({ price: 1_200_000, deposit: 200_000, annualRatePct: 12, termMonths: 60 })
    if (!loan.ok) throw new Error()
    const monthly = loan.value.schedule.map((s) => s.payment + s.fees + s.insurance)
    const r = solarInvestment({ price: 1_200_000, monthlySaving: 20_000, years: 20, degradationPctPerYear: 0, loan: { upfront: 200_000, monthly } })
    if (!r.ok || !r.value.finance) throw new Error()
    const paid = monthly.reduce((a, b) => a + b, 0)
    expect(r.value.finance.net).toBeCloseTo(4_800_000 - 200_000 - paid, 4)
    expect(r.value.finance.net).toBeLessThan(r.value.cash.net)
    expect(r.value.firstYearMonthlyNet!).toBeCloseTo(20_000 - loan.value.instalment, 4)
  })
  it('refuses missing inputs', () => {
    expect(solarInvestment({ price: 0, monthlySaving: 1 }).ok).toBe(false)
    expect(solarInvestment({ price: 1, monthlySaving: 0 }).ok).toBe(false)
  })
})
