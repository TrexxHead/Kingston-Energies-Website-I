import { ringOnMap, facingVector, type PlanSection, type PanelCell, type Pt } from '@/lib/energy/engine/roofLayout'

/** What to draw over a map or satellite picture so the panels read as panels: frame, cells, a short shadow, the ridge and the roof items. */
export interface PanelArt {
  shadows: [number, number][][]
  panels: [number, number][][]
  /** Thin lines between the cells. */
  cells: [number, number][][]
  ridges: [number, number][][]
  items: [number, number][][]
  trees: [number, number][][]
}
export const NO_ART: PanelArt = { shadows: [], panels: [], cells: [], ridges: [], items: [], trees: [] }

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

export function panelArt(plan: PlanSection[], chosen: { section: number; cell: PanelCell }[], trees: [number, number][][] = []): PanelArt {
  const art: PanelArt = { shadows: [], panels: [], cells: [], ridges: [], items: [], trees }
  const detail = chosen.length <= 80
  for (const { section, cell } of chosen) {
    const s = plan[section]
    if (!s.origin) continue
    const ring = (pts: Pt[]) => ringOnMap(pts, s.origin!)
    const [a, b, c, d] = cell.corners
    const lift = s.sloped ? 0.12 : 0.28
    art.shadows.push(ring(cell.corners.map(([x, y]) => [x - lift, y + lift] as Pt)))
    art.panels.push(ring(cell.corners))
    if (!detail) continue
    const line = (p: Pt, q: Pt) => art.cells.push(ring([p, q]).slice(0, 2))
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]) > Math.hypot(d[0] - a[0], d[1] - a[1])
    // Six cells across the short side, a break half way along the long side.
    const [p0, p1, q0, q1] = wide ? [a, d, b, c] : [a, b, d, c]
    for (let i = 1; i < 6; i++) line(lerp(p0, p1, i / 6), lerp(q0, q1, i / 6))
    line(lerp(p0, q0, 0.5), lerp(p1, q1, 0.5))
  }
  for (const s of plan) {
    if (!s.origin || !s.first) continue
    if (s.shape === 'four') for (const f of s.slopes) if (f.poly.length > 2) art.ridges.push(ringOnMap(f.poly, s.origin))
    if (s.ridgeAt != null) {
      const v = facingVector(s.aspectDeg)
      const on = s.slopes[0].poly.filter((p) => Math.abs(p[0] * v[0] + p[1] * v[1] - s.ridgeAt!) < 0.02)
      if (on.length > 1) {
        const across = (p: Pt) => p[0] * v[1] - p[1] * v[0]
        on.sort((p, q) => across(p) - across(q))
        art.ridges.push(ringOnMap([on[0], on[on.length - 1]], s.origin).slice(0, 2))
      }
    }
    for (const o of s.obstacles) {
      const n = o.kind === 'water_tank' || o.kind === 'dish' ? 20 : 4
      const pts: Pt[] = n === 4 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [o.x + (i * o.lengthM) / 2, o.y + (j * o.widthM) / 2]) : Array.from({ length: n }, (_, i) => [o.x + (o.lengthM / 2) * Math.cos((i * 2 * Math.PI) / n), o.y + (o.widthM / 2) * Math.sin((i * 2 * Math.PI) / n)])
      art.items.push(ringOnMap(pts, s.origin))
    }
  }
  return art
}
