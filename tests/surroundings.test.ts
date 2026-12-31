import { describe, expect, it } from 'vitest'
import { choosePanels, fromLocalMetres, polygonArea, roofUtilisation, shadedAt, toLocalMetres, type Pt, type RoofSection } from '@/lib/energy/engine/roofLayout'
import { applyShade, behindHill, buildingStretch, crown, groundFrom, neighboursOf, splitBuilding, sunHours, sunKept } from '@/lib/energy/engine/surroundings'

const O = { lng: -76.79, lat: 18 }
const rect = (x: number, y: number, l: number, w: number): [number, number][] => ([[x, y], [x + l, y], [x + l, y + w], [x, y + w], [x, y]] as Pt[]).map((p) => fromLocalMetres(p, O))
const area = (r: [number, number][]) => polygonArea(toLocalMetres(r).pts)
const plan = (sections: RoofSection[], o: Partial<Parameters<typeof roofUtilisation>[0]> = {}) => {
  const r = roofUtilisation({ sections, roofType: 'flat', latDeg: 18, equipment: [], ...o })
  if (!r.ok) throw new Error(r.message)
  return r.value
}
const lost = (v: ReturnType<typeof plan>, horizon?: number[]) => { const k = sunKept(v.plan, choosePanels(v.plan, Infinity), 18, horizon); return 1 - k.reduce((a, b) => a + b, 0) / 12 }

describe('attached homes', () => {
  it('cuts a row into equal homes that add up to the building', () => {
    const row = rect(0, 0, 40, 9)
    const homes = splitBuilding(row, 5)
    expect(homes).toHaveLength(5)
    for (const h of homes) expect(area(h)).toBeCloseTo(72, 0)
    // First is the westernmost.
    expect(homes[0][0][0]).toBeLessThan(homes[4][0][0])
    expect(buildingStretch(row)).toBeCloseTo(40 / 9, 1)
  })
  it('the other homes come back as joined neighbours, without counting your own building', () => {
    const row = rect(0, 0, 40, 9)
    const homes = splitBuilding(row, 5)
    const n = neighboursOf([homes[2]], [...homes.filter((_, i) => i !== 2), row, rect(0, 14, 10, 8)])
    expect(n.filter((x) => x.attached).map((x) => x.side).sort()).toEqual(['east', 'west'])
    expect(n.some((x) => area(x.ring) > 300)).toBe(false)
    expect(n.find((x) => Math.abs(x.distanceM - 5) < 7 && x.side.startsWith('north'))).toBeTruthy()
  })
})

describe('roofs of any layout', () => {
  it('four slopes hold fewer panels on one face than two slopes, and using every slope adds more', () => {
    const at = (shape: 'one' | 'two' | 'four', allSlopes = false) => plan([{ ring: rect(0, 0, 14, 10), roofType: 'zinc', shape, allSlopes, aspectDeg: 0, pitchDeg: 20 }])
    expect(at('four').modules).toBeLessThan(at('two').modules)
    expect(at('two').modules).toBeLessThan(at('one').modules)
    expect(at('two', true).modules).toBe(at('two').modules * 2)
    const hip = at('four', true)
    expect(hip.plan).toHaveLength(4)
    expect(hip.plan[0].slopes.reduce((a, s) => a + polygonArea(s.poly), 0)).toBeCloseTo(140, 0)
    expect(hip.plan.filter((p) => p.first)).toHaveLength(1)
  })
  it('centres each row on a tapering face, every panel inside it and none overlapping', () => {
    const v = plan([{ ring: rect(0, 0, 14, 12), roofType: 'zinc', shape: 'four', aspectDeg: 0, pitchDeg: 20 }])
    const rows = new Map<number, number[]>()
    for (const c of v.plan[0].cells) rows.set(c.row, [...(rows.get(c.row) ?? []), (c.corners[0][0] + c.corners[2][0]) / 2])
    expect(rows.size).toBeGreaterThan(1)
    for (const xs of rows.values()) expect(Math.abs(xs.reduce((a, b) => a + b, 0) / xs.length)).toBeLessThan(0.3)
    expect(new Set(v.plan[0].cells.map((c) => `${c.row}/${c.col}`)).size).toBe(v.plan[0].cells.length)
  })
  it('mixes a concrete part with a zinc part', () => {
    const v = plan([{ ring: rect(0, 0, 10, 8) }, { ring: rect(10, 0, 6, 8), roofType: 'zinc', shape: 'one', pitchDeg: 15 }])
    expect(v.plan.map((p) => p.tiltDeg)).toEqual([10, 15])
  })
  it('an upper floor to the south shades the lower roof, not the other way round', () => {
    const v = plan([{ ring: rect(0, 0, 10, 8) }, { ring: rect(0, -6, 10, 6), levelM: 3 }])
    expect(v.plan[0].blockers).toHaveLength(1)
    expect(v.plan[1].blockers).toHaveLength(0)
    expect(shadedAt(v.plan, choosePanels(v.plan, Infinity), 18, 355, 12)).toBeGreaterThan(0)
  })
})

describe('shade from round the roof', () => {
  const roof: RoofSection[] = [{ ring: rect(0, 0, 10, 8) }]
  it('nothing marked, nothing lost', () => expect(lost(plan(roof))).toBe(0))
  it('a taller building to the south costs more than the same one to the north, and distance helps', () => {
    const block = (y: number) => lost(plan(roof, { around: [{ ring: rect(0, y, 10, 8), aboveM: 6 }] }))
    expect(block(-9)).toBeGreaterThan(block(9))
    expect(block(-9)).toBeGreaterThan(block(-20))
    expect(block(-9)).toBeGreaterThan(0.03)
  })
  it('a building level with the roof takes nothing', () => expect(lost(plan(roof, { around: [{ ring: rect(0, -9, 10, 8), aboveM: 0 }] }))).toBe(0))
  it('a tree to the west shades the afternoon only', () => {
    const v = plan(roof, { around: [{ ring: crown({ ...O, lng: fromLocalMetres([-4, 4], O)[0], lat: fromLocalMetres([-4, 4], O)[1] }, 2.5), aboveM: 5 }] })
    const all = choosePanels(v.plan, Infinity)
    expect(shadedAt(v.plan, all, 18, 80, 16)).toBeGreaterThan(0)
    expect(shadedAt(v.plan, all, 18, 80, 9)).toBe(0)
  })
  it('scales months, year and spread together', () => {
    const y = { annual: 1200, annualSd: 60, monthly: Array(12).fill(100), tiltDeg: 10, aspectDeg: 0, lossPct: 14, source: 'x' }
    const s = applyShade(y, Array(12).fill(0.9))
    expect([s.annual, s.annualSd, s.monthly[0]]).toEqual([expect.closeTo(1080), expect.closeTo(54), expect.closeTo(90)])
  })
})

describe('hills', () => {
  it('reads slope and downhill side, with an open skyline on a plain slope down', () => {
    const g = groundFrom((_, n) => 300 + Math.max(-300, 0.2 * n))!
    expect(g.downhill).toBe('south')
    expect(g.slopeDeg).toBeCloseTo(11.3, 0)
    expect(g.horizon[18]).toBe(0)
    expect(g.horizon[0]).toBeGreaterThan(9)
  })
  it('a ridge to the east delays sunrise and trims the year', () => {
    const g = groundFrom((e) => (e > 800 && e < 1500 ? 350 : 50))!
    const h = sunHours(18, 355, g.horizon)!
    expect(h.from - h.openFrom).toBeGreaterThan(0.8)
    expect(h.to - h.openTo).toBeCloseTo(0, 1)
    expect(behindHill([Math.cos(0.1), 0, Math.sin(0.1)], g.horizon)).toBe(true)
    expect(lost(plan([{ ring: rect(0, 0, 10, 8) }]), g.horizon)).toBeGreaterThan(0.005)
  })
  it('level ground has no downhill, and missing terrain says nothing', () => {
    expect(groundFrom(() => 20)!.downhill).toBeNull()
    expect(groundFrom(() => null)).toBeNull()
  })
})
