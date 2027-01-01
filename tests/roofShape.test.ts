import { describe, expect, it } from 'vitest'
import { boxAround, closeRing, crossesItself, metresApart, openRing, partAt, splitRing, squareUp, step, type LngLat } from '@/lib/energy/engine/roofShape'
import { cellAt, cellKey, choosePanels, fitPanels, moduleSides, PANEL_SIZES, panelsByKey, polygonArea, roofUtilisation, startModules, toLocalMetres, type Pt } from '@/lib/energy/engine/roofLayout'

const AT: LngLat = [-76.8, 18]
const area = (r: LngLat[]) => polygonArea(toLocalMetres(r).pts)

describe('changing an outline by hand', () => {
  it('opens and closes rings, and measures in metres', () => {
    const b = boxAround(AT, 10, 8)
    expect(area(b)).toBeCloseTo(80, 1)
    expect(openRing(closeRing(b))).toEqual(b)
    expect(metresApart(AT, step(AT, 3, 4))).toBeCloseTo(5, 3)
  })
  it('splits a roof in two without losing any of it', () => {
    const b = boxAround(AT, 10, 8)
    const two = splitRing(b, step(AT, -1, -9), step(AT, -1, 9))!
    expect(two.map((r) => Math.round(area(r))).sort()).toEqual([32, 48])
    expect(two.every((r) => r.length === 4)).toBe(true)
    expect(splitRing(b, step(AT, 20, -9), step(AT, 20, 9))).toBeNull()
  })
  it('straightens a shaky box but leaves a real angle alone', () => {
    const b = boxAround(AT, 10, 8)
    const shaky = b.map((p, i) => step(p, i % 2 ? 0.4 : -0.3, i > 1 ? 0.3 : 0))
    const s = toLocalMetres(squareUp(shaky)!).pts
    for (let i = 0; i < 4; i++) {
      const [a, c, d] = [s[i], s[(i + 1) % 4], s[(i + 2) % 4]]
      expect((c[0] - a[0]) * (d[0] - c[0]) + (c[1] - a[1]) * (d[1] - c[1])).toBeCloseTo(0, 6)
    }
    expect(squareUp([step(AT, 0, 0), step(AT, 10, 0), step(AT, 5, 9), step(AT, 1, 8)])).toBeNull()
  })
  it('notices a corner dragged across another side', () => {
    const [a, b, c, d] = boxAround(AT)
    expect(crossesItself([a, b, c, d])).toBe(false)
    expect(crossesItself([a, c, b, d])).toBe(true)
  })
  it('finds the part on top', () => {
    expect(partAt([boxAround(AT, 20, 20), boxAround(AT, 4, 4)], AT)).toBe(1)
    expect(partAt([boxAround(AT, 20, 20)], step(AT, 30, 0))).toBe(-1)
  })
})

describe('a layout someone could build', () => {
  const rect = (l: number, w: number): Pt[] => [[0, 0], [l, 0], [l, w], [0, w]]
  it('leaves paths through a big roof', () => {
    const lay = fitPanels(rect(30, 16), { moduleAreaM2: 1.95, setbackM: 0.6, rackTiltDeg: 0, latDeg: 18, aspectDeg: 0 })
    const xs = lay.panels.flatMap((p) => p.map((q) => q[0]))
    // Along a line across the roof there are gaps of a path's width.
    const starts = [...new Set(lay.panels.map((p) => +Math.min(...p.map((q) => q[0])).toFixed(2)))].sort((a, b) => a - b)
    const ends = [...new Set(lay.panels.map((p) => +Math.max(...p.map((q) => q[0])).toFixed(2)))].sort((a, b) => a - b)
    expect(starts.some((s, i) => i > 0 && s - ends[i - 1] >= 0.89)).toBe(true)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0.6 - 1e-6)
    expect(lay.count * 1.95).toBeLessThan(30 * 16 * 0.8)
  })
  it('uses the real sides of each panel size, and bigger panels fit fewer times', () => {
    const count = PANEL_SIZES.map((p) => {
      const m2 = p.longM * p.shortM
      expect(moduleSides(m2, p.longM).shortM).toBeCloseTo(p.shortM, 6)
      return fitPanels(rect(12, 8), { moduleAreaM2: m2, moduleLongM: p.longM, setbackM: 0.6, rackTiltDeg: 0, latDeg: 18, aspectDeg: 0 }).count
    })
    expect(count[0]).toBeGreaterThan(count[2])
    expect(count[2]).toBeGreaterThan(count[4])
  })
  it('starts small without a bill', () => {
    expect(startModules(200, 430)).toBe(12)
    expect(startModules(200, 720)).toBe(7)
    expect(startModules(10, 430)).toBe(6)
    expect(startModules(1, 430)).toBe(1)
  })
  const main = boxAround(AT, 14, 10)
  const porch = boxAround(step(AT, 5, 0), 8, 6)
  it('puts no panels under a part on top, or on a part left clear', () => {
    const run = (extra: object) => {
      const r = roofUtilisation({ sections: [{ ring: closeRing(main) }, { ring: closeRing(porch), ...extra }], roofType: 'flat', latDeg: 18, equipment: [] })
      if (!r.ok) throw new Error('refused')
      return r.value
    }
    const v = run({ noPanels: true })
    expect(v.plan[1].cells).toHaveLength(0)
    expect(v.plan[0].cells.length).toBeGreaterThan(5)
    const under = v.plan[0].cells.flatMap((c) => c.corners).filter((c) => c[0] > 1 && c[0] < 9 && Math.abs(c[1]) < 3)
    expect(under).toHaveLength(0)
    // A lower part goes under the main roof instead.
    expect(run({ levelM: -3 }).plan[0].cells.length).toBeGreaterThan(v.plan[0].cells.length)
  })
  it('keeps the panels a visitor picked, by place', () => {
    const r = roofUtilisation({ sections: [{ ring: closeRing(main) }], roofType: 'flat', latDeg: 18, equipment: [] })
    if (!r.ok) throw new Error('refused')
    const plan = r.value.plan
    const keys = choosePanels(plan, 6).map((c) => cellKey(c.section, c.cell))
    expect(panelsByKey(plan, keys)).toHaveLength(6)
    expect(panelsByKey(plan, [...keys, '0/99/99'].slice(1))).toHaveLength(5)
    const c = plan[0].cells[0]
    const mid = step(AT, (c.corners[0][0] + c.corners[2][0]) / 2, (c.corners[0][1] + c.corners[2][1]) / 2)
    expect(cellKey(0, cellAt(plan, mid)!.cell)).toBe(cellKey(0, c))
    expect(cellAt(plan, step(AT, 40, 0))).toBeNull()
  })
})
