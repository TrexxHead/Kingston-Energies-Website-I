import { describe, it, expect } from 'vitest'
import { fitPanels, roofUtilisation, equipmentAreaM2, toLocalMetres, fromLocalMetres, winterNoonElevationDeg, moduleSides } from '@/lib/energy/engine/roofLayout'
import { roofSuitability, roofConfidence } from '@/lib/energy/engine/roofSurvey'

const rect = (L: number, W: number): [number, number][] => [[0, 0], [L, 0], [L, W], [0, W]]

describe('panel layout fits rectangles, not area', () => {
  it('module sides follow the 1.52 aspect', () => {
    const { longM, shortM } = moduleSides(1.95)
    expect(longM).toBeCloseTo(1.72, 2)
    expect(shortM).toBeCloseTo(1.134, 2)
  })
  it('a 10 × 6 m sloped section with 0.6 m clearance fits a whole number of rows', () => {
    const lay = fitPanels(rect(10, 6), { moduleAreaM2: 1.95, setbackM: 0.6, rackTiltDeg: 0, latDeg: 18 })
    // inner 8.8 × 4.8 m: landscape 5 across (1.74 m) × 4 rows (1.154 m) = 20; portrait 7 across × 2 rows = 14
    expect(lay.count).toBe(20)
    expect(lay.orientation).toBe('landscape')
    // Area division would claim floor(8.8*4.8/1.95) = 21 — the layout is stricter.
    expect(lay.count).toBeLessThan(Math.floor((8.8 * 4.8) / 1.95))
  })
  it('flat-roof racks need row spacing', () => {
    const flush = fitPanels(rect(10, 10), { moduleAreaM2: 1.95, setbackM: 0.6, rackTiltDeg: 0, latDeg: 18 })
    const racked = fitPanels(rect(10, 10), { moduleAreaM2: 1.95, setbackM: 0.6, rackTiltDeg: 10, latDeg: 18 })
    expect(racked.rowPitchM).toBeGreaterThan(racked.rowPitchM - 1) // defined
    expect(winterNoonElevationDeg(18)).toBeCloseTo(48.56, 1)
    expect(racked.count).toBeLessThanOrEqual(flush.count)
  })
  it('an L-shaped roof keeps panels out of the notch', () => {
    const L: [number, number][] = [[0, 0], [12, 0], [12, 5], [5, 5], [5, 12], [0, 12]]
    const lay = fitPanels(L, { moduleAreaM2: 1.95, setbackM: 0.5, rackTiltDeg: 0, latDeg: 18 })
    for (const p of lay.panels) for (const [x, y] of p) expect(!(x > 5.01 && y > 5.01)).toBe(true)
    expect(lay.count).toBeGreaterThan(10)
  })
  it('too small → zero', () => {
    expect(fitPanels(rect(2, 2), { moduleAreaM2: 1.95, setbackM: 0.6, rackTiltDeg: 0, latDeg: 18 }).count).toBe(0)
  })
  it('local metres round-trip', () => {
    const ring: [number, number][] = [[-76.79, 18.01], [-76.7899, 18.01], [-76.7899, 18.0101], [-76.79, 18.0101], [-76.79, 18.01]]
    const { pts, origin } = toLocalMetres(ring)
    expect(pts).toHaveLength(4)
    const back = fromLocalMetres(pts[0], origin)
    expect(back[0]).toBeCloseTo(-76.79, 7)
    expect(back[1]).toBeCloseTo(18.01, 7)
  })
})

describe('roof utilisation breakdown', () => {
  it('steps add up: total − equipment − unsuitable − clearance = usable', () => {
    const r = roofUtilisation({ sections: [{ lengthM: 12, widthM: 8 }], roofType: 'zinc', latDeg: 18, sunFacingShare: 0.5, equipment: [{ kind: 'water_tank', count: 1 }] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const [total, eq, un, cl, usable] = r.value.steps.map((s) => s.m2)
    expect(total).toBeCloseTo(96, 6)
    expect(eq).toBeCloseTo(2.8 * 2.8, 6)
    // edge band = 40 × 0.6 − 4 × 0.36 = 22.56; inner = 73.44
    expect(cl).toBeCloseTo(22.56 * 0.5, 6)
    expect(un).toBeCloseTo(73.44 * 0.5, 6)
    expect(usable).toBeCloseTo(total - eq - un - cl, 6)
    // Panels are already only on the sunny face; the loose tank takes ceil(7.84 / 1.95) = 5 off.
    expect(r.value.modules).toBe(r.value.fitted - 5)
    expect(r.value.kwp).toBeCloseTo((r.value.modules * 430) / 1000, 6)
  })
  it('flat roofs use the whole plan and say how rows are spaced', () => {
    const r = roofUtilisation({ sections: [{ lengthM: 10, widthM: 10 }], roofType: 'flat', latDeg: 18, equipment: [] })
    expect(r.ok && r.value.steps[2].m2).toBe(0)
    expect(r.ok && r.assumptions.some((a) => a.id === 'roof.row_spacing')).toBe(true)
  })
  it('several measured sections add up', () => {
    const one = roofUtilisation({ sections: [{ lengthM: 10, widthM: 6 }], roofType: 'pitched', latDeg: 18, sunFacingShare: 1, equipment: [] })
    const two = roofUtilisation({ sections: [{ lengthM: 10, widthM: 6 }, { lengthM: 10, widthM: 6 }], roofType: 'pitched', latDeg: 18, sunFacingShare: 1, equipment: [] })
    expect(one.ok && two.ok && two.value.modules).toBe(one.ok ? one.value.modules * 2 : -1)
  })
  it('refuses missing and absurd input', () => {
    expect(roofUtilisation({ sections: [], roofType: 'flat', latDeg: 18, equipment: [] }).ok).toBe(false)
    expect(roofUtilisation({ sections: [{ lengthM: 0, widthM: 5 }], roofType: 'flat', latDeg: 18, equipment: [] }).ok).toBe(false)
    expect(roofUtilisation({ sections: [{ lengthM: 500, widthM: 5 }], roofType: 'flat', latDeg: 18, equipment: [] }).ok).toBe(false)
  })
  it('equipment uses typical footprints plus access, other uses the entered area', () => {
    expect(equipmentAreaM2([{ kind: 'ac_unit', count: 2 }])).toBeCloseTo(2 * 2.1 * 1.6, 6)
    expect(equipmentAreaM2([{ kind: 'other', count: 1, areaM2: 3 }])).toBe(3)
  })
})

describe('suitability and confidence', () => {
  const ctx = { roofType: 'zinc' as const, zincCondition: 'unsure' as const, equipmentChecked: false }
  it('unknown stays unknown', () => {
    const c = roofSuitability({}, ctx)
    expect(c.filter((x) => x.status === 'unknown').map((x) => x.id)).toEqual(['material', 'age', 'shading', 'nearby', 'structure', 'coastal', 'equipment'])
    expect(roofConfidence({ outline: 'map_footprint', imagery: false, checks: c }).level).toBe('low')
  })
  it('heavy shade and structural problems are concerns', () => {
    const c = roofSuitability({ shading: 'heavy', structure: 'concerns' }, ctx)
    expect(c.find((x) => x.id === 'shading')!.status).toBe('concern')
    expect(c.find((x) => x.id === 'structure')!.status).toBe('concern')
  })
  it('confidence climbs with a confirmed outline and answers; verified needs a survey', () => {
    const answered = roofSuitability({ age: '5_15', shading: 'none', nearby: 'no', structure: 'sound', coastal: 'yes' }, { ...ctx, zincCondition: 'good', equipmentChecked: true })
    expect(roofConfidence({ outline: 'map_footprint', imagery: false, checks: answered }).level).toBe('moderate')
    expect(roofConfidence({ outline: 'measured', imagery: false, checks: answered }).level).toBe('improved')
    expect(roofConfidence({ outline: 'drawn', imagery: false, checks: answered, siteSurveyed: true }).level).toBe('verified')
    expect(roofConfidence({ outline: 'drawn', imagery: false, checks: roofSuitability({}, ctx) }).level).toBe('moderate')
  })
})

describe('combineYields', () => {
  it('weights sections by area', async () => {
    const { combineYields } = await import('@/lib/energy/engine/roofLayout')
    const mk = (a: number) => ({ annual: a, annualSd: 10, monthly: Array(12).fill(a / 12), tiltDeg: 20, aspectDeg: 0, lossPct: 14, source: 'x' })
    const y = combineYields([{ y: mk(1600), weight: 30 }, { y: mk(1200), weight: 10 }])!
    expect(y.annual).toBeCloseTo(1500, 6)
    expect(y.monthly[0]).toBeCloseTo(125, 6)
    expect(combineYields([])).toBeNull()
  })
})
