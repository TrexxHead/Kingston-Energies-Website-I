import { describe, it, expect } from 'vitest'
import { businessOutageCost, BUSINESS_PRESETS } from '@/lib/energy/engine/business'

describe('business outage cost (audit §19.3)', () => {
  const base = { revenuePerHour: 20_000, outageHours: 4, disruptedShare: 1 }

  it('separates revenue at risk from actual economic loss', () => {
    const r = businessOutageCost({ ...base, grossMarginPct: 30, recoverableShare: 0.25, idleLabourPerHour: 2_000, spoilage: 15_000, restartCost: 5_000, outagesPerYear: 24 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.revenueAtRisk).toBe(80_000)
    expect(r.value.lostSales).toBe(60_000)
    expect(r.value.lostGrossProfit).toBeCloseTo(18_000, 6)
    expect(r.value.directCosts.total).toBe(8_000 + 15_000 + 5_000)
    expect(r.value.economicLoss).toBeCloseTo(46_000, 6)
    expect(r.value.economicLoss!).toBeLessThan(r.value.revenueAtRisk)
    expect(r.value.perYear?.economicLoss).toBeCloseTo(46_000 * 24, 6)
    expect(r.value.biggestPart).toBe('lost_profit')
  })

  it('gives revenue at risk only — never a guessed loss — without a margin', () => {
    const r = businessOutageCost(base)
    expect(r.ok && r.value.economicLoss).toBeNull()
    expect(r.ok && r.warnings.join(' ')).toMatch(/gross margin/)
  })

  it('counts recovery hours and existing backup', () => {
    const r = businessOutageCost({ ...base, recoveryHours: 1, backupCoverShare: 0.5, disruptedShare: 0.8 })
    expect(r.ok && r.value.revenueAtRisk).toBeCloseTo(20_000 * 0.8 * 0.5 * 5, 6)
  })

  it('rejects impossible inputs with a reason', () => {
    for (const bad of [{ ...base, revenuePerHour: -1 }, { ...base, disruptedShare: 1.5 }, { ...base, grossMarginPct: 120 }, { ...base, spoilage: -5 }]) {
      const r = businessOutageCost(bad)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.message.length).toBeGreaterThan(5)
    }
  })

  it('has the ten business presets the audit lists, with prompts not numbers', () => {
    expect(BUSINESS_PRESETS.map((p) => p.id)).toEqual(['restaurant', 'supermarket', 'barbershop', 'salon', 'pharmacy', 'office', 'farm', 'cold_storage', 'retail', 'guesthouse'])
    for (const p of BUSINESS_PRESETS) expect(p.tips.length).toBeGreaterThan(0)
  })
})
