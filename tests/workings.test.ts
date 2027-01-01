import { describe, it, expect } from 'vitest'
import { buildWorkings, jamaicaDate, readableDate, sourceLine, workingsText, workingsReliability } from '@/lib/energy/workings'
import { CALC_ENGINE_VERSION } from '@/lib/energy/engine/version'

describe('How this was worked out (audit §24.2)', () => {
  const on = new Date('2026-12-19T15:00:00Z')

  it('groups every figure by where it came from', () => {
    const w = buildWorkings({
      method: ['Step one', ''],
      inputs: [
        { label: 'Kilometres a week', value: '300 km', source: 'assumed' },
        { label: 'Petrol price', value: 'J$200 a litre', source: 'reference' },
        { label: 'EV energy use', value: '16 kWh per 100 km', source: 'entered' },
      ],
      on,
    })
    expect(w.method).toEqual(['Step one'])
    expect(w.entered.map((i) => i.label)).toEqual(['EV energy use'])
    expect(w.reference.map((i) => i.label)).toEqual(['Petrol price'])
    expect(w.assumed.map((i) => i.label)).toEqual(['Kilometres a week'])
  })

  it('keeps the last entry when a figure is listed twice', () => {
    const w = buildWorkings({ method: [], inputs: [{ label: 'Rate', value: '9%', source: 'assumed' }, { label: 'Rate', value: '11%', source: 'entered' }], on })
    expect(w.assumed).toEqual([])
    expect(w.entered).toEqual([{ label: 'Rate', value: '11%', source: 'entered' }])
  })

  it('drops empty sources and assumptions and removes duplicates', () => {
    const src = { name: 'Average pump prices', publisher: 'Petrojam', date: '2026-12-10' }
    const w = buildWorkings({ method: [], inputs: [], sources: [src, null, false, undefined, { ...src }, { name: ' ' }], assumptions: ['A', 'A', '', null, 'B'], on })
    expect(w.sources).toEqual([src])
    expect(w.assumptions).toEqual(['A', 'B'])
  })

  it('stamps the engine version and the Jamaica date', () => {
    const w = buildWorkings({ method: [], inputs: [], on })
    expect(w.version).toBe(CALC_ENGINE_VERSION)
    expect(w.workedOutOn).toBe('2026-12-19')
    expect(buildWorkings({ method: [], inputs: [], on, version: '1.0.0' }).version).toBe('1.0.0')
  })

  it('uses Jamaica time for the date, not UTC', () => {
    // 03:00 UTC on the 20th is still 22:00 on the 19th in Kingston (UTC−5, no daylight saving).
    expect(jamaicaDate(new Date('2026-12-20T03:00:00Z'))).toBe('2026-12-19')
    expect(jamaicaDate(new Date('2026-07-01T04:59:00Z'))).toBe('2026-06-30')
  })

  it('formats dates readably and leaves anything else as given', () => {
    expect(readableDate('2026-12-09')).toBe('9 Dec 2026')
    expect(readableDate('2026-03-01T10:00:00Z')).toBe('1 Mar 2026')
    expect(readableDate('next week')).toBe('next week')
    expect(readableDate('2026-13-01')).toBe('2026-13-01')
    expect(readableDate(undefined)).toBeUndefined()
  })

  it('describes a source with its publisher and dated word', () => {
    expect(sourceLine({ name: 'Residential tariff', publisher: 'OUR determination', date: '2026-06-01', dateLabel: 'in force from' })).toBe('Residential tariff — OUR determination — in force from 1 Jun 2026')
    expect(sourceLine({ name: 'Solar data', publisher: 'PVGIS © European Union' })).toBe('Solar data — PVGIS © European Union')
  })

  it('produces plain text for copying', () => {
    const w = buildWorkings({
      method: ['Petrol a year = km × L/100 km × price.'],
      inputs: [
        { label: 'Petrol price', value: 'J$200', source: 'reference' },
        { label: 'Share charged at home', source: 'assumed' },
      ],
      sources: [{ name: 'Pump prices', publisher: 'Petrojam', date: '2026-12-10', url: 'https://example.test/prices' }],
      assumptions: ['A year is 365.25 days.'],
      on,
    })
    const t = workingsText(w)
    expect(t).toContain('1. Petrol a year = km × L/100 km × price.')
    expect(t).toContain('- Petrol price: J$200 (published record)')
    expect(t).toContain('- Share charged at home (assumed)')
    expect(t).toContain('- Pump prices — Petrojam — read 10 Dec 2026 (https://example.test/prices)')
    expect(t).toContain('- A year is 365.25 days.')
    expect(t.trim().endsWith(`Calculator version ${CALC_ENGINE_VERSION}, worked out 19 Dec 2026.`)).toBe(true)
  })
})

describe('workingsReliability (audit P1.5)', () => {
  const w = buildWorkings({
    method: ['x'],
    inputs: [
      { label: 'Price', source: 'entered', value: '1' },
      { label: 'Term', source: 'assumed', value: '10 years' },
      { label: 'Rate rise to test', source: 'assumed', value: '2 points' },
    ],
  })
  it('reads the same inputs as the workings', () => {
    const r = workingsReliability(w)
    expect(r.level).toBe('rough')
    expect(r.assumed).toEqual(['Term', 'Rate rise to test'])
  })
  it('leaves out preferences and side tests', () => {
    const r = workingsReliability(w, 0, ['Rate rise to test'])
    expect(r.level).toBe('estimate')
    expect(r.headline).toContain('term')
  })
  it('warnings lower an all-entered result to an estimate', () => {
    const solid = buildWorkings({ method: ['x'], inputs: [{ label: 'Price', source: 'entered' }] })
    expect(workingsReliability(solid).level).toBe('solid')
    expect(workingsReliability(solid, 1).level).toBe('estimate')
  })
})
