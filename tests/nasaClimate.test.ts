import { afterEach, describe, expect, it, vi } from 'vitest'
import { panelDay } from '@/lib/energy/engine/panelSun'
import { parseNasaClimate, NASA_CLIMATE_ATTRIBUTION } from '@/lib/solar/nasaClimate'
import { PVGIS_ATTRIBUTION } from '@/lib/solar/pvgis'
import { GET } from '@/app/api/solar/yield/route'
import fixture from './fixtures/nasa-climate-kingston.json'

// NASA POWER's own answer for Kingston, saved 24 Dec 2026.
const p = fixture.properties.parameter as Record<string, Record<string, number>>
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const Q = { lat: 18.01, lng: -76.79, tiltDeg: 15, aspectDeg: 0, lossPct: 14 }

describe('sunlight turned onto a panel', () => {
  it.each([['LAT_MINUS15', 3.01], ['LATITUDE', 18.01], ['LAT_PLUS15', 33.01]])('agrees with NASA’s own tilted figure (%s) within 3% every month', (key, tilt) => {
    MONTHS.forEach((m, i) => {
      const flat = p.ALLSKY_SFC_SW_DWN[m]
      const ours = panelDay(i, 18.01, tilt, 0, flat, p.ALLSKY_SFC_SW_DIFF[m], p.T2M[m]).sun / flat
      const theirs = p[`SI_TILTED_AVG_${key}`][m] / p.SI_TILTED_AVG_HORIZONTAL[m]
      expect(Math.abs(ours / theirs - 1)).toBeLessThan(0.03)
    })
  })
})

describe('NASA backup yield', () => {
  const at = (o: Partial<typeof Q>) => parseNasaClimate(fixture, { ...Q, ...o })!
  it('gives a plausible Kingston year, best facing south, and no invented spread', () => {
    const y = at({})
    expect(y.annual).toBeGreaterThan(1400)
    expect(y.annual).toBeLessThan(1550)
    expect(y.monthly.reduce((a, b) => a + b, 0)).toBeCloseTo(y.annual, 6)
    expect(y.annual).toBeGreaterThan(at({ aspectDeg: 180 }).annual)
    expect(at({ aspectDeg: 90 }).annual).toBeCloseTo(at({ aspectDeg: -90 }).annual, 3)
    expect(y.annualSd).toBeNull()
    expect(y.monthlySd).toBeUndefined()
  })
  it('applies the losses asked for', () => expect(at({ lossPct: 0 }).annual * 0.8).toBeCloseTo(at({ lossPct: 20 }).annual, 6))
  it('refuses missing or flagged months', () => {
    expect(parseNasaClimate({}, Q)).toBeNull()
    const bad = structuredClone(fixture) as typeof fixture
    ;(bad.properties.parameter as Record<string, Record<string, number>>).ALLSKY_SFC_SW_DWN.MAR = -999
    expect(parseNasaClimate(bad, Q)).toBeNull()
  })
})

describe('/api/solar/yield', () => {
  afterEach(() => vi.unstubAllGlobals())
  const call = async (pvgis: () => Response, nasa: () => Response) => {
    const f = vi.fn(async (u: string, _o?: RequestInit) => (String(u).includes('larc.nasa.gov') ? nasa() : pvgis()))
    vi.stubGlobal('fetch', f)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await GET(new Request(`http://x/api/solar/yield?lat=18.01&lng=-76.79&tilt=15&aspect=0&n=${Math.random()}`))
    return { status: res.status, body: await res.json(), f }
  }
  const pvgisOk = () => Response.json({ outputs: { totals: { fixed: { E_y: 1300, SD_y: 50 } }, monthly: { fixed: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, E_m: 100 + i, SD_m: 5, 'H(i)_m': 150 })) } } })
  const notice = () => new Response(null, { status: 302, headers: { Location: 'https://example.test/notice' } })
  const down = () => new Response('', { status: 500 })

  it('uses PVGIS when it answers', async () => {
    const r = await call(pvgisOk, down)
    expect(r.status).toBe(200)
    expect(r.body.attribution).toBe(PVGIS_ATTRIBUTION)
    expect(r.f).toHaveBeenCalledTimes(1)
  })
  it('uses NASA, and says so, when PVGIS redirects to its notice page', async () => {
    const r = await call(notice, () => Response.json(fixture))
    expect(r.f.mock.calls[0][1]?.redirect).toBe('manual')
    expect(r.status).toBe(200)
    expect(r.body.attribution).toBe(NASA_CLIMATE_ATTRIBUTION)
  })
  it('gives no number when both are down', async () => {
    const r = await call(down, down)
    expect(r.status).toBe(503)
    expect(r.body.yield).toBeUndefined()
  })
})
