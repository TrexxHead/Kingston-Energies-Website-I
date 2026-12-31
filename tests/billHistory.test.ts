import { describe, it, expect } from 'vitest'
import { analyseBills } from '@/lib/energy/engine/billHistory'
import type { BillInput } from '@/lib/energy/engine/bills'
import { billFacts, plainBreakdown } from '@/lib/bills/breakdown'
import { billFigures, type BillFigures } from '@/lib/bills/savedBill'
import { MIN_HOUSEHOLDS, observationFrom, outcomesOf, readingHint, summarisePatterns, type Observation } from '@/lib/bills/learning'

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Back-to-back monthly bills from 1 Jan 2025. */
function run(perDay: number[], price = 60): BillInput[] {
  return perDay.map((u, i) => {
    const s = new Date(Date.UTC(2025, i, 1))
    const e = new Date(Date.UTC(2025, i + 1, 1))
    const kwh = u * ((e.getTime() - s.getTime()) / 86_400_000)
    return { periodStart: iso(s), periodEnd: iso(e), kwh, readingType: 'actual', currentCharges: kwh * price + 500, fixedCharges: 500 }
  })
}
const ok = (b: BillInput[]) => {
  const r = analyseBills(b)
  if (!r.ok) throw new Error(r.message)
  return r.value
}

describe('analyseBills', () => {
  it('totals exactly what the bills say, in any order', () => {
    const b = run([10, 12, 8])
    const a = ok([b[2], b[0], b[1]])
    expect(a.totalKwh).toBeCloseTo(b.reduce((x, y) => x + y.kwh, 0))
    expect(a.totalCharges).toBeCloseTo(b.reduce((x, y) => x + y.currentCharges, 0))
    expect(a.highest.month).toBe('2025-02')
    expect(a.lowest.month).toBe('2025-03')
    expect(a.gaps).toEqual([])
  })
  it('splits the change so the parts add up to it', () => {
    const c = ok(run([10, 12, 8])).latest!
    const e = c.effects
    expect(e.period + e.consumption + e.price + e.fixed).toBeCloseTo(c.currentChargesChange)
  })
  it('reports a missing month and never fills it in', () => {
    const b = run([10, 10, 10, 10])
    const a = ok([b[0], b[1], b[3]])
    expect(a.gaps).toEqual([{ from: '2025-03-01', to: '2025-04-01', days: 31 }])
    expect(a.rows).toHaveLength(3)
    expect(a.year).toBeNull()
  })
  it('counts the same period once and points out overlaps', () => {
    const b = run([10, 10])
    expect(ok([b[0], b[0], b[1]]).duplicatesDropped).toBe(1)
    const over = ok([b[0], { ...b[1], periodStart: '2025-01-15' }])
    expect(over.overlaps).toHaveLength(1)
    expect(over.year).toBeNull()
  })
  it('gives a year, a year-on-year match and seasons only when the bills cover them', () => {
    expect(ok(run([10, 10, 10, 10, 10, 10])).year).toBeNull()
    const a = ok(run([10, 10, 10, 10, 15, 15, 15, 15, 15, 15, 10, 10, 11]))
    expect(a.year!.days).toBe(365)
    expect(a.yearOnYear!.comparison.kwhPerDayChangePct).toBeCloseTo(10)
    expect(a.season!.differencePct).toBeGreaterThan(40)
  })
  it('points out unusual months but not with too few bills', () => {
    expect(ok(run([10, 20])).unusual).toEqual([])
    const u = ok(run([10, 10, 20, 10, 10])).unusual
    expect(u).toHaveLength(1)
    expect(u[0].pct).toBeCloseTo(100)
  })
  it('never picks an estimated reading as the best month', () => {
    const b = run([10, 8, 9, 12])
    b[1].readingType = 'estimated'
    expect(ok(b).beatYourBest!.month).toBe('2025-03')
  })
  it('refuses a bill with no charges rather than guessing', () => {
    const b = run([10])
    expect(analyseBills([{ ...b[0], currentCharges: NaN }]).ok).toBe(false)
    expect(analyseBills([]).ok).toBe(false)
  })
})

describe('breakdown', () => {
  it('writes a plain version whose figures come from the bills', () => {
    const a = ok(run([10, 12, 8]))
    const text = plainBreakdown(a).join(' ')
    expect(text).toContain(`J$${Math.round(a.totalCharges).toLocaleString('en-JM')}`)
    expect(text).toContain('February 2025')
    expect(text).toContain('less electricity used each day')
    expect(text).not.toMatch(/NaN|undefined|Infinity/)
  })
  it('handles one bill', () => {
    expect(plainBreakdown(ok(run([10])))).toHaveLength(1)
  })
  it('gives Jordyn no comparison with other homes when the sample is too small', () => {
    expect(billFacts(ok(run([10, 12])), summarisePatterns([])).otherHomes).toBeNull()
  })
})

const bill = (x: Partial<BillFigures> = {}): BillFigures => ({ periodStart: '2026-01-03', periodEnd: '2026-02-02', kwh: 303, readingType: 'actual', currentCharges: 18_123.45, ...x })

describe('learning from bills', () => {
  it('keeps nothing that names a person or gives exact dates or charges', () => {
    const o = observationFrom(bill(), { household: 'h', parish: 'St. Ann', people: '2' })!
    expect(Object.keys(o).sort()).toEqual(['fuelRatePerKwh', 'household', 'kwhPerDay', 'month', 'parish', 'people', 'pricePerKwh', 'readingType'])
    expect(o.month).toBe('2026-01')
    expect(o.kwhPerDay * 2).toBe(Math.round(o.kwhPerDay * 2))
    expect(JSON.stringify(o)).not.toContain('18123')
  })
  it('ignores implausible bills', () => {
    expect(observationFrom(bill({ currentCharges: 1 }), { household: 'h' })).toBeNull()
    expect(observationFrom(bill({ kwh: 0 }), { household: 'h' })).toBeNull()
  })

  const obs = (household: string, kwhPerDay: number, parish: string | null = null): Observation => ({ household, month: '2026-01', kwhPerDay, pricePerKwh: 60, fuelRatePerKwh: null, readingType: 'actual', parish, people: null })
  const repeat = (n: number, f: (i: number) => Observation) => Array.from({ length: n }, (_, i) => f(i))

  it('shows a pattern only from enough homes, however many bills one home sends', () => {
    expect(summarisePatterns(repeat(50, () => obs('a', 10))).all).toBeNull()
    const homes = repeat(MIN_HOUSEHOLDS, (i) => obs(`h${i}`, 10 + i, i < 3 ? 'Portland' : 'St. Ann'))
    const p = summarisePatterns([...homes, ...repeat(50, () => obs('h0', 10))])
    expect(p.all!.homes).toBe(MIN_HOUSEHOLDS)
    expect(p.all!.kwhPerDay.middle).toBeCloseTo(13.5)
    expect(p.byParish).toEqual({})
  })
  it('turns repeated corrections into a reading hint, and only with enough reads', () => {
    const s = (outcome: string, count: number) => ({ field: 'currentCharges', confidence: 'high', outcome, count })
    expect(readingHint([s('kept', 5), s('corrected', 5)])).toBe('')
    expect(readingHint([s('kept', 30), s('corrected', 1)])).toBe('')
    expect(readingHint([s('kept', 20), s('corrected', 10)])).toContain('current charges')
  })
  it('records what customers corrected', () => {
    const r = outcomesOf(
      {
        kwh: { value: 330, confidence: 'high' },
        periodStart: { value: '2026-01-03', confidence: 'high' },
        currentCharges: { value: null, confidence: 'low' },
        fixedCharges: { value: null, confidence: 'low' },
      },
      bill(),
    )
    expect(r.map((x) => `${x.field}:${x.outcome}`)).toEqual(['kwh:corrected', 'periodStart:kept', 'currentCharges:missed'])
  })
  it('refuses figures that can’t be a bill', () => {
    expect(billFigures.safeParse(bill()).success).toBe(true)
    expect(billFigures.safeParse(bill({ periodEnd: '2026-01-01' })).success).toBe(false)
    expect(billFigures.safeParse(bill({ periodEnd: '2026-08-01' })).success).toBe(false)
    expect(billFigures.safeParse(bill({ fixedCharges: 99_999 })).success).toBe(false)
  })
})
