import type { SpecificYield } from './solar'
import { buildingAspects, clipHalf, distToEdges, extent, facingVector, fromLocalMetres, inside, panelShaded, sunAt, toLocalMetres, type PanelCell, type PlanSection, type Pt } from './roofLayout'

/**
 * What stands round a roof: attached homes, neighbours, trees and hills.
 * Outlines and ground heights come from the map; building and tree heights
 * are not in any map we have, so they only count once the visitor gives them.
 */

type LngLat = [number, number]
const RAD = Math.PI / 180
const EARTH = 6_371_008.8

// ── Attached homes ────────────────────────────────────────────────────────
/** Cut a building into `n` equal homes along its longer side, west to east (or south to north). */
export function splitBuilding(ring: LngLat[], n: number): LngLat[][] {
  const { pts, origin } = toLocalMetres(ring)
  if (n < 2 || pts.length < 3) return [ring]
  const v = facingVector(buildingAspects(pts)[0])
  const u: Pt = [-v[1], v[0]]
  const span = (d: Pt) => { const [a, b] = extent(pts, d); return b - a }
  let d = span(u) >= span(v) ? u : v
  if (Math.abs(d[0]) >= Math.abs(d[1]) ? d[0] < 0 : d[1] < 0) d = [-d[0], -d[1]]
  const [lo, hi] = extent(pts, d)
  const step = (hi - lo) / n
  return Array.from({ length: n }, (_, i) => {
    let part = pts
    if (i > 0) part = clipHalf(part, d, lo + i * step)
    if (i < n - 1) part = clipHalf(part, [-d[0], -d[1]], -(lo + (i + 1) * step))
    return [...part, part[0]].map((p) => fromLocalMetres(p, origin))
  })
}
/** How long the building is for its width; long ones are often rows of homes. */
export function buildingStretch(ring: LngLat[]): number {
  const { pts } = toLocalMetres(ring)
  if (pts.length < 3) return 1
  const v = facingVector(buildingAspects(pts)[0])
  const [a, b] = [extent(pts, v), extent(pts, [-v[1], v[0]])].map(([x, y]) => y - x)
  return Math.max(a, b) / Math.max(0.1, Math.min(a, b))
}

// ── Neighbours ────────────────────────────────────────────────────────────
export interface Neighbour {
  id: string
  ring: LngLat[]
  distanceM: number
  attached: boolean
  /** Compass word from the middle of the roof. */
  side: string
}
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const compass = (dx: number, dy: number) => SIDES[Math.round(((Math.atan2(dx, dy) / RAD + 360) % 360) / 45) % 8]

/** Buildings within `reachM` of the roof, nearest first. Anything lying on the roof itself is that roof. */
export function neighboursOf(roof: LngLat[][], others: LngLat[][], reachM = 22, max = 16): Neighbour[] {
  if (!roof.length) return []
  const all = roof.flat()
  const o = { lng: all.reduce((a, p) => a + p[0], 0) / all.length, lat: all.reduce((a, p) => a + p[1], 0) / all.length }
  const k = Math.cos(o.lat * RAD)
  const local = (r: LngLat[]): Pt[] => r.map(([lng, lat]) => [EARTH * (lng - o.lng) * RAD * k, EARTH * (lat - o.lat) * RAD])
  const mine = roof.map(local)
  const mid = (p: Pt[]): Pt => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]
  const seen = new Set<string>()
  return others
    .flatMap((ring): Neighbour[] => {
      if (ring.length < 4) return []
      const p = local(ring)
      const c = mid(p.slice(0, -1))
      const id = `${ring[0][0].toFixed(5)},${ring[0][1].toFixed(5)}`
      if (seen.has(id) || Math.hypot(...c) > 150) return []
      if (mine.some((m) => inside(c, m) || inside(mid(m), p))) return []
      seen.add(id)
      const distanceM = Math.min(...mine.flatMap((m) => [...p.map((q) => (inside(q, m) ? 0 : distToEdges(q, m))), ...m.map((q) => (inside(q, p) ? 0 : distToEdges(q, p)))]))
      return distanceM > reachM ? [] : [{ id, ring, distanceM, attached: distanceM < 0.8, side: compass(c[0], c[1]) }]
    })
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, max)
}
/** A round tree crown as a ring on the map. */
export const crown = (at: { lng: number; lat: number }, radiusM: number): LngLat[] =>
  Array.from({ length: 13 }, (_, i) => fromLocalMetres([radiusM * Math.cos((i * Math.PI) / 6), radiusM * Math.sin((i * Math.PI) / 6)], at))

// ── Hills ─────────────────────────────────────────────────────────────────
export interface Ground {
  elevationM: number
  /** Rise per metre towards the east and north, averaged over about 150 m. */
  slope: Pt
  slopeDeg: number
  /** Which way is downhill; null on near-level ground. */
  downhill: string | null
  /** Height of the skyline in degrees, every 10° clockwise from north. */
  horizon: number[]
}
/** Read the lie of the land from `height(east, north)` in metres. The terrain map has a point about every 70 m, so nearby banks don't show. */
export function groundFrom(height: (e: number, n: number) => number | null): Ground | null {
  const h0 = height(0, 0)
  const near = [height(75, 0), height(-75, 0), height(0, 75), height(0, -75)]
  if (h0 == null || near.some((v) => v == null)) return null
  const [e, w, n, s] = near as number[]
  const slope: Pt = [(e - w) / 150, (n - s) / 150]
  const slopeDeg = Math.atan(Math.hypot(...slope)) / RAD
  const horizon = Array.from({ length: 36 }, (_, i) => {
    const [x, y] = [Math.sin(i * 10 * RAD), Math.cos(i * 10 * RAD)]
    let top = 0
    for (let d = 200; d <= 12_000; d *= 1.06) {
      const h = height(x * d, y * d)
      // Less the Earth's curve, with the usual allowance for refraction.
      if (h != null) top = Math.max(top, Math.atan((h - (d * d * 0.87) / (2 * EARTH) - h0 - 4) / d) / RAD)
    }
    return top
  })
  return { elevationM: h0, slope, slopeDeg, downhill: slopeDeg < 3 ? null : compass(-slope[0], -slope[1]), horizon }
}
export function behindHill(vec: [number, number, number], horizon: number[]): boolean {
  const az = ((Math.atan2(vec[0], vec[1]) / RAD + 360) % 360) / 10
  const i = Math.floor(az)
  const skyline = horizon[i % 36] + (horizon[(i + 1) % 36] - horizon[i % 36]) * (az - i)
  return Math.asin(vec[2]) / RAD < skyline
}
/** First and last hour (solar time) the sun clears the hills on a day, with the same for open country. */
export function sunHours(latDeg: number, day: number, horizon: number[]): { from: number; to: number; openFrom: number; openTo: number } | null {
  const up: number[] = []
  const open: number[] = []
  for (let h = 4; h <= 20; h += 1 / 12) {
    const { vec } = sunAt(latDeg, day, h)
    if (vec[2] <= 0) continue
    open.push(h)
    if (!behindHill(vec, horizon)) up.push(h)
  }
  return up.length ? { from: up[0], to: up[up.length - 1], openFrom: open[0], openTo: open[open.length - 1] } : null
}

// ── A year of shade ───────────────────────────────────────────────────────
const MID_MONTH = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]
/**
 * Share of each month's direct sun kept by the chosen panels. A panel touched
 * by a shadow counts as making nothing at that hour — on the cautious side,
 * since it still gets light from the sky.
 */
export function sunKept(plan: PlanSection[], chosen: { section: number; cell: PanelCell }[], latDeg: number, horizon?: number[]): number[] {
  const quiet = !horizon && plan.every((s) => !s.obstacles.length && !s.blockers.length)
  if (quiet || !chosen.length) return Array(12).fill(1)
  // A big roof is judged from an even sample of its panels.
  const some = chosen.filter((_, i) => i % Math.ceil(chosen.length / 120) === 0)
  const normals = plan.map((s) => { const v = facingVector(s.aspectDeg); const t = s.tiltDeg * RAD; return [v[0] * Math.sin(t), v[1] * Math.sin(t), Math.cos(t)] })
  return MID_MONTH.map((day) => {
    let all = 0
    let kept = 0
    for (let h = 6.25; h <= 17.75; h += 0.5) {
      const { vec } = sunAt(latDeg, day, h)
      if (vec[2] <= 0.02) continue
      const hill = !!horizon && behindHill(vec, horizon)
      for (const { section, cell } of some) {
        const n = normals[section]
        const w = Math.max(0, n[0] * vec[0] + n[1] * vec[1] + n[2] * vec[2])
        all += w
        if (w > 0 && !hill && !panelShaded(plan[section], cell, vec)) kept += w
      }
    }
    return all > 0 ? kept / all : 1
  })
}
export function applyShade(y: SpecificYield, kept: number[]): SpecificYield {
  if (kept.every((k) => k === 1)) return y
  const monthly = y.monthly.map((m, i) => m * kept[i])
  const f = monthly.reduce((a, b) => a + b, 0) / Math.max(1e-9, y.monthly.reduce((a, b) => a + b, 0))
  return { ...y, monthly, annual: y.annual * f, annualSd: y.annualSd == null ? null : y.annualSd * f }
}
