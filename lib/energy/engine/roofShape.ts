import { clipHalf, fromLocalMetres, inside, perimeter, polygonArea, toLocalMetres, type Pt } from './roofLayout'

/**
 * Changing a roof outline by hand: move it, straighten it, cut it in two.
 * Rings here are open (no repeated last point) lng/lat corners.
 */
export type LngLat = [number, number]
const R = 6_371_008.8
const RAD = Math.PI / 180

export const openRing = (r: LngLat[]): LngLat[] => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r)
export const closeRing = (r: LngLat[]): LngLat[] => [...openRing(r), openRing(r)[0]]
export const middle = (r: LngLat[]): LngLat => {
  const p = openRing(r)
  return [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]
}
/** `at` moved east and north by metres. */
export const step = (at: LngLat, east: number, north: number): LngLat => [at[0] + east / (R * RAD * Math.cos(at[1] * RAD)), at[1] + north / (R * RAD)]
export const metresApart = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * RAD * R * Math.cos(a[1] * RAD), (b[1] - a[1]) * RAD * R)
/** Which part of the roof is under a point; later parts lie on top. */
export function partAt(rings: LngLat[][], p: LngLat): number {
  for (let i = rings.length - 1; i >= 0; i--) if (inside(p, rings[i])) return i
  return -1
}
export const boxAround = (at: LngLat, east = 10, north = 8): LngLat[] => [step(at, -east / 2, -north / 2), step(at, east / 2, -north / 2), step(at, east / 2, north / 2), step(at, -east / 2, north / 2)]

/** Lines crossing themselves: a corner dragged over another side. */
export function crossesItself(ring: LngLat[]): boolean {
  const p = toLocalMetres(ring).pts
  const side = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < p.length; i++)
    for (let j = i + 2; j < p.length; j++) {
      if (i === 0 && j === p.length - 1) continue
      const [a, b, c, d] = [p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length]]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true
    }
  return false
}

/**
 * Straighten a hand-drawn outline: sides within 20° of the building's main
 * directions are laid along them, keeping each side where it was. Null when
 * the shape isn't roughly square-cornered, so nothing is forced on it.
 */
export function squareUp(ring: LngLat[]): LngLat[] | null {
  const { pts, origin } = toLocalMetres(ring)
  const n = pts.length
  if (n < 4) return null
  const edge = (i: number) => {
    const [a, b] = [pts[i], pts[(i + 1) % n]]
    return { len: Math.hypot(b[0] - a[0], b[1] - a[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt }
  }
  const edges = pts.map((_, i) => edge(i))
  // Main direction, treating quarter turns as the same: length-weighted mean of 4× the angle.
  const base = Math.atan2(edges.reduce((s, e) => s + e.len * Math.sin(4 * e.ang), 0), edges.reduce((s, e) => s + e.len * Math.cos(4 * e.ang), 0)) / 4
  const turns = edges.map((e) => Math.round((e.ang - base) / (Math.PI / 2)))
  if (edges.some((e, i) => Math.abs(e.ang - base - (turns[i] * Math.PI) / 2) > 20 * RAD)) return null
  if (turns.some((t, i) => (t - turns[(i + 1) % n]) % 2 === 0)) return null // two sides in a row on one line
  const out = pts.map((_, i) => {
    const [p, q] = [edges[(i + n - 1) % n], edges[i]]
    const [a, b] = [turns[(i + n - 1) % n], turns[i]].map((t) => base + (t * Math.PI) / 2)
    const det = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b)
    const t = ((q.mid[0] - p.mid[0]) * Math.sin(b) - (q.mid[1] - p.mid[1]) * Math.cos(b)) / det
    return [p.mid[0] + t * Math.cos(a), p.mid[1] + t * Math.sin(a)] as Pt
  })
  const area = polygonArea(pts)
  if (Math.abs(polygonArea(out) - area) > area * 0.2) return null
  return out.map((p) => fromLocalMetres(p, origin))
}

/** Cut an outline along the line through two points. Null when the line misses it or leaves a sliver. */
export function splitRing(ring: LngLat[], a: LngLat, b: LngLat): [LngLat[], LngLat[]] | null {
  const { pts, origin } = toLocalMetres(ring)
  const local = (p: LngLat): Pt => [(p[0] - origin.lng) * RAD * R * Math.cos(origin.lat * RAD), (p[1] - origin.lat) * RAD * R]
  const [p, q] = [local(a), local(b)]
  const len = Math.hypot(q[0] - p[0], q[1] - p[1])
  if (len < 0.5) return null
  const v: Pt = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len]
  const at = p[0] * v[0] + p[1] * v[1]
  const halves = [clipHalf(pts, v, at), clipHalf(pts, [-v[0], -v[1]], -at)].map(tidy)
  if (halves.some((h) => h.length < 3 || polygonArea(h) < 2 || polygonArea(h) / perimeter(h) < 0.2)) return null
  return halves.map((h) => h.map((x) => fromLocalMetres(x, origin))) as [LngLat[], LngLat[]]
}
/** Drop repeated corners and ones on a straight side. */
function tidy(p: Pt[]): Pt[] {
  const near = p.filter((a, i) => Math.hypot(a[0] - p[(i + 1) % p.length][0], a[1] - p[(i + 1) % p.length][1]) > 0.02)
  return near.filter((b, i) => {
    const [a, c] = [near[(i + near.length - 1) % near.length], near[(i + 1) % near.length]]
    return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 0.01 * Math.hypot(c[0] - a[0], c[1] - a[1])
  })
}
export const metresFrom = (o: { lng: number; lat: number }, p: LngLat): Pt => [(p[0] - o.lng) * RAD * R * Math.cos(o.lat * RAD), (p[1] - o.lat) * RAD * R]
