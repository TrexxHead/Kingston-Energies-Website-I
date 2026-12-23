import { describe, it, expect } from 'vitest'
import { systemHealth, expectedForDay, type DailyReading } from '@/lib/energy/engine/health'
import { splitCsv, readProduction, parseDate } from '@/lib/solar/productionCsv'
import { sunRatios } from '@/lib/solar/dailySun'

// 1 kWp typical: 150 kWh/kWp in a 30-day month = 5 kWh/kWp/day; SD 6 → 4% spread.
const typical = { monthly: Array(12).fill(150), monthlySd: Array(12).fill(6), monthlyIrradiation: Array(12).fill(180) }
const days = (n: number, kwh: (i: number) => number, end = '2026-11-30'): DailyReading[] =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${end}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() - (n - 1 - i))
    return { date: d.toISOString().slice(0, 10), kwh: kwh(i) }
  })

describe('system health', () => {
  it('expected per day follows the month and ageing', () => {
    const e = expectedForDay('2026-11-15', 4, typical, 2)
    expect(e.kwh).toBeCloseTo(4 * 5 * 0.99, 6)
    expect(e.spread).toBeCloseTo(0.04, 6)
  })
  it('never diagnoses from a single day', () => {
    const r = systemHealth({ readings: [{ date: '2026-11-30', kwh: 3 }], kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('insufficient')
    expect(r.ok && r.value.deviationPct).toBeNull()
  })
  it('a healthy 90 days', () => {
    const r = systemHealth({ readings: days(90, () => 20), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('healthy')
    expect(r.ok && r.value.windows.map((w) => w.status)).toEqual(['within', 'within', 'within'])
    expect(r.ok && r.value.windows[1].pr).toBeCloseTo(600 / (4 * 180), 2)
  })
  it('a low last week with a normal month is a short dip', () => {
    const r = systemHealth({ readings: days(90, (i) => (i >= 83 ? 14 : 20)), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('short_dip')
    expect(r.ok && r.value.inspect).toBe('no')
  })
  it('low for 90 days is persistent and says inspect', () => {
    const r = systemHealth({ readings: days(90, () => 14), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('persistent_low')
    expect(r.ok && r.value.inspect).toBe('yes')
    expect(r.ok && Math.round(r.value.deviationPct!)).toBe(-30)
  })
  it('low with zero export and a full battery reads as curtailment', () => {
    const r = systemHealth({ readings: days(90, () => 14), kwp: 4, typical, zeroExport: true, batteryOftenFull: true })
    expect(r.ok && r.value.verdict).toBe('curtailed')
  })
  it('near-zero days are downtime, not low output', () => {
    const r = systemHealth({ readings: days(30, (i) => (i % 10 === 0 ? 0.1 : 20)), kwp: 4, typical })
    expect(r.ok && r.value.downtimeDays).toHaveLength(3)
    expect(r.ok && r.value.windows[1].status).toBe('within')
  })
  it('units mix-ups show as too high', () => {
    const r = systemHealth({ readings: days(30, () => 20000), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('high')
  })
})

describe('production CSV', () => {
  it('finds the PV column, reads Wh and day-first dates', () => {
    const t = splitCsv('Date;Consumption(Wh);PV Yield(Wh)\n01/12/2026;9000;18500\n02/12/2026;8000;17000\n13/12/2026;1;19000')
    const r = readProduction(t)
    expect(r.unit).toBe('Wh')
    expect(t.headers[r.kwhCol]).toBe('PV Yield(Wh)')
    expect(r.readings[0]).toEqual({ date: '2026-12-01', kwh: 18.5 })
    expect(r.readings[2].date).toBe('2026-12-13')
  })
  it('detects month-first and adds several rows a day', () => {
    const r = readProduction(splitCsv('Time,Solar kWh\n12/13/2026 10:00,2\n12/13/2026 11:00,3\n12/14/2026 10:00,4'))
    expect(r.readings).toEqual([{ date: '2026-12-13', kwh: 5 }, { date: '2026-12-14', kwh: 4 }])
    expect(r.warnings.join(' ')).toMatch(/several rows/)
  })
  it('flags running totals and converts them when asked', () => {
    const t = splitCsv('date,Total yield kWh\n2026-12-01,1000\n2026-12-02,1020\n2026-12-03,1041\n2026-12-04,1060\n2026-12-05,25000')
    expect(readProduction({ ...t, rows: t.rows.slice(0, 4) }).looksCumulative).toBe(false)
    const r = readProduction(t, { cumulative: true })
    expect(r.readings.slice(0, 3).map((x) => x.kwh)).toEqual([20, 21, 19])
  })
  it('month names and ISO', () => {
    expect(parseDate('5 Dec 2026')).toBe('2026-12-05')
    expect(parseDate('Dec 5, 2026')).toBe('2026-12-05')
    expect(parseDate('2026-02-30')).toBeNull()
  })
})

describe('seasonal vs persistent', () => {
  it('one low winter month after good months is not called seasonal', () => {
    const r = systemHealth({ readings: days(90, (i) => (i >= 60 ? 14 : 20)), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('recent_low')
    expect(r.ok && r.value.explanations.join(' ')).toMatch(/sun got lower/)
  })
  it('low only in Nov–Jan with good months before is seasonal', () => {
    const r = systemHealth({ readings: days(150, (i) => (i >= 60 ? 14 : 20), '2027-01-29'), kwp: 4, typical })
    expect(r.ok && r.value.verdict).toBe('seasonal_low')
  })
})

describe('health allowing for each day’s weather (NASA POWER)', () => {
  const cloudy = (n: number, ratio: number) => Object.fromEntries(days(n, () => 0).map((d) => [d.date, ratio]))
  it('a cloudy month that made what its sunlight allows is healthy, not low', () => {
    const readings = days(90, (i) => (i >= 60 ? 14 : 20))
    const plain = systemHealth({ readings, kwp: 4, typical })
    expect(plain.ok && plain.value.verdict).toBe('recent_low')
    const r = systemHealth({ readings, kwp: 4, typical, sun: cloudy(30, 0.7) })
    expect(r.ok && r.value.verdict).toBe('healthy')
    expect(r.ok && r.value.weatherDays).toBe(30)
  })
  it('a low week in full sun is not blamed on weather', () => {
    const r = systemHealth({ readings: days(90, (i) => (i >= 83 ? 14 : 20)), kwp: 4, typical, sun: cloudy(90, 1) })
    expect(r.ok && r.value.verdict).toBe('short_dip')
    expect(r.ok && r.value.headline).toMatch(/even allowing for the weather/)
    expect(r.ok && r.value.next).not.toMatch(/usually weather/)
  })
  it('reads NASA’s format, skipping missing days', () => {
    const wrap = (v: Record<string, number>) => ({ properties: { parameter: { ALLSKY_SFC_SW_DWN: v } } })
    const usual = wrap(Object.fromEntries(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].map((m) => [m, 4])))
    expect(sunRatios(wrap({ '20261216': 5, '20261217': 2, '20261218': -999 }), usual)).toEqual({ '2026-12-16': 1.25, '2026-12-17': 0.5 })
    expect(sunRatios({}, usual)).toBeNull()
  })
})
