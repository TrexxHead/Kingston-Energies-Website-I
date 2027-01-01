import { describe, it, expect } from 'vitest'
import { existsSync } from 'fs'
import { capacityFor, backupEstimate, chargeLeft, quickDevices, whatEachCosts } from '@/lib/storm/backup'
import { PICTURED, pictureFor, picSrc } from '@/lib/energy/appliancePictures'
import { fromTime, hourAt, parkedHours, sayTime, toTime } from '@/lib/charging/clock'
import { bestBill, monthlyReminderIcs } from '@/lib/bills/best'
import { readRecent, rememberTool, unfinished } from '@/lib/tools/recent'
import { buildDashboard, nextStep, progressOf } from '@/lib/energy/dashboard'

const rows = [
  { id: 'a', name: 'Fridge', quantity: 1, watts: 150, hoursPerDay: 8, motor: true },
  { id: 'b', name: 'Fan', quantity: 2, watts: 60, hoursPerDay: 12, motor: true },
]
const battery = { capacityWh: 2000, capacityBasis: 'nominal' as const, outputPath: 'ac' as const, reserveFraction: 0.1 }

describe('storm ready', () => {
  const devices = quickDevices(rows)
  it('sizes a battery that the runtime calculation then agrees with', () => {
    const need = capacityFor(devices, 12, 0.1)!
    const back = backupEstimate(devices, { ...battery, capacityWh: need.base })
    expect(back.ok && back.value.hours.base).toBeCloseTo(12, 4)
    expect(need.low).toBeLessThan(need.high)
    expect(capacityFor(devices, 0, 0.1)).toBeNull()
  })
  it('drains from full to empty and never past either', () => {
    const h = { low: 5, base: 10, high: 12 }
    expect(chargeLeft(h, 0)).toEqual({ low: 1, base: 1, high: 1 })
    expect(chargeLeft(h, 5).base).toBe(0.5)
    expect(chargeLeft(h, 99)).toEqual({ low: 0, base: 0, high: 0 })
  })
  it('ranks what costs the most and what switching it off gains', () => {
    const each = whatEachCosts(devices, battery)
    expect(each.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 6)
    expect(each[0].share).toBeGreaterThanOrEqual(each[1].share)
    for (const x of each) expect(x.gain).toBeGreaterThan(0)
  })
})

describe('appliance pictures', () => {
  it('has a file for each, and asks for the label where no typical figure is honest', () => {
    for (const p of PICTURED) expect(existsSync(`public${picSrc(p.pic)}`), p.pic).toBe(true)
    for (const k of ['ac', 'cpap']) expect(PICTURED.find((p) => p.key === k)?.watts).toBeNull()
    for (const p of PICTURED) if (p.watts != null) expect(p.hours).toBeGreaterThan(0)
    expect(pictureFor('Deep freezer')).toBe('freezer')
    expect(pictureFor('Air fryer')).toBe('airfryer')
    expect(pictureFor('Thing')).toBeNull()
  })
})

describe('charging clock', () => {
  it('counts across midnight', () => {
    expect(parkedHours(20, 6)).toBe(10)
    expect(parkedHours(8, 17.5)).toBe(9.5)
    expect(parkedHours(6, 6)).toBe(24)
  })
  it('reads the dial and the time boxes the same way', () => {
    expect(hourAt(0, -1)).toBe(0)
    expect(hourAt(1, 0)).toBe(6)
    expect(hourAt(-1, 0)).toBe(18)
    for (const h of [0, 6.5, 23.5]) expect(fromTime(toTime(h))).toBe(h)
    expect(fromTime('')).toBeNull()
    expect(sayTime(24.02)).toBe('12 am')
    expect(sayTime(22.5)).toBe('10:30 pm')
  })
})

describe('bill history', () => {
  const b = (perDay: number, readingType = 'actual') => ({ perDay, readingType })
  it('only calls a real reading the best, and only with three bills', () => {
    expect(bestBill([b(9), b(8)])).toBeNull()
    expect(bestBill([b(9), b(5, 'estimated'), b(8)])?.perDay).toBe(8)
  })
  it('starts the reminder on the next such day', () => {
    expect(monthlyReminderIcs('2026-11-10', '2026-12-31')).toContain('DTSTART;VALUE=DATE:20270117')
    expect(monthlyReminderIcs('2026-11-10', '2026-12-05')).toContain('DTSTART;VALUE=DATE:20261217')
    expect(monthlyReminderIcs('2026-11-25', '2026-12-05')).toContain('RRULE:FREQ=MONTHLY')
  })
})

describe('tools page', () => {
  it('keeps the last four tools, newest first, and ignores other pages', () => {
    let l: string[] = []
    for (const p of ['/solar', '/garage', '/cart', '/solar', '/ev-costs', '/storm-ready', '/financing']) l = rememberTool(l, p)
    expect(l).toEqual(['/financing', '/storm-ready', '/ev-costs', '/solar'])
    expect(readRecent('["/solar","https://x.test"]')).toEqual(['/solar'])
    expect(readRecent('{bad')).toEqual([])
  })
  it('spots work left half done', () => {
    const store: Record<string, string> = { 'ke-storm-ready-backup-v1': JSON.stringify({ rows: [{ w: '100' }, { w: '' }], cap: '' }), 'ke-financing-v2': JSON.stringify({ price: '100', rate: '9' }) }
    expect(unfinished((k) => store[k] ?? null).map((x) => x.href)).toEqual(['/storm-ready#backup-runtime'])
    expect(unfinished(() => 'nonsense')).toEqual([])
  })
})

describe('my energy next step', () => {
  const blank = { property: null, bills: [], battery: null, solar: null, storm: { done: 0, total: 10 } }
  const bill = { periodStart: '2026-10-01', periodEnd: '2026-10-31', kwh: 300, days: 30, currentCharges: 18000, readingType: 'actual' as const }
  it('starts with a bill, then moves on, and never counts savings against you', () => {
    const a = buildDashboard(blank).metrics
    expect(progressOf(a)).toEqual({ known: 0, total: 7 })
    expect(nextStep(a)?.href).toBe('/bill-explainer')
    const c = buildDashboard({ ...blank, bills: [bill] }).metrics
    expect(progressOf(c).known).toBe(3)
    expect(nextStep(c)?.href).toBe('#quick-add')
  })
})
