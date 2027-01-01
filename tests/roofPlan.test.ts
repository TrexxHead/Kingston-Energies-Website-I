import { describe, expect, it } from 'vitest'
import { buildingAspects, choosePanels, chooseCells, defaultSpot, facingVector, likelyFacing, nearestAspect, roofUtilisation, shadedAt, sunAt, sunnyPlaces, toLocalMetres, toObstacle, type PlacedItem, type Pt } from '@/lib/energy/engine/roofLayout'
import { panelArt } from '@/app/solar/_components/panelArt'

const box = (l: number, w: number, deg = 0): Pt[] => {
  const a = (deg * Math.PI) / 180
  return ([[0, 0], [l, 0], [l, w], [0, w]] as Pt[]).map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])
}
const inside = (p: Pt, poly: Pt[]) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-6 })
const K = (6_371_008.8 * Math.PI) / 180
const ringOf = (p: Pt[]): [number, number][] => p.map(([x, y]) => [-76.79 + x / (K * Math.cos((18 * Math.PI) / 180)), 18 + y / K])
const layout = (o: Partial<Parameters<typeof roofUtilisation>[0]> & { deg?: number }) => {
  const r = roofUtilisation({ sections: [o.deg == null ? { lengthM: 12, widthM: 9, pitchDeg: 20 } : { ring: ringOf(box(12, 9, o.deg)), pitchDeg: 20 }], roofType: 'flat', latDeg: 18, equipment: [], ...o })
  if (!r.ok) throw new Error(r.message)
  return r.value
}

describe('which way the roof faces', () => {
  it('takes directions from the building, nearest south first', () => {
    const a = buildingAspects(box(12, 8, 12))
    expect(a).toHaveLength(4)
    expect(Math.abs(a[0])).toBeCloseTo(12, 1)
  })
  it('guesses the slope across the longer side, on the sunnier half', () => {
    expect(Math.abs(likelyFacing(box(14, 7)))).toBeLessThan(1)
    expect(Math.abs(Math.abs(likelyFacing(box(7, 14))) - 90)).toBeLessThan(1)
  })
  it('snaps a compass pick to a real side', () => {
    expect(nearestAspect(box(12, 8, 0), 70)).toBeCloseTo(90, 3)
  })
})

describe('panels on the roof', () => {
  for (const deg of [0, 17, 40]) {
    it(`keeps every panel inside a building turned ${deg}°`, () => {
      const v = layout({ deg })
      expect(v.modules).toBeGreaterThan(10)
      const s = v.plan[0]
      for (const c of s.cells) for (const p of c.corners) expect(inside(p, s.poly)).toBe(true)
    })
  }
  it('uses only the sunny side of a sloped roof, and fewer rows fit than on a flat one', () => {
    const v = layout({ roofType: 'zinc' })
    const s = v.plan[0]
    const f = facingVector(s.aspectDeg)
    for (const c of s.cells) for (const p of c.corners) expect(p[0] * f[0] + p[1] * f[1]).toBeGreaterThanOrEqual(s.ridgeAt! - 1e-6)
    expect(v.modules).toBeLessThan(layout({}).modules)
  })
  it('keeps clear of a tank wherever it stands, and moving it to the edge frees space', () => {
    const at = (x: number, y: number) => layout({ placed: [{ kind: 'water_tank', section: 0, x, y } as PlacedItem] })
    const mid = at(6, 4.5)
    const o = mid.plan[0].obstacles[0]
    for (const c of mid.plan[0].cells) {
      const cx = c.corners.reduce((a, p) => a + p[0], 0) / 4
      const cy = c.corners.reduce((a, p) => a + p[1], 0) / 4
      expect(Math.hypot(cx - o.x, cy - o.y)).toBeGreaterThan(o.lengthM / 2 + 0.5)
    }
    expect(at(1, 8).modules).toBeGreaterThanOrEqual(mid.modules)
    expect(layout({}).modules).toBeGreaterThan(mid.modules)
  })
  it('new items start on the roof without touching each other', () => {
    const poly = toLocalMetres(ringOf(box(12, 9))).pts
    const tank = toObstacle({ kind: 'water_tank', section: 0, x: 0, y: 0 } as PlacedItem)
    const a = defaultSpot(poly, 0, [], tank)
    const b = defaultSpot(poly, 0, [{ ...tank, x: a[0], y: a[1] }], tank)
    expect(inside(a, poly) && inside(b, poly)).toBe(true)
    expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))).toBeGreaterThanOrEqual(tank.lengthM)
  })
  it('uses the sunny places on every face before any shady one', () => {
    const v = layout({ sections: [{ lengthM: 12, widthM: 9, pitchDeg: 20 }, { lengthM: 12, widthM: 9, pitchDeg: 20 }] })
    // The first part is all in shade; the second is clear.
    const plan = v.plan.map((s, i) => ({ ...s, cells: s.cells.map((c) => ({ ...c, shade: i === 0 ? 0.9 : 0 })) }))
    const fits = plan[1].cells.length
    expect(sunnyPlaces(plan)).toBe(fits)
    expect(choosePanels(plan, fits).every((c) => c.section === 1)).toBe(true)
    expect(choosePanels(plan, fits + 2).filter((c) => c.section === 0)).toHaveLength(2)
    expect(choosePanels(plan, Infinity)).toHaveLength(fits + plan[0].cells.length)
  })
  it('fewer panels make one block, and the map drawing matches the count', () => {
    const v = layout({ deg: 0 })
    expect(chooseCells(v.plan[0].cells, 6)).toHaveLength(6)
    const chosen = choosePanels(v.plan, 6)
    expect(new Set(chosen.map((c) => c.cell.row)).size).toBeLessThanOrEqual(2)
    const art = panelArt(v.plan, chosen)
    expect(art.panels).toHaveLength(6)
    expect(art.panels[0][0][1]).toBeCloseTo(18, 2)
  })
})

describe('sun and shade', () => {
  it('stands where it should over Kingston', () => {
    // Noon elevation = 90 − |latitude − declination|: about 48.6° in late December, about 84.6° (to the north) in June.
    expect(sunAt(18, 355, 12).elevationDeg).toBeCloseTo(48.6, 0)
    expect(sunAt(18, 172, 12).elevationDeg).toBeCloseTo(84.6, 0)
    expect(sunAt(18, 355, 12).vec[1]).toBeLessThan(0)
    expect(sunAt(18, 172, 12).vec[1]).toBeGreaterThan(0)
    expect(sunAt(18, 80, 8).vec[0]).toBeGreaterThan(0)
  })
  it('a tank to the south shades panels at noon in December; one to the north doesn’t', () => {
    const cells = layout({}).plan[0]
    const chosen = cells.cells.map((cell) => ({ section: 0, cell }))
    const y = (f: (...v: number[]) => number) => f(...cells.cells.flatMap((c) => c.corners.map((p) => p[1])))
    const tank = (yy: number) => ({ ...toObstacle({ kind: 'water_tank', section: 0, x: 6, y: yy } as PlacedItem) })
    const south = [{ ...cells, obstacles: [tank(y(Math.min) - 0.9)] }]
    const north = [{ ...cells, obstacles: [tank(y(Math.max) + 0.9)] }]
    expect(shadedAt(south, chosen, 18, 355, 12)).toBeGreaterThan(0)
    expect(shadedAt(north, chosen, 18, 355, 12)).toBe(0)
  })
})
