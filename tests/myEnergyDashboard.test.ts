import { describe, it, expect } from 'vitest'
import { buildDashboard, type DashInput } from '@/lib/energy/dashboard'
import { explainUsage } from '@/lib/energy/engine'
import type { ProfileProperty } from '@/lib/energy/profileSchema'

const steady = (id: string, name: string, w: number, h: number, q = 1) => ({
  clientId: id, name, category: 'electronics' as const, quantity: q, motorLoad: false,
  load: { kind: 'steady' as const, watts: { value: w, basis: 'measured' as const }, hoursPerDay: { value: h, basis: 'measured' as const } },
})
const home: ProfileProperty = {
  clientId: 'p1', name: 'Home', kind: 'home',
  devices: [steady('d1', 'Fridge', 100, 24), steady('d2', 'TV', 100, 5), steady('d3', 'Fans', 50, 8, 2)],
  scenarios: [{ clientId: 's1', name: 'Outage', kind: 'storm', items: [{ deviceClientId: 'd1', simultaneous: true, essential: true }] }],
}
const bill = { periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, days: 30, currentCharges: 15000, readingType: 'actual' as const }
const empty: DashInput = { property: null, bills: [], battery: null, solar: null, storm: { done: 0, total: 20 } }

describe('My Energy dashboard (audit §8.1)', () => {
  it('nothing entered → every figure says what it needs, none is invented', () => {
    const { metrics } = buildDashboard(empty)
    expect(metrics).toHaveLength(8)
    expect(metrics.every((m) => m.value === null && m.needs && m.how.length)).toBe(true)
  })
  it('a bill gives use and cost; equipment gives the top appliance', () => {
    const { metrics } = buildDashboard({ ...empty, property: home, bills: [bill] })
    const by = Object.fromEntries(metrics.map((m) => [m.id, m]))
    expect(by.day_kwh.value).toBe('10 kWh')
    expect(by.month_kwh.value).toBe('304 kWh')
    expect(by.month_cost.value).toBe('J$15,220')
    expect(by.top.value).toBe('Fridge')
    expect(by.savings.value).toBeNull()
  })
  it('backup time comes from the saved battery and the storm scenario', () => {
    const { metrics } = buildDashboard({ ...empty, property: home, battery: { cap: '1000', basis: 'nominal', path: 'ac' } })
    const b = metrics.find((m) => m.id === 'backup')!
    expect(b.value).toMatch(/h/)
    expect(b.how[0]).toMatch(/Outage/)
  })
})

describe('bill reconciliation (audit §8.6)', () => {
  it('explains part of the bill and reports the rest as unexplained', () => {
    const r = explainUsage([{ name: 'Fridge', kwhPerDay: { low: 2, base: 2.4, high: 2.8 } }, { name: 'TV', kwhPerDay: { low: 0.4, base: 0.5, high: 0.6 } }], { periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, readingType: 'actual', currentCharges: 15000 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.explainedKwh).toBeCloseTo(87)
    expect(r.value.unexplainedKwh).toBeCloseTo(213)
    expect(r.value.status).toBe('gap')
    expect(r.value.hints.join(' ')).toMatch(/water heater/i)
  })
  it('within ±10% counts as a match; above the bill is flagged as too high', () => {
    const bill2 = { periodStart: '2026-11-01', periodEnd: '2026-12-01', kwh: 300, readingType: 'actual' as const, currentCharges: 1 }
    const m = explainUsage([{ name: 'All', kwhPerDay: { low: 9, base: 9.5, high: 10 } }], bill2)
    expect(m.ok && m.value.status).toBe('matches')
    const o = explainUsage([{ name: 'All', kwhPerDay: { low: 14, base: 15, high: 16 } }], bill2)
    expect(o.ok && o.value.status).toBe('over')
  })
})

describe('seasonal appliances (audit §8.3)', () => {
  it('adds a year-average when an appliance is used only part of the year', () => {
    const ac = { ...steady('d9', 'Bedroom AC', 1000, 6), load: { ...steady('d9', 'Bedroom AC', 1000, 6).load, meta: { monthsPerYear: 6 } } }
    const { metrics } = buildDashboard({ ...empty, property: { ...home, devices: [...home.devices, ac] } })
    const m = metrics.find((x) => x.id === 'month_kwh')!
    const line = m.how.find((h) => h.includes('Bedroom AC (6 months a year)'))
    expect(line).toBeTruthy()
    // AC is 6 kWh/day; half the year off removes 3 kWh/day ≈ 91 kWh from the in-season month.
    const inSeason = Number(m.value!.replace(/[^\d]/g, ''))
    const avg = Number(line!.match(/about ([\d,]+) kWh a month/)![1].replace(/,/g, ''))
    expect(inSeason - avg).toBeGreaterThanOrEqual(90)
    expect(inSeason - avg).toBeLessThanOrEqual(92)
  })
})
