import { describe, it, expect } from 'vitest'
import { interpretBill, SAVING_CUTS } from '@/lib/bills/interpret'
import { summariseBill, compareBills } from '@/lib/energy/engine/bills'

const cur = { periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, readingType: 'actual' as const, currentCharges: 15000 }
const prev = { periodStart: '2026-10-01', periodEnd: '2026-11-01', kwh: 240, readingType: 'estimated' as const, currentCharges: 11500 }

describe('bill interpretation A–D (audit §9.2)', () => {
  const s = summariseBill(cur)
  if (!s.ok) throw new Error('bad fixture')
  it('A states the facts; D prices three stated cuts at the bill average when no tariff is approved', () => {
    const r = interpretBill({ summary: s.value, comparison: null, readingType: 'actual', arrears: 0, marginalPerKwh: null, tariffName: null })
    expect(r.what[0]).toBe('You used 300 kWh over 30 days — 10 kWh a day.')
    expect(r.save?.pricePerKwh).toBe(50)
    expect(r.save?.scenarios.map((x) => x.cutPct)).toEqual(SAVING_CUTS.map((x) => x.cutPct))
    // 10 kWh/day × 365.25/12 = 304.375 kWh/month; 10% = 30.44 kWh × J$50 = J$1,521.88
    expect(r.save?.scenarios[1].perMonth).toBeCloseTo(1521.875, 2)
    expect(r.save?.priceSource).toMatch(/average/)
  })
  it('B offers possibilities (never conclusions), including an estimated previous reading', () => {
    const c = compareBills(prev, cur)
    if (!c.ok) throw new Error('bad fixture')
    const r = interpretBill({ summary: s.value, comparison: c.value, readingType: 'actual', previousReadingType: 'estimated', arrears: 2000, marginalPerKwh: 62.5, tariffName: 'Residential' })
    expect(r.what.join(' ')).toMatch(/went up J\$3,500/)
    expect(r.what.join(' ')).toMatch(/balance from before/)
    expect(r.why.join(' ')).toMatch(/catch-up/)
    expect(r.why.join(' ')).not.toMatch(/meter is wrong|overcharged/i)
    expect(r.save?.pricePerKwh).toBe(62.5)
    expect(r.save?.priceSource).toMatch(/last kWh on the Residential tariff/)
  })
})
